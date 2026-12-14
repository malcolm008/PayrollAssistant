-- ============================================================
-- 019_payroll_runs.sql
-- Company statutory rate settings, processed payroll runs,
-- itemized payslip calculation snapshots, and payroll approval
-- workflow via public.can_approve_task('payroll').
-- ============================================================

-- ── 1. company_statutory_settings (1 row per company) ────────
create table if not exists public.company_statutory_settings (
  company_id               uuid           primary key references public.companies(id) on delete cascade,
  nssf_employee_percent    numeric(6, 3)  not null default 10.000 check (nssf_employee_percent >= 0 and nssf_employee_percent <= 100),
  nssf_employer_percent    numeric(6, 3)  not null default 10.000 check (nssf_employer_percent >= 0 and nssf_employer_percent <= 100),
  psssf_employee_percent   numeric(6, 3)  not null default 5.000  check (psssf_employee_percent >= 0 and psssf_employee_percent <= 100),
  psssf_employer_percent   numeric(6, 3)  not null default 15.000 check (psssf_employer_percent >= 0 and psssf_employer_percent <= 100),
  zssf_employee_percent    numeric(6, 3)  not null default 7.000  check (zssf_employee_percent >= 0 and zssf_employee_percent <= 100),
  zssf_employer_percent    numeric(6, 3)  not null default 13.000 check (zssf_employer_percent >= 0 and zssf_employer_percent <= 100),
  other_employee_percent   numeric(6, 3)  not null default 10.000 check (other_employee_percent >= 0 and other_employee_percent <= 100),
  other_employer_percent   numeric(6, 3)  not null default 10.000 check (other_employer_percent >= 0 and other_employer_percent <= 100),
  pension_basis            text           not null default 'pensionable_earnings'
    check (pension_basis in ('pensionable_earnings', 'basic_salary')),
  wcf_employer_percent     numeric(6, 3)  not null default 0.500  check (wcf_employer_percent >= 0 and wcf_employer_percent <= 100),
  sdl_employer_percent     numeric(6, 3)  not null default 3.500  check (sdl_employer_percent >= 0 and sdl_employer_percent <= 100),
  trade_union_percent      numeric(6, 3)  not null default 0.000  check (trade_union_percent >= 0 and trade_union_percent <= 100),
  trade_union_fixed        numeric(15, 2) not null default 0.00   check (trade_union_fixed >= 0),
  pf_deductible_from_tax   boolean        not null default false,
  include_advance_ledger   boolean        not null default true,
  updated_by               uuid           references public.profiles(id) on delete set null,
  updated_at               timestamptz    not null default now()
);

alter table public.company_statutory_settings enable row level security;

create policy "Users can view own company statutory settings"
  on public.company_statutory_settings for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert statutory settings"
  on public.company_statutory_settings for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers can update statutory settings"
  on public.company_statutory_settings for update to authenticated
  using  (public.can_manage_payroll() and company_id = public.current_user_company_id())
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

grant select, insert, update on public.company_statutory_settings to authenticated;
grant select, insert, update, delete on public.company_statutory_settings to service_role;

-- ── 2. payroll_runs (1 current run per period, or history) ───
create table if not exists public.payroll_runs (
  id                     uuid           primary key default gen_random_uuid(),
  company_id             uuid           not null references public.companies(id) on delete cascade,
  payroll_period_id      uuid           not null references public.payroll_periods(id) on delete cascade,
  payroll_period_name    text           not null,
  run_number             integer        not null default 1,
  status                 text           not null default 'Processed'
    check (status in ('Processed', 'Approved', 'Paid', 'Voided')),
  tax_source             text           not null default 'default'
    check (tax_source in ('period', 'general', 'default')),
  employee_count         integer        not null default 0 check (employee_count >= 0),
  total_basic_salary     numeric(15, 2) not null default 0,
  total_allowances       numeric(15, 2) not null default 0,
  total_overtime         numeric(15, 2) not null default 0,
  total_gross_pay        numeric(15, 2) not null default 0,
  total_paye             numeric(15, 2) not null default 0,
  total_pension_employee numeric(15, 2) not null default 0,
  total_pf_employee      numeric(15, 2) not null default 0,
  total_other_deductions numeric(15, 2) not null default 0,
  total_deductions       numeric(15, 2) not null default 0,
  total_net_pay          numeric(15, 2) not null default 0,
  total_employer_pension numeric(15, 2) not null default 0,
  total_employer_pf      numeric(15, 2) not null default 0,
  total_employer_wcf     numeric(15, 2) not null default 0,
  total_employer_sdl     numeric(15, 2) not null default 0,
  total_employer_cost    numeric(15, 2) not null default 0,
  broadcast_message      text           not null default '',
  notes                  text           not null default '',
  processed_by           uuid           references public.profiles(id) on delete set null,
  processed_by_name      text           not null default '',
  processed_at           timestamptz    not null default now(),
  approved_by            uuid           references public.profiles(id) on delete set null,
  approved_by_name       text,
  approved_at            timestamptz,
  paid_at                timestamptz,
  created_at             timestamptz    not null default now(),
  updated_at             timestamptz    not null default now()
);

create index if not exists payroll_runs_company_period_idx
  on public.payroll_runs (company_id, payroll_period_id, processed_at desc);

alter table public.payroll_runs enable row level security;

create policy "Users can view own company payroll runs"
  on public.payroll_runs for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert payroll runs"
  on public.payroll_runs for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers and approvers can update payroll runs"
  on public.payroll_runs for update to authenticated
  using  ((public.can_manage_payroll() or public.can_approve_task('payroll')) and company_id = public.current_user_company_id())
  with check ((public.can_manage_payroll() or public.can_approve_task('payroll')) and company_id = public.current_user_company_id());

create policy "Admins can delete payroll runs"
  on public.payroll_runs for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.payroll_runs to authenticated;
grant select, insert, update, delete on public.payroll_runs to service_role;

-- ── 3. payroll_run_items (per-employee calculation snapshot) ─
create table if not exists public.payroll_run_items (
  id                   uuid           primary key default gen_random_uuid(),
  company_id           uuid           not null references public.companies(id) on delete cascade,
  run_id               uuid           not null references public.payroll_runs(id) on delete cascade,
  payroll_period_id    uuid           not null references public.payroll_periods(id) on delete cascade,
  employee_id          uuid           not null references public.employees(id) on delete cascade,
  employee_number      text           not null default '',
  employee_name        text           not null,
  department           text           not null default '',
  job_title            text           not null default '',
  currency             text           not null default 'TZS',
  payment_status       text           not null default 'Active',
  basic_salary         numeric(15, 2) not null default 0,
  allowances_total     numeric(15, 2) not null default 0,
  overtime_amount      numeric(15, 2) not null default 0,
  gross_pay            numeric(15, 2) not null default 0,
  taxable_gross        numeric(15, 2) not null default 0,
  pensionable_pay      numeric(15, 2) not null default 0,
  chargeable_income    numeric(15, 2) not null default 0,
  paye                 numeric(15, 2) not null default 0,
  pension_scheme       text           not null default '',
  pension_employee     numeric(15, 2) not null default 0,
  pension_employer     numeric(15, 2) not null default 0,
  pf_employee          numeric(15, 2) not null default 0,
  pf_employer          numeric(15, 2) not null default 0,
  trade_union_dues     numeric(15, 2) not null default 0,
  deductions_input     numeric(15, 2) not null default 0,
  bills_input          numeric(15, 2) not null default 0,
  advances_input       numeric(15, 2) not null default 0,
  advance_ledger       numeric(15, 2) not null default 0,
  total_deductions     numeric(15, 2) not null default 0,
  net_pay              numeric(15, 2) not null default 0,
  wcf_employer         numeric(15, 2) not null default 0,
  sdl_employer         numeric(15, 2) not null default 0,
  total_employer_cost  numeric(15, 2) not null default 0,
  breakdown            jsonb          not null default '{}'::jsonb,
  created_at           timestamptz    not null default now(),
  unique (run_id, employee_id)
);

create index if not exists payroll_run_items_run_idx
  on public.payroll_run_items (run_id);

create index if not exists payroll_run_items_period_emp_idx
  on public.payroll_run_items (company_id, payroll_period_id, employee_id);

alter table public.payroll_run_items enable row level security;

create policy "Users can view own company payroll run items"
  on public.payroll_run_items for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert payroll run items"
  on public.payroll_run_items for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Admins can delete payroll run items"
  on public.payroll_run_items for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, delete on public.payroll_run_items to authenticated;
grant select, insert, update, delete on public.payroll_run_items to service_role;

-- ── 4. Guard run approvals & mark registrations Processed/Paid ─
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
  v_run  public.payroll_runs%rowtype;
  v_name text;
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

  if p_status = 'Approved' and v_run.status <> 'Processed' then
    raise exception 'Only Processed payroll runs can be Approved.';
  end if;

  if p_status = 'Paid' and v_run.status not in ('Processed', 'Approved') then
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
  end if;

  return v_run;
end;
$$;

revoke all on function public.transition_payroll_run_status(uuid, text, text) from public;
grant execute on function public.transition_payroll_run_status(uuid, text, text) to authenticated;
