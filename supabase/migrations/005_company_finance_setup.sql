-- ============================================================
-- 005_company_finance_setup.sql
-- Tables for company bank accounts, cost centers, payment
-- methods, and GL accounts with per-company RLS.
-- ============================================================

-- ── 1. company_bank_accounts ─────────────────────────────────
create table if not exists public.company_bank_accounts (
  id             uuid        primary key default gen_random_uuid(),
  company_id     uuid        not null references public.companies(id) on delete cascade,
  account_number text        not null,
  bank_name      text        not null,
  branch         text        not null default '',
  address        text        not null default '',
  account_name   text        not null,
  currency       text        not null default 'TZS',
  created_at     timestamptz not null default now(),
  unique (company_id, bank_name, account_number)
);

alter table public.company_bank_accounts enable row level security;

create policy "Users can view own company bank accounts"
  on public.company_bank_accounts for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert company bank accounts"
  on public.company_bank_accounts for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update company bank accounts"
  on public.company_bank_accounts for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete company bank accounts"
  on public.company_bank_accounts for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.company_bank_accounts to authenticated;
grant select, insert, update, delete on public.company_bank_accounts to service_role;

-- ── 2. cost_centers ──────────────────────────────────────────
create table if not exists public.cost_centers (
  id          uuid        primary key default gen_random_uuid(),
  company_id  uuid        not null references public.companies(id) on delete cascade,
  code        text        not null,
  name        text        not null,
  description text        not null default '',
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),
  unique (company_id, code)
);

alter table public.cost_centers enable row level security;

create policy "Users can view own company cost centers"
  on public.cost_centers for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert cost centers"
  on public.cost_centers for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update cost centers"
  on public.cost_centers for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete cost centers"
  on public.cost_centers for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.cost_centers to authenticated;
grant select, insert, update, delete on public.cost_centers to service_role;

-- ── 3. payment_methods ───────────────────────────────────────
create table if not exists public.payment_methods (
  id          uuid        primary key default gen_random_uuid(),
  company_id  uuid        not null references public.companies(id) on delete cascade,
  code        text        not null default '',
  name        text        not null,
  type        text        not null default 'other'
    check (type in ('cash', 'bank', 'mobile_money', 'cheque', 'other')),
  description text        not null default '',
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),
  unique (company_id, name)
);

alter table public.payment_methods enable row level security;

create policy "Users can view own company payment methods"
  on public.payment_methods for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert payment methods"
  on public.payment_methods for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update payment methods"
  on public.payment_methods for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete payment methods"
  on public.payment_methods for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.payment_methods to authenticated;
grant select, insert, update, delete on public.payment_methods to service_role;

-- ── 4. gl_accounts ───────────────────────────────────────────
create table if not exists public.gl_accounts (
  id             uuid           primary key default gen_random_uuid(),
  company_id     uuid           not null references public.companies(id) on delete cascade,
  account_number text           not null,
  description    text           not null,
  debit          numeric(15, 2) not null default 0,
  credit         numeric(15, 2) not null default 0,
  active         boolean        not null default true,
  created_at     timestamptz    not null default now(),
  unique (company_id, account_number)
);

alter table public.gl_accounts enable row level security;

create policy "Users can view own company GL accounts"
  on public.gl_accounts for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert GL accounts"
  on public.gl_accounts for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update GL accounts"
  on public.gl_accounts for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete GL accounts"
  on public.gl_accounts for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.gl_accounts to authenticated;
grant select, insert, update, delete on public.gl_accounts to service_role;
