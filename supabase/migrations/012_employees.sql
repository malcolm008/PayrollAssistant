-- ============================================================
-- 012_employees.sql
-- Company-scoped employee roster table with RLS.
-- ============================================================

-- ── 1. Helper: who can manage employee records ───────────────
-- Active Administrators, HR Officers, and Payroll Officers
create or replace function public.can_manage_employees()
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
      and role in ('administrator', 'hr_officer', 'payroll_officer')
  );
$$;

-- Active Administrators and HR Officers (for deleting employee records)
create or replace function public.can_delete_employees()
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
      and role in ('administrator', 'hr_officer')
  );
$$;

revoke all on function public.can_manage_employees() from public;
grant execute on function public.can_manage_employees() to authenticated;

revoke all on function public.can_delete_employees() from public;
grant execute on function public.can_delete_employees() to authenticated;

-- ── 2. employees ─────────────────────────────────────────────
create table if not exists public.employees (
  id                       uuid           primary key default gen_random_uuid(),
  company_id               uuid           not null references public.companies(id) on delete cascade,
  employee_number          text           not null,
  surname                  text           not null,
  name                     text           not null,
  gender                   text           not null default 'Male'
    check (gender in ('Male', 'Female', 'Other')),
  date_of_birth            date,

  employment_type          text           not null default 'Full Time',
  department               text           not null default '',
  cost_code                text           not null default '',
  job_title                text           not null default '',

  -- Payroll defaults retained for downstream payroll/advance integrations
  currency                 text           not null default 'TZS',
  salary                   numeric(15, 2) not null default 0,
  allowances               jsonb          not null default '[]'::jsonb,
  paid_overtime            boolean        not null default true,

  email                    text           not null default '',
  phone                    text           not null default '',

  wcf_number               text           not null default '',
  national_id_number       text           not null default '',
  tin_number               text           not null default '',
  sdl_exemption            boolean        not null default false,

  residence                text           not null default '',
  company_house            boolean        not null default false,
  rented_house_rent_amount numeric(15, 2) not null default 0,

  leave_days_entitled      integer        not null default 28,
  status                   text           not null default 'Active'
    check (status in ('Active', 'Inactive')),

  created_at               timestamptz    not null default now(),
  updated_at               timestamptz    not null default now(),
  unique (company_id, employee_number)
);

create index if not exists employees_company_dept_idx
  on public.employees (company_id, department, surname);

create index if not exists employees_company_status_idx
  on public.employees (company_id, status);

alter table public.employees enable row level security;

create policy "Users can view own company employees"
  on public.employees for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "HR and payroll managers can insert employees"
  on public.employees for insert to authenticated
  with check (public.can_manage_employees() and company_id = public.current_user_company_id());

create policy "HR and payroll managers can update employees"
  on public.employees for update to authenticated
  using  (public.can_manage_employees() and company_id = public.current_user_company_id())
  with check (public.can_manage_employees() and company_id = public.current_user_company_id());

create policy "Admins and HR can delete employees"
  on public.employees for delete to authenticated
  using (public.can_delete_employees() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.employees to authenticated;
grant select, insert, update, delete on public.employees to service_role;
