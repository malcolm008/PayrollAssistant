-- ============================================================
-- 017_leave_management.sql
-- Company-scoped leave calendar months and leave applications
-- with RLS and leave-approval enforcement via can_approve_task('leave').
-- ============================================================

-- ── 1. Helper: who can manage leave calendar & applications ──
create or replace function public.can_manage_leave()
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

revoke all on function public.can_manage_leave() from public;
grant execute on function public.can_manage_leave() to authenticated;

-- ── 2. leave_calendar_months ─────────────────────────────────
create table if not exists public.leave_calendar_months (
  id          uuid        primary key default gen_random_uuid(),
  company_id  uuid        not null references public.companies(id) on delete cascade,
  month       text        not null check (month ~ '^\d{4}-\d{2}$'),
  days        jsonb       not null default '[]'::jsonb,
  updated_by  uuid        references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, month)
);

create index if not exists leave_calendar_months_lookup_idx
  on public.leave_calendar_months (company_id, month);

alter table public.leave_calendar_months enable row level security;

create policy "Users can view own company leave calendar"
  on public.leave_calendar_months for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "HR and admins can insert leave calendar"
  on public.leave_calendar_months for insert to authenticated
  with check (public.can_manage_leave() and company_id = public.current_user_company_id());

create policy "HR and admins can update leave calendar"
  on public.leave_calendar_months for update to authenticated
  using  (public.can_manage_leave() and company_id = public.current_user_company_id())
  with check (public.can_manage_leave() and company_id = public.current_user_company_id());

create policy "HR and admins can delete leave calendar"
  on public.leave_calendar_months for delete to authenticated
  using (public.can_manage_leave() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.leave_calendar_months to authenticated;
grant select, insert, update, delete on public.leave_calendar_months to service_role;

-- ── 3. leave_applications ────────────────────────────────────
create table if not exists public.leave_applications (
  id                  uuid        primary key default gen_random_uuid(),
  company_id          uuid        not null references public.companies(id) on delete cascade,
  employee_id         uuid        not null references public.employees(id) on delete cascade,
  leave_type_id       uuid        references public.leave_types(id) on delete set null,
  leave_type_name     text        not null,
  deduct_from_balance boolean     not null default true,
  from_date           date        not null,
  to_date             date        not null,
  days                integer     not null check (days > 0),
  reason              text        not null default '',
  status              text        not null default 'Pending'
    check (status in ('Pending', 'Approved', 'Rejected', 'Cancelled')),
  submitted_by        uuid        references public.profiles(id) on delete set null,
  submitted_at        timestamptz not null default now(),
  reviewed_by         uuid        references public.profiles(id) on delete set null,
  reviewed_by_name    text,
  reviewed_at         timestamptz,
  rejection_reason    text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (to_date >= from_date)
);

create index if not exists leave_applications_company_emp_idx
  on public.leave_applications (company_id, employee_id, status);

create index if not exists leave_applications_company_dates_idx
  on public.leave_applications (company_id, from_date desc);

create or replace function public.guard_leave_application_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  emp_company uuid;
  emp_status  text;
  lt_company  uuid;
begin
  select company_id, status
    into emp_company, emp_status
  from public.employees
  where id = new.employee_id;

  if emp_company is null or emp_company <> new.company_id then
    raise exception 'Selected employee must belong to your company.';
  end if;

  if tg_op = 'INSERT' then
    if emp_status <> 'Active' then
      raise exception 'Only active employees can apply for leave.';
    end if;

    if new.submitted_by is null then
      new.submitted_by := auth.uid();
    end if;
  end if;

  if new.leave_type_id is not null then
    select company_id
      into lt_company
    from public.leave_types
    where id = new.leave_type_id;

    if lt_company is null or lt_company <> new.company_id then
      raise exception 'Selected leave type must belong to your company.';
    end if;
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'Pending' and new.status in ('Approved', 'Rejected') then
      if not public.can_approve_task('leave') then
        raise exception 'You are not authorized to approve or reject leave applications.';
      end if;
      if new.reviewed_by is null then
        new.reviewed_by := auth.uid();
      end if;
      if new.reviewed_at is null then
        new.reviewed_at := now();
      end if;
    elsif not public.can_manage_leave() then
      raise exception 'Only HR officers or administrators can modify leave applications.';
    end if;

    if not public.can_manage_leave() and (
      new.employee_id is distinct from old.employee_id
      or new.from_date is distinct from old.from_date
      or new.to_date is distinct from old.to_date
      or new.days is distinct from old.days
    ) then
      raise exception 'Approvers cannot alter leave dates or employee details.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_leave_application_row on public.leave_applications;
create trigger trg_guard_leave_application_row
  before insert or update on public.leave_applications
  for each row
  execute function public.guard_leave_application_row();

alter table public.leave_applications enable row level security;

create policy "Users can view own company leave applications"
  on public.leave_applications for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "HR and admins can insert leave applications"
  on public.leave_applications for insert to authenticated
  with check (public.can_manage_leave() and company_id = public.current_user_company_id());

create policy "HR or leave approvers can update leave applications"
  on public.leave_applications for update to authenticated
  using (
    (public.can_manage_leave() or public.can_approve_task('leave'))
    and company_id = public.current_user_company_id()
  )
  with check (
    (public.can_manage_leave() or public.can_approve_task('leave'))
    and company_id = public.current_user_company_id()
  );

create policy "HR and admins can delete leave applications"
  on public.leave_applications for delete to authenticated
  using (public.can_manage_leave() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.leave_applications to authenticated;
grant select, insert, update, delete on public.leave_applications to service_role;
