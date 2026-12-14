-- ============================================================
-- 018_increments_broadcast_pension.sql
-- Company-scoped tables, RLS, and RPC helpers for:
--   1. Salary Increments (Global & Individual) with approval
--      enforcement via public.can_approve_task('increment')
--   2. Payslip Broadcast Messages (period-scoped)
--   3. Pension Receipts (NSSF, PSSSF, Company PF per period)
-- ============================================================

-- ── 1. salary_increment_batches ──────────────────────────────
create table if not exists public.salary_increment_batches (
  id                     uuid           primary key default gen_random_uuid(),
  company_id             uuid           not null references public.companies(id) on delete cascade,
  kind                   text           not null check (kind in ('global', 'individual')),
  method                 text           not null check (method in ('percentage', 'fixed')),
  value                  numeric(15, 4) not null check (value > 0),
  effective_date         date           not null,
  apply_to               text           not null default 'all'
    check (apply_to in ('all', 'department', 'individual')),
  department             text           not null default '',
  employee_status        text           not null default 'Active'
    check (employee_status in ('Active', 'All', 'Individual')),
  reason                 text           not null default '',
  status                 text           not null default 'Pending'
    check (status in ('Pending', 'Applied', 'Rejected')),
  affected_count         integer        not null default 0 check (affected_count >= 0),
  total_previous_payroll numeric(15, 2) not null default 0,
  total_increase         numeric(15, 2) not null default 0,
  total_new_payroll      numeric(15, 2) not null default 0,
  submitted_by           uuid           references public.profiles(id) on delete set null,
  submitted_by_name      text           not null default '',
  approved_by            uuid           references public.profiles(id) on delete set null,
  approved_by_name       text,
  approved_at            timestamptz,
  rejection_reason       text,
  created_at             timestamptz    not null default now(),
  updated_at             timestamptz    not null default now()
);

create index if not exists salary_increment_batches_company_idx
  on public.salary_increment_batches (company_id, created_at desc);

create index if not exists salary_increment_batches_status_idx
  on public.salary_increment_batches (company_id, status, created_at desc);

create or replace function public.guard_salary_increment_batch_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.submitted_by is null then
    new.submitted_by := auth.uid();
  end if;
  -- Always insert as Pending; transitions happen via apply/reject RPCs.
  new.status := 'Pending';
  new.approved_by := null;
  new.approved_by_name := null;
  new.approved_at := null;
  new.rejection_reason := null;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_salary_increment_batch_insert on public.salary_increment_batches;
create trigger trg_guard_salary_increment_batch_insert
  before insert on public.salary_increment_batches
  for each row
  execute function public.guard_salary_increment_batch_insert();

alter table public.salary_increment_batches enable row level security;

create policy "Users can view own company salary increment batches"
  on public.salary_increment_batches for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers and increment approvers can insert batches"
  on public.salary_increment_batches for insert to authenticated
  with check (
    (public.can_manage_payroll() or public.can_approve_task('increment'))
    and company_id = public.current_user_company_id()
  );

create policy "Admins can delete salary increment batches"
  on public.salary_increment_batches for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, delete on public.salary_increment_batches to authenticated;
grant select, insert, update, delete on public.salary_increment_batches to service_role;

-- ── 2. salary_increment_items ────────────────────────────────
create table if not exists public.salary_increment_items (
  id              uuid           primary key default gen_random_uuid(),
  company_id      uuid           not null references public.companies(id) on delete cascade,
  batch_id        uuid           not null references public.salary_increment_batches(id) on delete cascade,
  employee_id     uuid           not null references public.employees(id) on delete cascade,
  employee_name   text           not null,
  department      text           not null default '',
  previous_salary numeric(15, 2) not null check (previous_salary >= 0),
  increase_amount numeric(15, 2) not null check (increase_amount >= 0),
  new_salary      numeric(15, 2) not null check (new_salary >= 0),
  created_at      timestamptz    not null default now(),
  unique (batch_id, employee_id)
);

create index if not exists salary_increment_items_batch_idx
  on public.salary_increment_items (batch_id);

create index if not exists salary_increment_items_employee_idx
  on public.salary_increment_items (company_id, employee_id);

create or replace function public.guard_salary_increment_item()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  batch_company uuid;
  batch_status  text;
  emp_company   uuid;
begin
  select company_id, status
    into batch_company, batch_status
  from public.salary_increment_batches
  where id = new.batch_id;

  if batch_company is null or batch_company <> new.company_id then
    raise exception 'Increment item batch must belong to your company.';
  end if;

  if batch_status <> 'Pending' then
    raise exception 'Items can only be added to Pending increment batches.';
  end if;

  select company_id into emp_company from public.employees where id = new.employee_id;
  if emp_company is null or emp_company <> new.company_id then
    raise exception 'Selected employee must belong to your company.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_salary_increment_item on public.salary_increment_items;
create trigger trg_guard_salary_increment_item
  before insert on public.salary_increment_items
  for each row
  execute function public.guard_salary_increment_item();

alter table public.salary_increment_items enable row level security;

create policy "Users can view own company salary increment items"
  on public.salary_increment_items for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers and increment approvers can insert items"
  on public.salary_increment_items for insert to authenticated
  with check (
    (public.can_manage_payroll() or public.can_approve_task('increment'))
    and company_id = public.current_user_company_id()
  );

grant select, insert on public.salary_increment_items to authenticated;
grant select, insert, update, delete on public.salary_increment_items to service_role;

-- ── 3. Atomic RPCs for applying / rejecting increments ────────
create or replace function public.apply_salary_increment_batch(
  p_batch_id uuid,
  p_reviewer_name text default null
)
returns public.salary_increment_batches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch   public.salary_increment_batches%rowtype;
  v_item    record;
  v_name    text;
begin
  if not public.can_approve_task('increment') then
    raise exception 'You are not authorized to approve or apply salary increments.';
  end if;

  select *
    into v_batch
  from public.salary_increment_batches
  where id = p_batch_id
    and company_id = public.current_user_company_id()
  for update;

  if not found then
    raise exception 'Salary increment batch not found.';
  end if;

  if v_batch.status <> 'Pending' then
    raise exception 'Only Pending salary increment batches can be applied.';
  end if;

  select coalesce(nullif(trim(p_reviewer_name), ''), full_name, '')
    into v_name
  from public.profiles
  where id = auth.uid();

  for v_item in
    select employee_id, new_salary
    from public.salary_increment_items
    where batch_id = p_batch_id
      and company_id = v_batch.company_id
  loop
    update public.employees
       set salary = v_item.new_salary,
           updated_at = now()
     where id = v_item.employee_id
       and company_id = v_batch.company_id;

    update public.employee_payroll_profiles
       set basic_salary = v_item.new_salary,
           updated_at = now()
     where employee_id = v_item.employee_id
       and company_id = v_batch.company_id;
  end loop;

  update public.salary_increment_batches
     set status = 'Applied',
         approved_by = auth.uid(),
         approved_by_name = coalesce(v_name, ''),
         approved_at = now(),
         updated_at = now()
   where id = p_batch_id
  returning * into v_batch;

  return v_batch;
end;
$$;

create or replace function public.reject_salary_increment_batch(
  p_batch_id uuid,
  p_reason text default null,
  p_reviewer_name text default null
)
returns public.salary_increment_batches
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch public.salary_increment_batches%rowtype;
  v_name  text;
begin
  if not public.can_approve_task('increment') then
    raise exception 'You are not authorized to reject salary increments.';
  end if;

  select *
    into v_batch
  from public.salary_increment_batches
  where id = p_batch_id
    and company_id = public.current_user_company_id()
  for update;

  if not found then
    raise exception 'Salary increment batch not found.';
  end if;

  if v_batch.status <> 'Pending' then
    raise exception 'Only Pending salary increment batches can be rejected.';
  end if;

  select coalesce(nullif(trim(p_reviewer_name), ''), full_name, '')
    into v_name
  from public.profiles
  where id = auth.uid();

  update public.salary_increment_batches
     set status = 'Rejected',
         approved_by = auth.uid(),
         approved_by_name = coalesce(v_name, ''),
         approved_at = now(),
         rejection_reason = nullif(trim(coalesce(p_reason, '')), ''),
         updated_at = now()
   where id = p_batch_id
  returning * into v_batch;

  return v_batch;
end;
$$;

revoke all on function public.apply_salary_increment_batch(uuid, text) from public;
grant execute on function public.apply_salary_increment_batch(uuid, text) to authenticated;

revoke all on function public.reject_salary_increment_batch(uuid, text, text) from public;
grant execute on function public.reject_salary_increment_batch(uuid, text, text) to authenticated;

-- ── 4. payslip_broadcasts ────────────────────────────────────
create table if not exists public.payslip_broadcasts (
  id                  uuid        primary key default gen_random_uuid(),
  company_id          uuid        not null references public.companies(id) on delete cascade,
  payroll_period_id   uuid        references public.payroll_periods(id) on delete set null,
  payroll_period_name text        not null,
  message             text        not null check (char_length(trim(message)) > 0 and char_length(message) <= 500),
  recipient_count     integer     not null default 0 check (recipient_count >= 0),
  status              text        not null default 'Sent' check (status in ('Sent')),
  sent_by             uuid        references public.profiles(id) on delete set null,
  sent_by_name        text        not null default '',
  sent_at             timestamptz not null default now(),
  created_at          timestamptz not null default now()
);

create index if not exists payslip_broadcasts_company_idx
  on public.payslip_broadcasts (company_id, sent_at desc);

create or replace function public.guard_payslip_broadcast_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  period_company uuid;
begin
  if new.payroll_period_id is not null then
    select company_id into period_company from public.payroll_periods where id = new.payroll_period_id;
    if period_company is null or period_company <> new.company_id then
      raise exception 'Selected payroll period must belong to your company.';
    end if;
  end if;

  if new.sent_by is null then
    new.sent_by := auth.uid();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_payslip_broadcast_row on public.payslip_broadcasts;
create trigger trg_guard_payslip_broadcast_row
  before insert on public.payslip_broadcasts
  for each row
  execute function public.guard_payslip_broadcast_row();

alter table public.payslip_broadcasts enable row level security;

create policy "Users can view own company payslip broadcasts"
  on public.payslip_broadcasts for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert payslip broadcasts"
  on public.payslip_broadcasts for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Admins can delete payslip broadcasts"
  on public.payslip_broadcasts for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, delete on public.payslip_broadcasts to authenticated;
grant select, insert, update, delete on public.payslip_broadcasts to service_role;

-- ── 5. pension_receipts ──────────────────────────────────────
create table if not exists public.pension_receipts (
  id                        uuid        primary key default gen_random_uuid(),
  company_id                uuid        not null references public.companies(id) on delete cascade,
  payroll_period_id         uuid        not null references public.payroll_periods(id) on delete cascade,
  payroll_period_name       text        not null,
  nssf_receipt_number       text        not null default '',
  nssf_receipt_date         date,
  psssf_receipt_number      text        not null default '',
  psssf_receipt_date        date,
  company_pf_receipt_number text        not null default '',
  company_pf_receipt_date   date,
  updated_by                uuid        references public.profiles(id) on delete set null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  unique (company_id, payroll_period_id)
);

create index if not exists pension_receipts_company_idx
  on public.pension_receipts (company_id, updated_at desc);

create or replace function public.guard_pension_receipt_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  period_company uuid;
begin
  select company_id into period_company from public.payroll_periods where id = new.payroll_period_id;
  if period_company is null or period_company <> new.company_id then
    raise exception 'Selected payroll period must belong to your company.';
  end if;

  if new.updated_by is null then
    new.updated_by := auth.uid();
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_pension_receipt_row on public.pension_receipts;
create trigger trg_guard_pension_receipt_row
  before insert or update on public.pension_receipts
  for each row
  execute function public.guard_pension_receipt_row();

alter table public.pension_receipts enable row level security;

create policy "Users can view own company pension receipts"
  on public.pension_receipts for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert pension receipts"
  on public.pension_receipts for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers can update pension receipts"
  on public.pension_receipts for update to authenticated
  using  (public.can_manage_payroll() and company_id = public.current_user_company_id())
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Admins can delete pension receipts"
  on public.pension_receipts for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.pension_receipts to authenticated;
grant select, insert, update, delete on public.pension_receipts to service_role;
