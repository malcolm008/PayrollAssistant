-- ============================================================
-- 016_payroll_registrations.sql
-- Period-scoped employee payroll registrations with RLS and
-- triggers enforcing Active employee + existing payroll input.
-- ============================================================

create table if not exists public.payroll_registrations (
  id                uuid        primary key default gen_random_uuid(),
  company_id        uuid        not null references public.companies(id) on delete cascade,
  payroll_period_id uuid        not null references public.payroll_periods(id) on delete cascade,
  employee_id       uuid        not null references public.employees(id) on delete cascade,
  status            text        not null default 'Registered'
    check (status in ('Registered', 'Processed', 'Paid')),
  registered_by     uuid        references public.profiles(id) on delete set null,
  registered_at     timestamptz not null default now(),
  notes             text        not null default '',
  unique (company_id, payroll_period_id, employee_id)
);

create index if not exists payroll_registrations_period_idx
  on public.payroll_registrations (company_id, payroll_period_id, registered_at desc);

create or replace function public.guard_payroll_registration_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  emp_company    uuid;
  emp_status     text;
  period_company uuid;
  period_status  text;
  has_input      boolean;
begin
  select company_id, status
    into emp_company, emp_status
  from public.employees
  where id = new.employee_id;

  if emp_company is null or emp_company <> new.company_id then
    raise exception 'Selected employee must belong to your company.';
  end if;

  if emp_status <> 'Active' then
    raise exception 'Only active employees can be registered for payroll.';
  end if;

  select company_id, status
    into period_company, period_status
  from public.payroll_periods
  where id = new.payroll_period_id;

  if period_company is null or period_company <> new.company_id then
    raise exception 'Selected payroll period must belong to your company.';
  end if;

  if period_status <> 'Open' then
    raise exception 'Payroll registrations can only be modified on an Open payroll period.';
  end if;

  select (
    exists (
      select 1
      from public.employee_payroll_profiles p
      where p.company_id = new.company_id
        and p.employee_id = new.employee_id
    )
    or exists (
      select 1
      from public.employee_period_payroll_inputs i
      where i.company_id = new.company_id
        and i.employee_id = new.employee_id
        and (i.payroll_period_id = new.payroll_period_id or i.payroll_period_id is null)
    )
  ) into has_input;

  if not has_input then
    raise exception 'Employee must have payroll input recorded before registration.';
  end if;

  if new.registered_by is null then
    new.registered_by := auth.uid();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_payroll_registration_write on public.payroll_registrations;
create trigger trg_guard_payroll_registration_write
  before insert or update on public.payroll_registrations
  for each row
  execute function public.guard_payroll_registration_write();

create or replace function public.guard_payroll_registration_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  period_status text;
begin
  select status
    into period_status
  from public.payroll_periods
  where id = old.payroll_period_id;

  if period_status is not null and period_status <> 'Open' then
    raise exception 'Cannot drop employees from a % payroll period.', period_status;
  end if;

  if old.status = 'Paid' then
    raise exception 'Cannot drop an employee whose payroll has already been marked Paid.';
  end if;

  return old;
end;
$$;

drop trigger if exists trg_guard_payroll_registration_delete on public.payroll_registrations;
create trigger trg_guard_payroll_registration_delete
  before delete on public.payroll_registrations
  for each row
  execute function public.guard_payroll_registration_delete();

alter table public.payroll_registrations enable row level security;

create policy "Users can view own company payroll registrations"
  on public.payroll_registrations for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert payroll registrations"
  on public.payroll_registrations for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers can update payroll registrations"
  on public.payroll_registrations for update to authenticated
  using  (public.can_manage_payroll() and company_id = public.current_user_company_id())
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers can delete payroll registrations"
  on public.payroll_registrations for delete to authenticated
  using (public.can_manage_payroll() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.payroll_registrations to authenticated;
grant select, insert, update, delete on public.payroll_registrations to service_role;
