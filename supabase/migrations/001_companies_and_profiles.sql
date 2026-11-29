-- ============================================================
-- Step 1: Companies & User Profiles (Authentication foundation)
-- ============================================================

-- 1. Companies table
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);

-- Seed the 3 initial companies (matching src/data/companies.ts)
insert into public.companies (code, name) values
  ('ACME', 'Sound and Vision Limited'),
  ('GIL',  'Benson Group Ltd'),
  ('SUM',  'Summit Enterprises')
on conflict (code) do nothing;

-- 2. User profiles table (1-to-1 with Supabase's built-in auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete restrict,
  full_name text not null,
  email text not null unique,
  role text not null default 'payroll_officer'
    check (role in ('administrator', 'payroll_officer', 'hr_officer', 'accountant', 'auditor')),
  status text not null default 'Active'
    check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now()
);

-- 3. Enable Row Level Security (RLS)
alter table public.companies enable row level security;
alter table public.profiles enable row level security;

-- Companies can be listed on the /company screen before login
create policy "Public can view companies list"
  on public.companies
  for select
  to anon, authenticated
  using (true);

-- Logged-in users can read their own profile
create policy "Users can view their own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);
