-- ============================================================
-- Step 2: Foolproof Admin & Company Security Foundation
-- ============================================================

-- 1. Trusted helper: returns the active user's company_id (or NULL if inactive/missing)
--    SECURITY DEFINER + fixed search_path avoids RLS recursion and search_path attacks.
create or replace function public.current_user_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select company_id
  from public.profiles
  where id = auth.uid()
    and status = 'Active'
  limit 1;
$$;

-- 2. Trusted helper: true ONLY if the current user is an Active administrator
create or replace function public.is_admin()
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
      and role = 'administrator'
      and status = 'Active'
  );
$$;

-- Restrict who can execute these helpers
revoke all on function public.current_user_company_id() from public;
grant execute on function public.current_user_company_id() to authenticated;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- 3. Lock down table privileges on public.profiles
--    Non-admins cannot INSERT, UPDATE, or DELETE profiles directly.
revoke all on public.profiles from anon;
revoke insert, delete on public.profiles from authenticated;
grant select, update on public.profiles to authenticated;

-- 4. Update RLS policies on public.profiles
drop policy if exists "Users can view their own profile" on public.profiles;
drop policy if exists "Admins can view company profiles" on public.profiles;
drop policy if exists "Admins can update company profiles" on public.profiles;

-- Every user can read their own profile
create policy "Users can view their own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- Active administrators can view all profiles belonging to their company ONLY
create policy "Admins can view company profiles"
  on public.profiles
  for select
  to authenticated
  using (
    public.is_admin()
    and company_id = public.current_user_company_id()
  );

-- Active administrators can update profiles in their company ONLY
create policy "Admins can update company profiles"
  on public.profiles
  for update
  to authenticated
  using (
    public.is_admin()
    and company_id = public.current_user_company_id()
  )
  with check (
    public.is_admin()
    and company_id = public.current_user_company_id()
  );

-- 5. Database-level guardrails against privilege tampering & admin lockout
create or replace function public.guard_profile_updates()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  other_active_admins int;
begin
  -- Never allow moving a user across companies via client update
  if new.company_id is distinct from old.company_id then
    raise exception 'Changing a user company is not permitted.';
  end if;

  -- Prevent an admin from deactivating or demoting themselves
  if auth.uid() = old.id then
    if new.status is distinct from old.status or new.role is distinct from old.role then
      raise exception 'You cannot change your own role or status.';
    end if;
  end if;

  -- Prevent removing/deactivating the last active administrator in a company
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

drop trigger if exists trg_guard_profile_updates on public.profiles;
create trigger trg_guard_profile_updates
  before update on public.profiles
  for each row
  execute function public.guard_profile_updates();
