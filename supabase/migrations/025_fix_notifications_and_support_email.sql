-- ============================================================
-- 025_fix_notifications_and_support_email.sql
-- Fixes 403 Forbidden errors on user_notification_preferences,
-- notification_reads, and support_tickets caused by missing
-- table GRANT privileges, and adds email delivery tracking
-- columns on support_tickets for the send-support-email Edge Function.
-- ============================================================

-- 1. Grant table privileges for notification & support tables
grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on public.notification_reads to authenticated;
grant all on public.notification_reads to service_role;

drop policy if exists "notification_reads_update_own" on public.notification_reads;
create policy "notification_reads_update_own"
  on public.notification_reads
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.user_notification_preferences to authenticated;
grant all on public.user_notification_preferences to service_role;

grant select, insert, update, delete on public.support_tickets to authenticated;
grant all on public.support_tickets to service_role;

-- 2. Add email delivery audit columns on support_tickets
alter table public.support_tickets
  add column if not exists email_sent_at timestamptz null;

alter table public.support_tickets
  add column if not exists email_error text null;

-- 3. Ensure user_notification_preferences RLS allows authenticated user to
--    manage their own row cleanly without failing on transient company lookup
drop policy if exists "notif_prefs_insert_own" on public.user_notification_preferences;
create policy "notif_prefs_insert_own"
  on public.user_notification_preferences
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and (
      public.current_user_company_id() is null
      or company_id = public.current_user_company_id()
    )
  );

drop policy if exists "notif_prefs_update_own" on public.user_notification_preferences;
create policy "notif_prefs_update_own"
  on public.user_notification_preferences
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (
      public.current_user_company_id() is null
      or company_id = public.current_user_company_id()
    )
  );
