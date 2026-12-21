-- ============================================================
-- 024_loan_advance_rules_and_payroll.sql
-- 1. Explicit max_amount_mode ('fixed_amount' | 'percent_salary') on advance_types
-- 2. Explicit include_loan_ledger & protect_net_pay flags on company_statutory_settings
-- 3. Explicit loan_ledger column on payroll_run_items
-- 4. Reverse auto-created advance & loan repayments when a Paid payroll run is Voided
-- ============================================================

-- 1. Advance types: fixed vs percentage of salary cap mode
alter table public.advance_types
  add column if not exists max_amount_mode text not null default 'fixed_amount'
    check (max_amount_mode in ('fixed_amount', 'percent_salary'));

-- 2. Statutory settings: auto loan ledger + take-home protection
alter table public.company_statutory_settings
  add column if not exists include_loan_ledger boolean not null default true;

alter table public.company_statutory_settings
  add column if not exists protect_net_pay boolean not null default true;

-- 3. Payroll run items: dedicated loan_ledger total
alter table public.payroll_run_items
  add column if not exists loan_ledger numeric(15, 2) not null default 0;

-- 4. Update transition_payroll_run_status to reverse auto-recorded repayments when Voided
create or replace function public.transition_payroll_run_status(
  p_run_id uuid,
  p_status text,
  p_reviewer_name text default null
)
returns public.payroll_runs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run      public.payroll_runs%rowtype;
  v_prev     text;
  v_name     text;
  v_ref      text;
  v_adv      record;
  v_loan     record;
  v_sum      numeric(15, 2);
begin
  if p_status not in ('Approved', 'Paid', 'Voided') then
    raise exception 'Unsupported payroll run transition status: %', p_status;
  end if;

  if p_status in ('Approved', 'Paid') and not public.can_approve_task('payroll') then
    raise exception 'You are not authorized to approve or mark payroll runs as paid.';
  end if;

  if p_status = 'Voided' and not public.can_manage_payroll() then
    raise exception 'Only payroll officers or administrators can void a payroll run.';
  end if;

  select *
    into v_run
  from public.payroll_runs
  where id = p_run_id
    and company_id = public.current_user_company_id()
  for update;

  if not found then
    raise exception 'Payroll run not found.';
  end if;

  v_prev := v_run.status;

  if p_status = 'Approved' and v_prev <> 'Processed' then
    raise exception 'Only Processed payroll runs can be Approved.';
  end if;

  if p_status = 'Paid' and v_prev not in ('Processed', 'Approved') then
    raise exception 'Only Processed or Approved payroll runs can be marked Paid.';
  end if;

  select coalesce(nullif(trim(p_reviewer_name), ''), full_name, '')
    into v_name
  from public.profiles
  where id = auth.uid();

  update public.payroll_runs
     set status = p_status,
         approved_by = case when p_status in ('Approved', 'Paid') then auth.uid() else approved_by end,
         approved_by_name = case when p_status in ('Approved', 'Paid') then coalesce(nullif(approved_by_name, ''), coalesce(v_name, '')) else approved_by_name end,
         approved_at = case when p_status in ('Approved', 'Paid') then coalesce(approved_at, now()) else approved_at end,
         paid_at = case when p_status = 'Paid' then now() else paid_at end,
         updated_at = now()
   where id = p_run_id
  returning * into v_run;

  if p_status in ('Approved', 'Paid') then
    update public.payroll_registrations
       set status = case when p_status = 'Paid' then 'Paid' else 'Processed' end
     where company_id = v_run.company_id
       and payroll_period_id = v_run.payroll_period_id
       and employee_id in (
         select employee_id from public.payroll_run_items where run_id = v_run.id
       );
  elsif p_status = 'Voided' then
    update public.payroll_registrations
       set status = 'Registered'
     where company_id = v_run.company_id
       and payroll_period_id = v_run.payroll_period_id
       and employee_id in (
         select employee_id from public.payroll_run_items where run_id = v_run.id
       );

    -- If this run had previously recorded repayments when Paid, reverse them cleanly
    if v_prev = 'Paid' then
      v_ref := 'RUN-' || v_run.run_number::text;

      for v_adv in
        select distinct advance_id
        from public.advance_repayments
        where company_id = v_run.company_id
          and payroll_period_id = v_run.payroll_period_id
          and reference = v_ref
      loop
        delete from public.advance_repayments
        where company_id = v_run.company_id
          and advance_id = v_adv.advance_id
          and payroll_period_id = v_run.payroll_period_id
          and reference = v_ref;

        select coalesce(sum(amount), 0)
          into v_sum
        from public.advance_repayments
        where advance_id = v_adv.advance_id;

        update public.advances
           set recovered = v_sum,
               status = case
                 when v_sum >= amount then 'Fully Recovered'
                 when v_sum > 0 then 'Partially Recovered'
                 else 'Approved'
               end,
               updated_at = now()
         where id = v_adv.advance_id;
      end loop;

      for v_loan in
        select distinct loan_id
        from public.loan_repayments
        where company_id = v_run.company_id
          and payroll_period_id = v_run.payroll_period_id
          and reference = v_ref
      loop
        delete from public.loan_repayments
        where company_id = v_run.company_id
          and loan_id = v_loan.loan_id
          and payroll_period_id = v_run.payroll_period_id
          and reference = v_ref;

        select coalesce(sum(amount), 0)
          into v_sum
        from public.loan_repayments
        where loan_id = v_loan.loan_id;

        update public.loans
           set recovered_amount = v_sum,
               status = case
                 when v_sum >= total_repayable then 'Fully Repaid'
                 when v_sum > 0 then 'Partially Repaid'
                 else 'Active'
               end,
               updated_at = now()
         where id = v_loan.loan_id;
      end loop;
    end if;
  end if;

  return v_run;
end;
$$;

revoke all on function public.transition_payroll_run_status(uuid, text, text) from public;
grant execute on function public.transition_payroll_run_status(uuid, text, text) to authenticated;
