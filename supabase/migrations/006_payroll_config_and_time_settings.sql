-- ============================================================
-- 006_payroll_config_and_time_settings.sql
-- Tables for allowance_types, deduction_types, leave_types,
-- loan_types, advance_types, and time_settings with RLS.
-- ============================================================

-- ── 1. allowance_types ───────────────────────────────────────
create table if not exists public.allowance_types (
  id                 uuid           primary key default gen_random_uuid(),
  company_id         uuid           not null references public.companies(id) on delete cascade,
  code               text           not null,
  name               text           not null,
  description        text           not null default '',
  calculation_method text           not null default 'Fixed Amount'
    check (calculation_method in (
      'Fixed Amount',
      'Percentage of Basic Salary',
      'Percentage of Gross Salary',
      'Manual Entry'
    )),
  default_value      numeric(15, 2),
  taxable            boolean        not null default true,
  recurring          boolean        not null default true,
  active             boolean        not null default true,
  created_at         timestamptz    not null default now(),
  unique (company_id, code)
);

alter table public.allowance_types enable row level security;

create policy "Users can view own company allowance types"
  on public.allowance_types for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert allowance types"
  on public.allowance_types for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update allowance types"
  on public.allowance_types for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete allowance types"
  on public.allowance_types for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.allowance_types to authenticated;
grant select, insert, update, delete on public.allowance_types to service_role;

-- ── 2. deduction_types ───────────────────────────────────────
create table if not exists public.deduction_types (
  id                 uuid           primary key default gen_random_uuid(),
  company_id         uuid           not null references public.companies(id) on delete cascade,
  code               text           not null,
  name               text           not null,
  description        text           not null default '',
  calculation_method text           not null default 'Fixed Amount'
    check (calculation_method in (
      'Fixed Amount',
      'Percentage of Basic Salary',
      'Percentage of Gross Salary',
      'Manual Entry'
    )),
  default_value      numeric(15, 2),
  statutory          boolean        not null default false,
  recurring          boolean        not null default true,
  active             boolean        not null default true,
  created_at         timestamptz    not null default now(),
  unique (company_id, code)
);

alter table public.deduction_types enable row level security;

create policy "Users can view own company deduction types"
  on public.deduction_types for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert deduction types"
  on public.deduction_types for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update deduction types"
  on public.deduction_types for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete deduction types"
  on public.deduction_types for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.deduction_types to authenticated;
grant select, insert, update, delete on public.deduction_types to service_role;

-- ── 3. leave_types ───────────────────────────────────────────
create table if not exists public.leave_types (
  id                   uuid        primary key default gen_random_uuid(),
  company_id           uuid        not null references public.companies(id) on delete cascade,
  code                 text        not null,
  name                 text        not null,
  description          text        not null default '',
  calculation          text        not null default 'Paid'
    check (calculation in ('Paid', 'Unpaid')),
  default_entitlement  integer     not null default 0,
  max_consecutive_days integer,
  deduct_from_balance  boolean     not null default true,
  active               boolean     not null default true,
  created_at           timestamptz not null default now(),
  unique (company_id, code)
);

alter table public.leave_types enable row level security;

create policy "Users can view own company leave types"
  on public.leave_types for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert leave types"
  on public.leave_types for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update leave types"
  on public.leave_types for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete leave types"
  on public.leave_types for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.leave_types to authenticated;
grant select, insert, update, delete on public.leave_types to service_role;

-- ── 4. loan_types ────────────────────────────────────────────
create table if not exists public.loan_types (
  id                uuid           primary key default gen_random_uuid(),
  company_id        uuid           not null references public.companies(id) on delete cascade,
  code              text           not null,
  name              text           not null,
  description       text           not null default '',
  repayment_method  text           not null default 'Payroll Deduction'
    check (repayment_method in ('Payroll Deduction', 'Manual', 'Both')),
  max_amount        numeric(15, 2),
  max_installments  integer,
  interest_rate     numeric(7, 2)  not null default 0,
  requires_approval boolean        not null default true,
  active            boolean        not null default true,
  created_at        timestamptz    not null default now(),
  unique (company_id, code)
);

alter table public.loan_types enable row level security;

create policy "Users can view own company loan types"
  on public.loan_types for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert loan types"
  on public.loan_types for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update loan types"
  on public.loan_types for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete loan types"
  on public.loan_types for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.loan_types to authenticated;
grant select, insert, update, delete on public.loan_types to service_role;

-- ── 5. advance_types ─────────────────────────────────────────
create table if not exists public.advance_types (
  id                uuid           primary key default gen_random_uuid(),
  company_id        uuid           not null references public.companies(id) on delete cascade,
  code              text           not null,
  name              text           not null,
  description       text           not null default '',
  repayment_method  text           not null default 'Payroll Deduction'
    check (repayment_method in ('Payroll Deduction', 'Manual', 'Both')),
  max_amount        numeric(15, 2),
  max_installments  integer,
  requires_approval boolean        not null default true,
  active            boolean        not null default true,
  created_at        timestamptz    not null default now(),
  unique (company_id, code)
);

alter table public.advance_types enable row level security;

create policy "Users can view own company advance types"
  on public.advance_types for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert advance types"
  on public.advance_types for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update advance types"
  on public.advance_types for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete advance types"
  on public.advance_types for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.advance_types to authenticated;
grant select, insert, update, delete on public.advance_types to service_role;

-- ── 6. time_settings (1 row per company) ─────────────────────
create table if not exists public.time_settings (
  id                         uuid          primary key default gen_random_uuid(),
  company_id                 uuid          not null unique references public.companies(id) on delete cascade,

  -- Working week
  working_days               integer[]     not null default '{1,2,3,4,5}',
  work_start                 text          not null default '08:00',
  work_end                   text          not null default '17:00',
  lunch_break_minutes        integer       not null default 60,
  standard_hours_per_day     numeric(5, 2) not null default 8,

  -- Attendance rules
  late_grace_minutes         integer       not null default 15,
  half_day_below_hours       numeric(5, 2) not null default 5,
  rounding_minutes           integer       not null default 0,
  auto_check_out_time        text          not null default '',

  -- Overtime
  overtime_enabled           boolean       not null default true,
  overtime_after_hours       numeric(5, 2) not null default 8,
  overtime_rate_workday      numeric(5, 2) not null default 1.5,
  overtime_rate_rest_day     numeric(5, 2) not null default 1.5,
  overtime_rate_holiday      numeric(5, 2) not null default 2,
  overtime_monthly_cap_hours numeric(6, 2) not null default 0,

  -- Pay period
  pay_frequency              text          not null default 'monthly'
    check (pay_frequency in ('monthly', 'fortnightly', 'weekly')),
  pay_day                    integer       not null default 25,
  cut_off_day                integer       not null default 20,
  pay_weekday                integer       not null default 5,
  days_basis                 text          not null default 'calendar'
    check (days_basis in ('calendar', 'working', 'fixed')),
  fixed_days_per_month       integer       not null default 26,
  financial_year_start_month integer       not null default 1,
  leave_year_start_month     integer       not null default 1,

  -- Regional
  time_zone                  text          not null default 'Africa/Dar_es_Salaam',
  week_starts_on             integer       not null default 1,
  use_24_hour_clock          boolean       not null default true,

  -- Lists stored as structured JSON arrays
  holidays                   jsonb         not null default '[]'::jsonb,
  shifts                     jsonb         not null default '[]'::jsonb,

  updated_at                 timestamptz   not null default now()
);

alter table public.time_settings enable row level security;

create policy "Users can view own company time settings"
  on public.time_settings for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert time settings"
  on public.time_settings for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update time settings"
  on public.time_settings for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete time settings"
  on public.time_settings for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.time_settings to authenticated;
grant select, insert, update, delete on public.time_settings to service_role;
