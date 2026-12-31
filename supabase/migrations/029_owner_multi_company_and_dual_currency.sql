-- ============================================================
-- 029_owner_multi_company_and_dual_currency.sql
-- 1. public.company_admin_memberships: lets the primary owner/admin
--    (e.g. Malcolm Musa Mwakitwange) administer multiple child companies
--    without weakening tenant isolation for regular users.
-- 2. public.switch_active_company(p_company_id): safe SECURITY DEFINER
--    switch of profiles.company_id when caller holds an Active membership
--    (or is an active super_admin).
-- 3. Add usd_exchange_rate to platform_projection_settings for TZS & USD.
-- ============================================================

-- ── 1. Multi-Company Admin Memberships ───────────────────────
create table if not exists public.company_admin_memberships (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users(id) on delete cascade,
  company_id uuid        not null references public.companies(id) on delete cascade,
  full_name  text        not null,
  email      text        not null,
  role       text        not null default 'administrator'
                         check (role = 'administrator'),
  status     text        not null default 'Active'
                         check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  unique (user_id, company_id)
);

create index if not exists company_admin_memberships_company_idx
  on public.company_admin_memberships (company_id, status);

alter table public.company_admin_memberships enable row level security;

drop policy if exists "Users can view own admin memberships" on public.company_admin_memberships;
create policy "Users can view own admin memberships"
  on public.company_admin_memberships for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

drop policy if exists "Super admins manage admin memberships" on public.company_admin_memberships;
create policy "Super admins manage admin memberships"
  on public.company_admin_memberships for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

grant select, insert, update, delete on public.company_admin_memberships to authenticated;
grant select, insert, update, delete on public.company_admin_memberships to service_role;

-- Backfill existing company administrators into company_admin_memberships
insert into public.company_admin_memberships (
  user_id,
  company_id,
  full_name,
  email,
  role,
  status
)
select
  p.id,
  p.company_id,
  p.full_name,
  p.email,
  'administrator',
  p.status
from public.profiles p
where p.role = 'administrator'
on conflict (user_id, company_id) do update
  set full_name = excluded.full_name,
      email     = excluded.email;

-- ── 2. Safe Company Switch RPC & Profile Guard Update ────────
create or replace function public.guard_profile_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  other_active_admins int;
begin
  -- Allow controlled company switch only via switch_active_company RPC
  if new.company_id is distinct from old.company_id then
    if coalesce(current_setting('payroll.owner_company_switch', true), '') <> 'true' then
      raise exception 'Changing a user company is not permitted.';
    end if;
    return new;
  end if;

  if auth.uid() = old.id then
    if new.status is distinct from old.status or new.role is distinct from old.role then
      raise exception 'You cannot change your own role or status.';
    end if;
  end if;

  if old.role = 'administrator' and old.status = 'Active'
     and (new.role <> 'administrator' or new.status <> 'Active') then
    select count(*)
      into other_active_admins
    from public.profiles
    where company_id = old.company_id
      and role = 'administrator'
      and status = 'Active'
      and id <> old.id;

    if other_active_admins = 0 then
      raise exception 'Cannot deactivate or demote the last active administrator.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.switch_active_company(p_company_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_allowed boolean := false;
  v_name text;
  v_email text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select exists (
    select 1
    from public.company_admin_memberships m
    where m.user_id = v_uid
      and m.company_id = p_company_id
      and m.status = 'Active'
  ) or exists (
    select 1
    from public.profiles p
    where p.id = v_uid
      and p.company_id = p_company_id
      and p.status = 'Active'
  ) or public.is_super_admin()
  into v_allowed;

  if not v_allowed then
    raise exception 'This account does not have access to the selected company.';
  end if;

  perform set_config('payroll.owner_company_switch', 'true', true);

  if exists (select 1 from public.profiles where id = v_uid) then
    update public.profiles
    set company_id = p_company_id,
        role       = case when public.is_super_admin() or exists (
                       select 1 from public.company_admin_memberships m
                       where m.user_id = v_uid and m.company_id = p_company_id and m.status = 'Active'
                     ) then 'administrator' else role end
    where id = v_uid;
  else
    select sa.full_name, sa.email
      into v_name, v_email
    from public.super_admins sa
    where sa.user_id = v_uid
    limit 1;

    insert into public.profiles (id, company_id, full_name, email, role, status)
    values (
      v_uid,
      p_company_id,
      coalesce(v_name, 'Malcolm Musa Mwakitwange'),
      coalesce(v_email, 'mac.mwaki@mecs.co.tz'),
      'administrator',
      'Active'
    );
  end if;

  return p_company_id;
end;
$$;

revoke all on function public.switch_active_company(uuid) from public;
grant execute on function public.switch_active_company(uuid) to authenticated;

-- ── 3. Dual Currency (TZS & USD) Projection Settings ─────────
alter table public.platform_projection_settings
  add column if not exists usd_exchange_rate numeric(12, 2) not null default 2700;
