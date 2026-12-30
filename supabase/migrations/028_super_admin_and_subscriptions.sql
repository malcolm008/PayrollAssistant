-- ============================================================
-- 028_super_admin_and_subscriptions.sql
-- System Owner (Super Admin) portal foundation:
--   1. public.super_admins (platform owners outside tenant companies)
--   2. public.company_subscriptions (single Full System Access yearly license)
--   3. public.subscription_payments (annual billing & renewal ledger)
--   4. public.platform_operating_costs & platform_projection_settings
--   5. Super Admin RLS read policies + helper functions
-- ============================================================

-- ── 1. Super Admins Table ────────────────────────────────────
create table if not exists public.super_admins (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null unique references auth.users(id) on delete cascade,
  full_name  text        not null,
  email      text        not null unique,
  active     boolean     not null default true,
  created_at timestamptz not null default now()
);

alter table public.super_admins enable row level security;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.super_admins
    where user_id = auth.uid()
      and active = true
  );
$$;

revoke all on function public.is_super_admin() from public;
grant execute on function public.is_super_admin() to authenticated;

drop policy if exists "Super admins can view own row" on public.super_admins;
create policy "Super admins can view own row"
  on public.super_admins for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

drop policy if exists "Super admins can manage super admins" on public.super_admins;
create policy "Super admins can manage super admins"
  on public.super_admins for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

grant select, insert, update, delete on public.super_admins to authenticated;
grant select, insert, update, delete on public.super_admins to service_role;

-- ── 2. Yearly Company Subscriptions (Single Full System Use) ─
create table if not exists public.company_subscriptions (
  id             uuid           primary key default gen_random_uuid(),
  company_id     uuid           not null unique references public.companies(id) on delete cascade,
  license_type   text           not null default 'Full System Access',
  billing_cycle  text           not null default 'yearly'
                                check (billing_cycle = 'yearly'),
  annual_fee     numeric(15, 2) not null default 1200000,
  currency       text           not null default 'TZS',
  status         text           not null default 'Active'
                                check (status in ('Active', 'Grace Period', 'Expired', 'Suspended')),
  start_date     date           not null default current_date,
  end_date       date           not null default (current_date + interval '1 year')::date,
  auto_renew     boolean        not null default true,
  contact_person text           not null default '',
  contact_email  text           not null default '',
  contact_phone  text           not null default '',
  notes          text           not null default '',
  created_at     timestamptz    not null default now(),
  updated_at     timestamptz    not null default now()
);

create index if not exists company_subscriptions_status_idx
  on public.company_subscriptions (status, end_date);

alter table public.company_subscriptions enable row level security;

drop policy if exists "Companies can view own subscription" on public.company_subscriptions;
create policy "Companies can view own subscription"
  on public.company_subscriptions for select to authenticated
  using (company_id = public.current_user_company_id());

drop policy if exists "Super admins manage all company subscriptions" on public.company_subscriptions;
create policy "Super admins manage all company subscriptions"
  on public.company_subscriptions for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Allow anon company-select screen to check whether a company is suspended
drop policy if exists "Anon can view company subscription status" on public.company_subscriptions;
create policy "Anon can view company subscription status"
  on public.company_subscriptions for select to anon
  using (true);

grant select, insert, update, delete on public.company_subscriptions to authenticated;
grant select on public.company_subscriptions to anon;
grant select, insert, update, delete on public.company_subscriptions to service_role;

-- Backfill any existing companies with a 1-year Full System Access license
insert into public.company_subscriptions (
  company_id,
  license_type,
  billing_cycle,
  annual_fee,
  currency,
  status,
  start_date,
  end_date
)
select
  c.id,
  'Full System Access',
  'yearly',
  1200000,
  'TZS',
  'Active',
  current_date,
  (current_date + interval '1 year')::date
from public.companies c
on conflict (company_id) do nothing;

-- ── 3. Subscription Payment Ledger ───────────────────────────
create table if not exists public.subscription_payments (
  id              uuid           primary key default gen_random_uuid(),
  company_id      uuid           not null references public.companies(id) on delete cascade,
  subscription_id uuid           references public.company_subscriptions(id) on delete set null,
  invoice_number  text           not null,
  payment_date    date           not null default current_date,
  period_start    date           not null,
  period_end      date           not null,
  amount          numeric(15, 2) not null default 0,
  currency        text           not null default 'TZS',
  payment_method  text           not null default 'Bank Transfer',
  reference       text           not null default '',
  status          text           not null default 'Paid'
                                 check (status in ('Paid', 'Pending', 'Overdue', 'Waived')),
  notes           text           not null default '',
  recorded_by     text,
  created_at      timestamptz    not null default now()
);

create index if not exists subscription_payments_company_idx
  on public.subscription_payments (company_id, payment_date desc);

alter table public.subscription_payments enable row level security;

drop policy if exists "Super admins manage subscription payments" on public.subscription_payments;
create policy "Super admins manage subscription payments"
  on public.subscription_payments for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

grant select, insert, update, delete on public.subscription_payments to authenticated;
grant select, insert, update, delete on public.subscription_payments to service_role;

-- ── 4. Platform Operating Costs & Projection Assumptions ─────
create table if not exists public.platform_operating_costs (
  id             uuid           primary key default gen_random_uuid(),
  category       text           not null default 'Hosting & Cloud',
  description    text           not null,
  monthly_amount numeric(15, 2) not null default 0,
  active         boolean        not null default true,
  created_at     timestamptz    not null default now(),
  updated_at     timestamptz    not null default now()
);

alter table public.platform_operating_costs enable row level security;

drop policy if exists "Super admins manage platform operating costs" on public.platform_operating_costs;
create policy "Super admins manage platform operating costs"
  on public.platform_operating_costs for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

grant select, insert, update, delete on public.platform_operating_costs to authenticated;
grant select, insert, update, delete on public.platform_operating_costs to service_role;

create table if not exists public.platform_projection_settings (
  id                            int            primary key default 1 check (id = 1),
  default_annual_fee            numeric(15, 2) not null default 1200000,
  currency                      text           not null default 'TZS',
  expected_new_companies_yearly int            not null default 6,
  expected_renewal_rate_percent numeric(5, 2)  not null default 92,
  grace_period_days             int            not null default 14,
  updated_at                    timestamptz    not null default now()
);

alter table public.platform_projection_settings enable row level security;

drop policy if exists "Super admins manage projection settings" on public.platform_projection_settings;
create policy "Super admins manage projection settings"
  on public.platform_projection_settings for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

grant select, insert, update on public.platform_projection_settings to authenticated;
grant select, insert, update, delete on public.platform_projection_settings to service_role;

insert into public.platform_projection_settings (id)
values (1)
on conflict (id) do nothing;

-- ── 5. Super Admin visibility on tenant tables ───────────────
drop policy if exists "Super admins can view all companies" on public.companies;
create policy "Super admins can view all companies"
  on public.companies for select to authenticated
  using (public.is_super_admin());

drop policy if exists "Super admins can manage all companies" on public.companies;
create policy "Super admins can manage all companies"
  on public.companies for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

grant insert, update, delete on public.companies to authenticated;

drop policy if exists "Super admins can view all profiles" on public.profiles;
create policy "Super admins can view all profiles"
  on public.profiles for select to authenticated
  using (public.is_super_admin());

drop policy if exists "Super admins can view all employees" on public.employees;
create policy "Super admins can view all employees"
  on public.employees for select to authenticated
  using (public.is_super_admin());

-- ── 6. Seed Primary System Owner (Malcolm Musa Mwakitwange) ─
-- Links existing Auth user 91629d8f-8cb5-4660-bae9-efeb7a6215e1 (mac.mwaki@mecs.co.tz)
-- while keeping his administrator profile in company d698a8dd-ffa8-4d10-8562-6bb58234a378 intact.
insert into public.super_admins (user_id, full_name, email, active)
select
  u.id,
  'Malcolm Musa Mwakitwange',
  lower(u.email),
  true
from auth.users u
where u.id = '91629d8f-8cb5-4660-bae9-efeb7a6215e1'::uuid
   or lower(u.email) = 'mac.mwaki@mecs.co.tz'
on conflict (user_id) do update
  set full_name = excluded.full_name,
      email     = excluded.email,
      active    = true;
