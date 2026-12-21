-- Migration 021: System Notifications & Customizable Company Report Templates
-- Enables real-time audit/action notifications and company-branded executive reports with standard signatory blocks.

create table if not exists public.system_notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  category text not null check (
    category in (
      'payroll',
      'leave',
      'advance',
      'increment',
      'employee',
      'attendance',
      'settings',
      'report',
      'system'
    )
  ),
  severity text not null default 'info' check (
    severity in ('info', 'success', 'warning', 'action')
  ),
  title text not null,
  message text not null,
  action_path text null,
  actor_id uuid null,
  actor_name text null,
  target_roles text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_system_notifications_company_created
  on public.system_notifications (company_id, created_at desc);

alter table public.system_notifications enable row level security;

drop policy if exists "system_notifications_select_company" on public.system_notifications;
create policy "system_notifications_select_company"
  on public.system_notifications
  for select
  to authenticated
  using (company_id = public.current_user_company_id());

drop policy if exists "system_notifications_insert_company" on public.system_notifications;
create policy "system_notifications_insert_company"
  on public.system_notifications
  for insert
  to authenticated
  with check (company_id = public.current_user_company_id());

create table if not exists public.notification_reads (
  notification_id uuid not null references public.system_notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);

alter table public.notification_reads enable row level security;

drop policy if exists "notification_reads_select_own" on public.notification_reads;
create policy "notification_reads_select_own"
  on public.notification_reads
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "notification_reads_insert_own" on public.notification_reads;
create policy "notification_reads_insert_own"
  on public.notification_reads
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "notification_reads_update_own" on public.notification_reads;
create policy "notification_reads_update_own"
  on public.notification_reads
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "notification_reads_delete_own" on public.notification_reads;
create policy "notification_reads_delete_own"
  on public.notification_reads
  for delete
  to authenticated
  using (user_id = auth.uid());

-- Company Report Branding & Authorized Signatory Settings
create table if not exists public.company_report_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  display_name text not null default '',
  logo_data_url text null,
  accent_color text not null default '#2f6fed',
  reference_prefix text not null default 'RPT',
  header_subtitle text not null default 'Official Statutory & Management Report',
  show_tin boolean not null default true,
  show_wcf boolean not null default true,
  show_reg_number boolean not null default true,
  show_address boolean not null default true,
  show_confidential_watermark boolean not null default false,
  footer_note text not null default 'Generated from the Payroll Management System. Authorized signatures and official verification are required where applicable.',
  signatories jsonb not null default '[
    {
      "id": "prepared",
      "roleTitle": "Prepared By",
      "personName": "Payroll Officer",
      "designation": "Payroll & Compensation",
      "enabled": true,
      "showStampBox": false
    },
    {
      "id": "reviewed",
      "roleTitle": "Reviewed By",
      "personName": "HR / Finance Manager",
      "designation": "Human Resources & Audit",
      "enabled": true,
      "showStampBox": false
    },
    {
      "id": "approved",
      "roleTitle": "Approved By",
      "personName": "Managing Director / CFO",
      "designation": "Authorized Signatory",
      "enabled": true,
      "showStampBox": true
    }
  ]'::jsonb,
  updated_by uuid null,
  updated_at timestamptz not null default now()
);

alter table public.company_report_settings enable row level security;

drop policy if exists "company_report_settings_select" on public.company_report_settings;
create policy "company_report_settings_select"
  on public.company_report_settings
  for select
  to authenticated
  using (company_id = public.current_user_company_id());

drop policy if exists "company_report_settings_insert" on public.company_report_settings;
create policy "company_report_settings_insert"
  on public.company_report_settings
  for insert
  to authenticated
  with check (
    company_id = public.current_user_company_id()
    and (
      public.is_admin()
      or public.can_manage_payroll()
      or public.can_manage_employees()
    )
  );

drop policy if exists "company_report_settings_update" on public.company_report_settings;
create policy "company_report_settings_update"
  on public.company_report_settings
  for update
  to authenticated
  using (company_id = public.current_user_company_id())
  with check (
    company_id = public.current_user_company_id()
    and (
      public.is_admin()
      or public.can_manage_payroll()
      or public.can_manage_employees()
    )
  );

-- Report branding & signatory settings
grant select, insert, update on public.company_report_settings to authenticated;
grant all on public.company_report_settings to service_role;

-- Notifications
grant select, insert on public.system_notifications to authenticated;
grant all on public.system_notifications to service_role;

grant select, insert, update, delete on public.notification_reads to authenticated;
grant all on public.notification_reads to service_role;

-- Per-user read receipts
grant select, insert, delete on public.notification_reads to authenticated;
grant all on public.notification_reads to service_role;