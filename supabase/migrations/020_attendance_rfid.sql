-- ============================================================
-- 020_attendance_rfid.sql
-- Persist RFID card-to-employee assignments and attendance logs
-- from Wokwi ESP32/MFRC522 scans or manual attendance entries.
-- ============================================================

-- ── 1. Helper: who can manage attendance records ─────────────
-- Active Administrators, HR Officers, and Payroll Officers
create or replace function public.can_manage_attendance()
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
      and status = 'Active'
      and role in ('administrator', 'hr_officer', 'payroll_officer')
  );
$$;

revoke all on function public.can_manage_attendance() from public;
grant execute on function public.can_manage_attendance() to authenticated;

-- ── 2. employee_rfid_cards ───────────────────────────────────
create table if not exists public.employee_rfid_cards (
  id              uuid        primary key default gen_random_uuid(),
  company_id      uuid        not null references public.companies(id) on delete cascade,
  employee_id     uuid        not null references public.employees(id) on delete cascade,
  employee_number text        not null,
  card_uid        text        not null,
  device_label    text        not null default 'wokwi-reader-1',
  active          boolean     not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (company_id, card_uid)
);

create index if not exists employee_rfid_cards_company_emp_idx
  on public.employee_rfid_cards (company_id, employee_id);

alter table public.employee_rfid_cards enable row level security;

create policy "Users can view own company RFID cards"
  on public.employee_rfid_cards for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Attendance managers can insert RFID cards"
  on public.employee_rfid_cards for insert to authenticated
  with check (public.can_manage_attendance() and company_id = public.current_user_company_id());

create policy "Attendance managers can update RFID cards"
  on public.employee_rfid_cards for update to authenticated
  using  (public.can_manage_attendance() and company_id = public.current_user_company_id())
  with check (public.can_manage_attendance() and company_id = public.current_user_company_id());

create policy "Attendance managers can delete RFID cards"
  on public.employee_rfid_cards for delete to authenticated
  using (public.can_manage_attendance() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.employee_rfid_cards to authenticated;
grant select, insert, update, delete on public.employee_rfid_cards to service_role;

-- ── 3. attendance_logs ───────────────────────────────────────
create table if not exists public.attendance_logs (
  id              uuid           primary key default gen_random_uuid(),
  company_id      uuid           not null references public.companies(id) on delete cascade,
  employee_id     uuid           not null references public.employees(id) on delete cascade,
  employee_number text           not null,
  attendance_date date           not null,
  check_in        text           not null default '-',
  check_out       text           not null default '-',
  hours_worked    numeric(6, 2)  not null default 0 check (hours_worked >= 0),
  overtime        numeric(6, 2)  not null default 0 check (overtime >= 0),
  status          text           not null default 'Absent'
    check (status in ('Present', 'Absent', 'Late', 'Leave', 'Half Day')),
  source          text           not null default 'manual'
    check (source in ('rfid', 'manual')),
  device_id       text           not null default '',
  card_uid        text           not null default '',
  note            text           not null default '',
  created_at      timestamptz    not null default now(),
  updated_at      timestamptz    not null default now(),
  unique (company_id, employee_id, attendance_date)
);

create index if not exists attendance_logs_company_date_idx
  on public.attendance_logs (company_id, attendance_date desc);

create index if not exists attendance_logs_company_emp_date_idx
  on public.attendance_logs (company_id, employee_id, attendance_date desc);

alter table public.attendance_logs enable row level security;

create policy "Users can view own company attendance logs"
  on public.attendance_logs for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Attendance managers can insert attendance logs"
  on public.attendance_logs for insert to authenticated
  with check (public.can_manage_attendance() and company_id = public.current_user_company_id());

create policy "Attendance managers can update attendance logs"
  on public.attendance_logs for update to authenticated
  using  (public.can_manage_attendance() and company_id = public.current_user_company_id())
  with check (public.can_manage_attendance() and company_id = public.current_user_company_id());

create policy "Admins and HR can delete attendance logs"
  on public.attendance_logs for delete to authenticated
  using (public.can_manage_employees() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.attendance_logs to authenticated;
grant select, insert, update, delete on public.attendance_logs to service_role;
