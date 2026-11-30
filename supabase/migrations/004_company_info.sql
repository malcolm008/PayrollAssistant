-- ============================================================
-- 004_company_info.sql
-- Extend companies table + add departments / job_titles /
-- employment_types lookup tables with RLS.
-- ============================================================

-- ── 1. Extra columns on public.companies ────────────────────
alter table public.companies
  add column if not exists registration_number text,
  add column if not exists tin_number          text,
  add column if not exists wcf_number          text,
  add column if not exists phone               text,
  add column if not exists email               text,
  add column if not exists city                text,
  add column if not exists address             text;

-- ── 2. Enable RLS on companies (was not enabled before) ─────
alter table public.companies enable row level security;

-- Drop the broad SELECT policies from migration 001 if they exist,
-- then add tighter per-role policies.
drop policy if exists "Anyone can view companies" on public.companies;
drop policy if exists "Public can view companies list" on public.companies;

-- Anon users still need to SELECT companies for the login/company-select page.
create policy "Anon can list companies"
  on public.companies for select to anon
  using (true);

-- Authenticated users can only see their own company.
create policy "Users can view own company"
  on public.companies for select to authenticated
  using (id = public.current_user_company_id());

-- Only admins can update their own company row.
create policy "Admins can update own company"
  on public.companies for update to authenticated
  using  (public.is_admin() and id = public.current_user_company_id())
  with check (public.is_admin() and id = public.current_user_company_id());

-- Grant UPDATE privilege to authenticated role (SELECT already granted in 001).
grant update on public.companies to authenticated;

-- ── 3. departments ───────────────────────────────────────────
create table if not exists public.departments (
  id         uuid        primary key default gen_random_uuid(),
  company_id uuid        not null references public.companies(id) on delete cascade,
  name       text        not null,
  created_at timestamptz not null default now(),
  unique (company_id, name)
);

alter table public.departments enable row level security;

create policy "Users can view own company departments"
  on public.departments for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert departments"
  on public.departments for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update departments"
  on public.departments for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete departments"
  on public.departments for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.departments to authenticated;
grant select, insert, update, delete on public.departments to service_role;

-- ── 4. job_titles ────────────────────────────────────────────
create table if not exists public.job_titles (
  id         uuid        primary key default gen_random_uuid(),
  company_id uuid        not null references public.companies(id) on delete cascade,
  name       text        not null,
  created_at timestamptz not null default now(),
  unique (company_id, name)
);

alter table public.job_titles enable row level security;

create policy "Users can view own company job titles"
  on public.job_titles for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert job titles"
  on public.job_titles for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update job titles"
  on public.job_titles for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete job titles"
  on public.job_titles for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.job_titles to authenticated;
grant select, insert, update, delete on public.job_titles to service_role;

-- ── 5. employment_types ──────────────────────────────────────
create table if not exists public.employment_types (
  id         uuid        primary key default gen_random_uuid(),
  company_id uuid        not null references public.companies(id) on delete cascade,
  name       text        not null,
  created_at timestamptz not null default now(),
  unique (company_id, name)
);

alter table public.employment_types enable row level security;

create policy "Users can view own company employment types"
  on public.employment_types for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert employment types"
  on public.employment_types for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update employment types"
  on public.employment_types for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete employment types"
  on public.employment_types for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.employment_types to authenticated;
grant select, insert, update, delete on public.employment_types to service_role;
