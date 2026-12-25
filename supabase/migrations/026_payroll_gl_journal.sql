-- ============================================================
-- 026_payroll_gl_journal.sql
-- Integrates Cost Centers, GL Accounts, and Account Allocations
-- with Payroll Runs for balanced Double-Entry GL Journal Posting
-- and automatic reversal if a posted payroll run is Voided.
-- ============================================================

-- 1. Track GL posting status on payroll_runs
alter table public.payroll_runs
  add column if not exists journal_posted boolean not null default false;

alter table public.payroll_runs
  add column if not exists journal_posted_at timestamptz null;

-- 2. Payroll GL Journal Entries
create table if not exists public.payroll_journal_entries (
  id                   uuid           primary key default gen_random_uuid(),
  company_id           uuid           not null references public.companies(id) on delete cascade,
  run_id               uuid           not null references public.payroll_runs(id) on delete cascade,
  payroll_period_id    uuid           not null references public.payroll_periods(id) on delete cascade,
  payroll_period_name  text           not null,
  allocation_type      text           not null
    check (allocation_type in ('salary', 'allowance', 'deduction', 'advance', 'loan', 'other')),
  allocation_code      text           not null default '',
  cost_center_id       uuid           not null references public.cost_centers(id) on delete restrict,
  cost_center_code     text           not null default '',
  cost_center_name     text           not null default '',
  gl_account_id        uuid           not null references public.gl_accounts(id) on delete restrict,
  account_number       text           not null,
  account_description  text           not null default '',
  entry_side           text           not null check (entry_side in ('debit', 'credit')),
  amount               numeric(15, 2) not null check (amount > 0),
  narration            text           not null default '',
  posted_by            uuid           references public.profiles(id) on delete set null,
  created_at           timestamptz    not null default now()
);

create index if not exists idx_payroll_journal_entries_run
  on public.payroll_journal_entries (company_id, run_id);

alter table public.payroll_journal_entries enable row level security;

drop policy if exists "payroll_journal_select_company" on public.payroll_journal_entries;
create policy "payroll_journal_select_company"
  on public.payroll_journal_entries
  for select
  to authenticated
  using (company_id = public.current_user_company_id());

grant select on public.payroll_journal_entries to authenticated;
grant all on public.payroll_journal_entries to service_role;

-- 3. Atomic RPC to post a payroll run's balanced journal entries to GL Accounts
create or replace function public.post_payroll_run_to_gl(
  p_run_id uuid,
  p_entries jsonb
)
returns public.payroll_runs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run          public.payroll_runs%rowtype;
  v_elem         jsonb;
  v_side         text;
  v_amount       numeric(15, 2);
  v_total_debit  numeric(15, 2) := 0;
  v_total_credit numeric(15, 2) := 0;
  v_gl_id        uuid;
  v_cc_id        uuid;
begin
  if not (public.can_manage_accounting() or public.can_approve_task('payroll') or public.is_admin()) then
    raise exception 'You are not authorized to post payroll journals to GL accounts.';
  end if;

  if p_entries is null or jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) = 0 then
    raise exception 'Cannot post an empty GL journal batch.';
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

  if v_run.status not in ('Approved', 'Paid') then
    raise exception 'Only Approved or Paid payroll runs can be posted to GL.';
  end if;

  if v_run.journal_posted then
    raise exception 'This payroll run has already been posted to GL.';
  end if;

  for v_elem in select * from jsonb_array_elements(p_entries)
  loop
    v_side := v_elem->>'entrySide';
    v_amount := coalesce((v_elem->>'amount')::numeric(15, 2), 0);
    v_gl_id := (v_elem->>'glAccountId')::uuid;
    v_cc_id := (v_elem->>'costCenterId')::uuid;

    if v_amount <= 0 then
      continue;
    end if;

    if not exists (
      select 1 from public.gl_accounts
      where id = v_gl_id and company_id = v_run.company_id
    ) then
      raise exception 'GL Account does not belong to this company.';
    end if;

    if not exists (
      select 1 from public.cost_centers
      where id = v_cc_id and company_id = v_run.company_id
    ) then
      raise exception 'Cost Center does not belong to this company.';
    end if;

    if v_side = 'debit' then
      v_total_debit := v_total_debit + v_amount;
    elsif v_side = 'credit' then
      v_total_credit := v_total_credit + v_amount;
    else
      raise exception 'Invalid entrySide value: %', v_side;
    end if;
  end loop;

  if v_total_debit <= 0 or abs(v_total_debit - v_total_credit) > 0.05 then
    raise exception 'Journal voucher is out of balance (Debits: %, Credits: %).', v_total_debit, v_total_credit;
  end if;

  for v_elem in select * from jsonb_array_elements(p_entries)
  loop
    v_side := v_elem->>'entrySide';
    v_amount := coalesce((v_elem->>'amount')::numeric(15, 2), 0);
    v_gl_id := (v_elem->>'glAccountId')::uuid;
    v_cc_id := (v_elem->>'costCenterId')::uuid;

    if v_amount <= 0 then
      continue;
    end if;

    insert into public.payroll_journal_entries (
      company_id,
      run_id,
      payroll_period_id,
      payroll_period_name,
      allocation_type,
      allocation_code,
      cost_center_id,
      cost_center_code,
      cost_center_name,
      gl_account_id,
      account_number,
      account_description,
      entry_side,
      amount,
      narration,
      posted_by
    ) values (
      v_run.company_id,
      v_run.id,
      v_run.payroll_period_id,
      v_run.payroll_period_name,
      v_elem->>'allocationType',
      coalesce(v_elem->>'allocationCode', ''),
      v_cc_id,
      coalesce(v_elem->>'costCenterCode', ''),
      coalesce(v_elem->>'costCenterName', ''),
      v_gl_id,
      coalesce(v_elem->>'accountNumber', ''),
      coalesce(v_elem->>'accountDescription', ''),
      v_side,
      v_amount,
      coalesce(v_elem->>'narration', ''),
      auth.uid()
    );

    if v_side = 'debit' then
      update public.gl_accounts
         set debit = debit + v_amount
       where id = v_gl_id and company_id = v_run.company_id;
    else
      update public.gl_accounts
         set credit = credit + v_amount
       where id = v_gl_id and company_id = v_run.company_id;
    end if;
  end loop;

  update public.payroll_runs
     set journal_posted = true,
         journal_posted_at = now(),
         updated_at = now()
   where id = v_run.id
  returning * into v_run;

  return v_run;
end;
$$;

revoke all on function public.post_payroll_run_to_gl(uuid, jsonb) from public;
grant execute on function public.post_payroll_run_to_gl(uuid, jsonb) to authenticated;

-- 4. Update transition_payroll_run_status so Voided runs also reverse GL postings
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
  v_je       record;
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

    -- Reverse GL account postings if this run was posted
    if v_run.journal_posted then
      for v_je in
        select gl_account_id, entry_side, sum(amount) as total_amt
        from public.payroll_journal_entries
        where run_id = v_run.id and company_id = v_run.company_id
        group by gl_account_id, entry_side
      loop
        if v_je.entry_side = 'debit' then
          update public.gl_accounts
             set debit = greatest(0, debit - v_je.total_amt)
           where id = v_je.gl_account_id and company_id = v_run.company_id;
        else
          update public.gl_accounts
             set credit = greatest(0, credit - v_je.total_amt)
           where id = v_je.gl_account_id and company_id = v_run.company_id;
        end if;
      end loop;

      delete from public.payroll_journal_entries
      where run_id = v_run.id and company_id = v_run.company_id;

      update public.payroll_runs
         set journal_posted = false,
             journal_posted_at = null
       where id = v_run.id
      returning * into v_run;
    end if;

    -- Reverse Paid advance & loan repayments if this run was Paid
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
