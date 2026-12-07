-- ============================================================
-- 013_terminal_benefits.sql
-- Company-scoped terminal benefits configuration table + RLS.
-- ============================================================

create table if not exists public.terminal_benefits (
  id          uuid        primary key default gen_random_uuid(),
  company_id  uuid        not null references public.companies(id) on delete cascade,
  name        text        not null,
  description text        not null default '',
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists terminal_benefits_company_name_uniq
  on public.terminal_benefits (company_id, lower(name));

create index if not exists terminal_benefits_company_idx
  on public.terminal_benefits (company_id, created_at);

alter table public.terminal_benefits enable row level security;

create policy "Users can view own company terminal benefits"
  on public.terminal_benefits for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert terminal benefits"
  on public.terminal_benefits for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update terminal benefits"
  on public.terminal_benefits for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete terminal benefits"
  on public.terminal_benefits for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.terminal_benefits to authenticated;
grant select, insert, update, delete on public.terminal_benefits to service_role;
