-- Migration 022: User Browser Notification Preferences & Customer Support Tickets
-- Supports per-user desktop/browser notification settings and client support issue reporting.

create table if not exists public.user_notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  browser_notifications_enabled boolean not null default false,
  in_app_toast_enabled boolean not null default true,
  sound_enabled boolean not null default false,
  only_when_tab_hidden boolean not null default false,
  notify_payroll boolean not null default true,
  notify_leave boolean not null default true,
  notify_advances boolean not null default true,
  notify_increments boolean not null default true,
  notify_employees boolean not null default true,
  notify_attendance boolean not null default true,
  notify_reports boolean not null default true,
  notify_support boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.user_notification_preferences enable row level security;

drop policy if exists "notif_prefs_select_own" on public.user_notification_preferences;
create policy "notif_prefs_select_own"
  on public.user_notification_preferences
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "notif_prefs_insert_own" on public.user_notification_preferences;
create policy "notif_prefs_insert_own"
  on public.user_notification_preferences
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and company_id = public.current_user_company_id()
  );

drop policy if exists "notif_prefs_update_own" on public.user_notification_preferences;
create policy "notif_prefs_update_own"
  on public.user_notification_preferences
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and company_id = public.current_user_company_id()
  );

-- Support / Issue Reporting Tickets
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid null references auth.users(id) on delete set null,
  submitted_by_name text not null default '',
  ticket_code text not null,
  category text not null check (
    category in (
      'bug',
      'payroll_query',
      'billing',
      'account_access',
      'feature_request',
      'other'
    )
  ),
  priority text not null default 'normal' check (
    priority in ('low', 'normal', 'high', 'urgent')
  ),
  subject text not null,
  description text not null,
  contact_email text not null,
  contact_phone text not null default '',
  page_context text not null default '',
  status text not null default 'open' check (
    status in ('open', 'in_progress', 'resolved', 'closed')
  ),
  email_sent_at timestamptz null,
  email_error text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_tickets_company_created
  on public.support_tickets (company_id, created_at desc);

alter table public.support_tickets enable row level security;

drop policy if exists "support_tickets_select_company" on public.support_tickets;
create policy "support_tickets_select_company"
  on public.support_tickets
  for select
  to authenticated
  using (company_id = public.current_user_company_id());

drop policy if exists "support_tickets_insert_company" on public.support_tickets;
create policy "support_tickets_insert_company"
  on public.support_tickets
  for insert
  to authenticated
  with check (company_id = public.current_user_company_id());

drop policy if exists "support_tickets_update_own_or_admin" on public.support_tickets;
create policy "support_tickets_update_own_or_admin"
  on public.support_tickets
  for update
  to authenticated
  using (
    company_id = public.current_user_company_id()
    and (user_id = auth.uid() or public.is_admin())
  )
  with check (
    company_id = public.current_user_company_id()
    and (user_id = auth.uid() or public.is_admin())
  );

grant select, insert, update, delete on public.user_notification_preferences to authenticated;
grant all on public.user_notification_preferences to service_role;

grant select, insert, update, delete on public.support_tickets to authenticated;
grant all on public.support_tickets to service_role;
