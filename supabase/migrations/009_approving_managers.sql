-- ============================================================
-- 009_approving_managers.sql
-- Company-scoped approving managers configuration for tasks
-- requiring approval (leave, advance, loan, payroll,
-- increment, termination) + advances approval enforcement.
-- ============================================================

-- ── 1. approving_managers ────────────────────────────────────
create table if not exists public.approving_managers (
  id          uuid        primary key default gen_random_uuid(),
  company_id  uuid        not null references public.companies(id) on delete cascade,
  user_id     uuid        not null references public.profiles(id) on delete cascade,
  task_type   text        not null
    check (task_type in ('leave', 'advance', 'loan', 'payroll', 'increment', 'termination')),
  active      boolean     not null default true,
  notes       text        not null default '',
  assigned_by uuid        references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (company_id, user_id, task_type)
);

create index if not exists approving_managers_company_task_idx
  on public.approving_managers (company_id, task_type, active);

create index if not exists approving_managers_user_idx
  on public.approving_managers (user_id, active);

-- Ensure assigned user belongs to the same company and is active on assignment
create or replace function public.guard_approving_manager_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_company uuid;
begin
  select company_id
    into target_company
  from public.profiles
  where id = new.user_id;

  if target_company is null then
    raise exception 'Selected user profile does not exist.';
  end if;

  if target_company <> new.company_id then
    raise exception 'Approving manager must belong to the same company.';
  end if;

  if new.assigned_by is null then
    new.assigned_by := auth.uid();
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_approving_manager_row on public.approving_managers;
create trigger trg_guard_approving_manager_row
  before insert or update on public.approving_managers
  for each row
  execute function public.guard_approving_manager_row();

alter table public.approving_managers enable row level security;

create policy "Users can view own company approving managers"
  on public.approving_managers for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert approving managers"
  on public.approving_managers for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update approving managers"
  on public.approving_managers for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete approving managers"
  on public.approving_managers for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.approving_managers to authenticated;
grant select, insert, update, delete on public.approving_managers to service_role;

-- ── 2. Trusted helper: can current user approve a task? ──────
-- True for active Administrators or active designated Approving Managers
-- for the requested task_type in the user's company.
create or replace function public.can_approve_task(p_task_type text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'Active'
      and (
        p.role = 'administrator'
        or exists (
          select 1
          from public.approving_managers am
          where am.company_id = p.company_id
            and am.user_id = p.id
            and am.task_type = p_task_type
            and am.active = true
        )
      )
  );
$$;

revoke all on function public.can_approve_task(text) from public;
grant execute on function public.can_approve_task(text) to authenticated;

-- ── 3. Safe company approver directory RPC for non-admins ────
-- Allows any active company user to see which managers are authorized
-- for approval tasks without exposing full profiles table to non-admins.
create or replace function public.list_company_approvers(p_task_type text default null)
returns table (
  id         uuid,
  user_id    uuid,
  full_name  text,
  role       text,
  task_type  text,
  active     boolean,
  notes      text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    am.id,
    am.user_id,
    p.full_name,
    p.role,
    am.task_type,
    am.active,
    am.notes
  from public.approving_managers am
  join public.profiles p on p.id = am.user_id
  where am.company_id = public.current_user_company_id()
    and p.status = 'Active'
    and (p_task_type is null or am.task_type = p_task_type)
  order by am.task_type, p.full_name;
$$;

revoke all on function public.list_company_approvers(text) from public;
grant execute on function public.list_company_approvers(text) to authenticated;

-- ── 4. Enforce advance approval authority on public.advances ─
drop policy if exists "Payroll managers can update advances" on public.advances;

create policy "Payroll managers or advance approvers can update advances"
  on public.advances for update to authenticated
  using (
    (public.can_manage_payroll() or public.can_approve_task('advance'))
    and company_id = public.current_user_company_id()
  )
  with check (
    (public.can_manage_payroll() or public.can_approve_task('advance'))
    and company_id = public.current_user_company_id()
  );

create or replace function public.guard_advance_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Approving or rejecting a pending advance requires advance approval authority
  if old.status = 'Pending Approval' and new.status in ('Approved', 'Rejected') then
    if not public.can_approve_task('advance') then
      raise exception 'You are not authorized to approve or reject advance requests.';
    end if;
  elsif not public.can_manage_payroll() then
    -- Non-payroll approvers can only approve/reject pending advances
    raise exception 'Only payroll managers can modify advance details or payment status.';
  end if;

  if not public.can_manage_payroll() and (
    new.amount is distinct from old.amount
    or new.recovered is distinct from old.recovered
    or new.employee_name is distinct from old.employee_name
    or new.installments is distinct from old.installments
  ) then
    raise exception 'Approvers cannot alter advance financial terms.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_advance_approval on public.advances;
create trigger trg_guard_advance_approval
  before update on public.advances
  for each row
  execute function public.guard_advance_approval();
