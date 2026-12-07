-- ============================================================
-- 011_account_allocations_and_variables.sql
-- Tables for:
--   1. account_allocations (cost center + debit/credit GL mapping)
--   2. payment_variables   (Permanent / Temporary payment items)
--   3. payroll_variable_sets (Deductions, Bills, Advances variables)
-- ============================================================

-- ── Helper: who can manage accounting setup ──────────────────
create or replace function public.can_manage_accounting()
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
      and role in ('administrator', 'accountant')
  );
$$;

revoke all on function public.can_manage_accounting() from public;
grant execute on function public.can_manage_accounting() to authenticated;

-- ── 1. account_allocations ───────────────────────────────────
create table if not exists public.account_allocations (
  id                   uuid        primary key default gen_random_uuid(),
  company_id           uuid        not null references public.companies(id) on delete cascade,
  code                 text        not null,
  description          text        not null,
  allocation_type      text        not null default 'salary'
    check (allocation_type in ('salary', 'allowance', 'deduction', 'advance', 'loan', 'other')),
  cost_center_id       uuid        not null references public.cost_centers(id) on delete restrict,
  debit_gl_account_id  uuid        not null references public.gl_accounts(id) on delete restrict,
  credit_gl_account_id uuid        not null references public.gl_accounts(id) on delete restrict,
  active               boolean     not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (company_id, code),
  check (debit_gl_account_id <> credit_gl_account_id)
);

create index if not exists account_allocations_company_idx
  on public.account_allocations (company_id, allocation_type, active);

create or replace function public.guard_account_allocation_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cc_company     uuid;
  debit_company  uuid;
  credit_company uuid;
begin
  select company_id into cc_company from public.cost_centers where id = new.cost_center_id;
  select company_id into debit_company from public.gl_accounts where id = new.debit_gl_account_id;
  select company_id into credit_company from public.gl_accounts where id = new.credit_gl_account_id;

  if cc_company is null or cc_company <> new.company_id then
    raise exception 'Selected cost center must belong to your company.';
  end if;

  if debit_company is null or debit_company <> new.company_id then
    raise exception 'Selected debit GL account must belong to your company.';
  end if;

  if credit_company is null or credit_company <> new.company_id then
    raise exception 'Selected credit GL account must belong to your company.';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_account_allocation_row on public.account_allocations;
create trigger trg_guard_account_allocation_row
  before insert or update on public.account_allocations
  for each row
  execute function public.guard_account_allocation_row();

alter table public.account_allocations enable row level security;

create policy "Users can view own company account allocations"
  on public.account_allocations for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Accounting managers can insert account allocations"
  on public.account_allocations for insert to authenticated
  with check (public.can_manage_accounting() and company_id = public.current_user_company_id());

create policy "Accounting managers can update account allocations"
  on public.account_allocations for update to authenticated
  using  (public.can_manage_accounting() and company_id = public.current_user_company_id())
  with check (public.can_manage_accounting() and company_id = public.current_user_company_id());

create policy "Accounting managers can delete account allocations"
  on public.account_allocations for delete to authenticated
  using (public.can_manage_accounting() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.account_allocations to authenticated;
grant select, insert, update, delete on public.account_allocations to service_role;

-- ── 2. payment_variables ─────────────────────────────────────
create table if not exists public.payment_variables (
  id          uuid        primary key default gen_random_uuid(),
  company_id  uuid        not null references public.companies(id) on delete cascade,
  name        text        not null,
  category    text        not null default 'Permanent'
    check (category in ('Permanent', 'Temporary')),
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists payment_variables_company_name_uniq
  on public.payment_variables (company_id, lower(name));

alter table public.payment_variables enable row level security;

create policy "Users can view own company payment variables"
  on public.payment_variables for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert payment variables"
  on public.payment_variables for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update payment variables"
  on public.payment_variables for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete payment variables"
  on public.payment_variables for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.payment_variables to authenticated;
grant select, insert, update, delete on public.payment_variables to service_role;

-- ── 3. payroll_variable_sets (Deductions, Bills, Advances) ───
create table if not exists public.payroll_variable_sets (
  id          uuid        primary key default gen_random_uuid(),
  company_id  uuid        not null references public.companies(id) on delete cascade,
  kind        text        not null
    check (kind in ('deduction', 'bill', 'advance')),
  name        text        not null,
  category    text        not null default 'Permanent'
    check (category in ('Permanent', 'Temporary')),
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists payroll_variable_sets_company_kind_name_uniq
  on public.payroll_variable_sets (company_id, kind, lower(name));

create index if not exists payroll_variable_sets_company_kind_idx
  on public.payroll_variable_sets (company_id, kind, created_at);

alter table public.payroll_variable_sets enable row level security;

create policy "Users can view own company payroll variable sets"
  on public.payroll_variable_sets for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert payroll variable sets"
  on public.payroll_variable_sets for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update payroll variable sets"
  on public.payroll_variable_sets for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete payroll variable sets"
  on public.payroll_variable_sets for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.payroll_variable_sets to authenticated;
grant select, insert, update, delete on public.payroll_variable_sets to service_role;

