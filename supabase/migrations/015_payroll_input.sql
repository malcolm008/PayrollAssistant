-- ============================================================
-- 015_payroll_input.sql
-- 1. Add optional employment_date on public.employees
-- 2. Add public.employee_payroll_profiles (permanent payroll,
--    banking, pension, trade union, and company provident fund)
-- 3. Add public.employee_period_payroll_inputs (period-scoped
--    temporary payments, other temporary payments, deductions/
--    bills/advances, and attendance analysis inputs)
-- ============================================================

-- ── 1. employment_date on employees ──────────────────────────
alter table public.employees
  add column if not exists employment_date date;

-- ── 2. employee_payroll_profiles (1 row per employee) ────────
create table if not exists public.employee_payroll_profiles (
  id                       uuid           primary key default gen_random_uuid(),
  company_id               uuid           not null references public.companies(id) on delete cascade,
  employee_id              uuid           not null references public.employees(id) on delete cascade,

  basic_salary             numeric(15, 2) not null default 0 check (basic_salary >= 0),
  currency                 text           not null default 'TZS',

  entitled_house_allowance boolean        not null default false,
  paid_overtime            boolean        not null default true,

  pension_member           boolean        not null default false,
  pension_scheme           text           not null default '',
  pension_number           text           not null default '',

  trade_union_member       boolean        not null default false,

  payment_method_id        uuid           references public.payment_methods(id) on delete set null,
  company_bank_account_id  uuid           references public.company_bank_accounts(id) on delete set null,
  account_type             text           not null default 'Savings'
    check (account_type in ('Savings', 'Current')),
  bank_account_number      text           not null default '',
  payment_status           text           not null default 'Active'
    check (payment_status in ('Active', 'On Hold', 'Suspended')),

  permanent_values         jsonb          not null default '{}'::jsonb,

  -- Company Provident Fund
  pf_member                boolean        not null default false,
  pf_employee_percent      numeric(5, 2)  not null default 0 check (pf_employee_percent >= 0 and pf_employee_percent <= 100),
  pf_employer_percent      numeric(5, 2)  not null default 0 check (pf_employer_percent >= 0 and pf_employer_percent <= 100),
  pf_membership_number     text           not null default '',

  created_at               timestamptz    not null default now(),
  updated_at               timestamptz    not null default now(),
  unique (company_id, employee_id)
);

create index if not exists employee_payroll_profiles_company_idx
  on public.employee_payroll_profiles (company_id, employee_id);

-- ── 3. employee_period_payroll_inputs ────────────────────────
create table if not exists public.employee_period_payroll_inputs (
  id                     uuid           primary key default gen_random_uuid(),
  company_id             uuid           not null references public.companies(id) on delete cascade,
  employee_id            uuid           not null references public.employees(id) on delete cascade,
  payroll_period_id      uuid           references public.payroll_periods(id) on delete cascade,

  temporary_values       jsonb          not null default '{}'::jsonb,
  other_temporary_values jsonb          not null default '{}'::jsonb,
  deduction_values       jsonb          not null default '{}'::jsonb,
  bill_values            jsonb          not null default '{}'::jsonb,
  advance_values         jsonb          not null default '{}'::jsonb,

  -- Attendance analysis (integrated or manual)
  attendance_source      text           not null default 'manual'
    check (attendance_source in ('integrated', 'manual')),
  days_worked            integer        not null default 0 check (days_worked >= 0),
  days_absent            integer        not null default 0 check (days_absent >= 0),
  days_late              integer        not null default 0 check (days_late >= 0),
  leave_days             integer        not null default 0 check (leave_days >= 0),
  regular_hours          numeric(8, 2)  not null default 0 check (regular_hours >= 0),
  normal_overtime_hours  numeric(8, 2)  not null default 0 check (normal_overtime_hours >= 0),
  holiday_overtime_hours numeric(8, 2)  not null default 0 check (holiday_overtime_hours >= 0),
  attendance_notes       text           not null default '',

  notes                  text           not null default '',
  created_at             timestamptz    not null default now(),
  updated_at             timestamptz    not null default now()
);

create unique index if not exists employee_period_inputs_with_period_uniq
  on public.employee_period_payroll_inputs (company_id, employee_id, payroll_period_id)
  where payroll_period_id is not null;

create unique index if not exists employee_period_inputs_no_period_uniq
  on public.employee_period_payroll_inputs (company_id, employee_id)
  where payroll_period_id is null;

create index if not exists employee_period_inputs_lookup_idx
  on public.employee_period_payroll_inputs (company_id, payroll_period_id, employee_id);

-- ── 4. Same-company integrity triggers ───────────────────────
create or replace function public.guard_employee_payroll_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  emp_company  uuid;
  pm_company   uuid;
  bank_company uuid;
begin
  select company_id into emp_company from public.employees where id = new.employee_id;
  if emp_company is null or emp_company <> new.company_id then
    raise exception 'Selected employee must belong to your company.';
  end if;

  if new.payment_method_id is not null then
    select company_id into pm_company from public.payment_methods where id = new.payment_method_id;
    if pm_company is null or pm_company <> new.company_id then
      raise exception 'Selected payment method must belong to your company.';
    end if;
  end if;

  if new.company_bank_account_id is not null then
    select company_id into bank_company from public.company_bank_accounts where id = new.company_bank_account_id;
    if bank_company is null or bank_company <> new.company_id then
      raise exception 'Selected bank account must belong to your company.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_employee_payroll_profile on public.employee_payroll_profiles;
create trigger trg_guard_employee_payroll_profile
  before insert or update on public.employee_payroll_profiles
  for each row
  execute function public.guard_employee_payroll_profile();

create or replace function public.guard_employee_period_payroll_input()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  emp_company    uuid;
  period_company uuid;
begin
  select company_id into emp_company from public.employees where id = new.employee_id;
  if emp_company is null or emp_company <> new.company_id then
    raise exception 'Selected employee must belong to your company.';
  end if;

  if new.payroll_period_id is not null then
    select company_id into period_company from public.payroll_periods where id = new.payroll_period_id;
    if period_company is null or period_company <> new.company_id then
      raise exception 'Selected payroll period must belong to your company.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_employee_period_payroll_input on public.employee_period_payroll_inputs;
create trigger trg_guard_employee_period_payroll_input
  before insert or update on public.employee_period_payroll_inputs
  for each row
  execute function public.guard_employee_period_payroll_input();

-- ── 5. RLS & Grants ──────────────────────────────────────────
alter table public.employee_payroll_profiles enable row level security;
alter table public.employee_period_payroll_inputs enable row level security;

create policy "Users can view own company employee payroll profiles"
  on public.employee_payroll_profiles for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert employee payroll profiles"
  on public.employee_payroll_profiles for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers can update employee payroll profiles"
  on public.employee_payroll_profiles for update to authenticated
  using  (public.can_manage_payroll() and company_id = public.current_user_company_id())
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Admins can delete employee payroll profiles"
  on public.employee_payroll_profiles for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.employee_payroll_profiles to authenticated;
grant select, insert, update, delete on public.employee_payroll_profiles to service_role;

create policy "Users can view own company period payroll inputs"
  on public.employee_period_payroll_inputs for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert period payroll inputs"
  on public.employee_period_payroll_inputs for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers can update period payroll inputs"
  on public.employee_period_payroll_inputs for update to authenticated
  using  (public.can_manage_payroll() and company_id = public.current_user_company_id())
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Admins can delete period payroll inputs"
  on public.employee_period_payroll_inputs for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.employee_period_payroll_inputs to authenticated;
grant select, insert, update, delete on public.employee_period_payroll_inputs to service_role;
