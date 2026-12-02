-- ============================================================
-- 007_payroll_periods.sql
-- Tables for payroll_periods (referenced by period-scoped
-- payroll data) and active_payroll_period (1 per company).
-- ============================================================

-- ── 1. Helper: who can manage payroll periods ────────────────
-- Active Administrators and Payroll Officers (payroll access = 3)
create or replace function public.can_manage_payroll()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and status = 'Active'
      and role in ('administrator', 'payroll_officer')
  );
$$;

-- ── 2. payroll_periods ───────────────────────────────────────
create table if not exists public.payroll_periods (
  id                uuid        primary key default gen_random_uuid(),
  company_id        uuid        not null references public.companies(id) on delete cascade,
  period_code       text        not null, -- e.g. 'PER-202609'
  name              text        not null, -- e.g. 'September 2026'
  frequency         text        not null default 'Monthly'
    check (frequency in ('Monthly', 'Fortnightly', 'Weekly')),
  start_date        date        not null,
  end_date          date        not null,
  payment_date      date        not null,
  input_cutoff_date date        not null,
  status            text        not null default 'Open'
    check (status in ('Open', 'Closed', 'Locked')),
  notes             text        not null default '',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (company_id, period_code),
  unique (company_id, start_date, end_date),
  check (end_date >= start_date)
);

create index if not exists payroll_periods_company_start_idx
  on public.payroll_periods (company_id, start_date desc);

alter table public.payroll_periods enable row level security;

create policy "Users can view own company payroll periods"
  on public.payroll_periods for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert payroll periods"
  on public.payroll_periods for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers can update payroll periods"
  on public.payroll_periods for update to authenticated
  using  (public.can_manage_payroll() and company_id = public.current_user_company_id())
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Admins can delete payroll periods"
  on public.payroll_periods for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.payroll_periods to authenticated;
grant select, insert, update, delete on public.payroll_periods to service_role;

-- ── 3. active_payroll_period (1 row per company) ─────────────
create table if not exists public.active_payroll_period (
  company_id        uuid        primary key references public.companies(id) on delete cascade,
  payroll_period_id uuid        not null references public.payroll_periods(id) on delete restrict,
  updated_at        timestamptz not null default now()
);

alter table public.active_payroll_period enable row level security;

create policy "Users can view own company active payroll period"
  on public.active_payroll_period for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert active payroll period"
  on public.active_payroll_period for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers can update active payroll period"
  on public.active_payroll_period for update to authenticated
  using  (public.can_manage_payroll() and company_id = public.current_user_company_id())
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Admins can delete active payroll period"
  on public.active_payroll_period for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.active_payroll_period to authenticated;
grant select, insert, update, delete on public.active_payroll_period to service_role;
