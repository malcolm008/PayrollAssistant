-- ============================================================
-- 008_advances.sql
-- Employee advances and advance repayments tables with
-- optional payroll_period_id and advance_type_id links + RLS.
-- ============================================================

-- ── 1. advances ──────────────────────────────────────────────
create table if not exists public.advances (
  id                    uuid           primary key default gen_random_uuid(),
  company_id            uuid           not null references public.companies(id) on delete cascade,
  payroll_period_id     uuid           references public.payroll_periods(id) on delete set null,
  advance_type_id       uuid           references public.advance_types(id) on delete set null,
  advance_code          text           not null,
  employee_number       text           not null default '',
  employee_name         text           not null,
  department            text           not null default '',
  position              text           not null default '',
  basic_salary          numeric(15, 2) not null default 0,
  type                  text           not null,
  amount                numeric(15, 2) not null check (amount > 0),
  recovered             numeric(15, 2) not null default 0 check (recovered >= 0),
  repayment_method      text           not null default 'Payroll Deduction'
    check (repayment_method in ('Payroll Deduction', 'Manual', 'Both')),
  installments          integer        not null default 1 check (installments >= 1),
  installment_amount    numeric(15, 2) not null default 0,
  first_deduction_month text           not null,
  request_date          date           not null default current_date,
  reason                text           not null default '',
  notes                 text           not null default '',
  status                text           not null default 'Draft'
    check (status in (
      'Draft',
      'Pending Approval',
      'Approved',
      'Paid',
      'Partially Recovered',
      'Fully Recovered',
      'Rejected',
      'Cancelled'
    )),
  submitted_at          timestamptz,
  approved_at           timestamptz,
  approved_by           text,
  rejected_at           timestamptz,
  rejection_reason      text,
  paid_at               timestamptz,
  created_at            timestamptz    not null default now(),
  updated_at            timestamptz    not null default now(),
  unique (company_id, advance_code)
);

create index if not exists advances_company_period_idx
  on public.advances (company_id, payroll_period_id);

create index if not exists advances_company_status_idx
  on public.advances (company_id, status);

alter table public.advances enable row level security;

create policy "Users can view own company advances"
  on public.advances for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert advances"
  on public.advances for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers can update advances"
  on public.advances for update to authenticated
  using  (public.can_manage_payroll() and company_id = public.current_user_company_id())
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Admins can delete advances"
  on public.advances for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.advances to authenticated;
grant select, insert, update, delete on public.advances to service_role;

-- ── 2. advance_repayments ────────────────────────────────────
create table if not exists public.advance_repayments (
  id                uuid           primary key default gen_random_uuid(),
  company_id        uuid           not null references public.companies(id) on delete cascade,
  advance_id        uuid           not null references public.advances(id) on delete cascade,
  payroll_period_id uuid           references public.payroll_periods(id) on delete set null,
  repayment_date    date           not null default current_date,
  amount            numeric(15, 2) not null check (amount > 0),
  method            text           not null default 'Payroll Deduction'
    check (method in ('Payroll Deduction', 'Manual', 'Both')),
  reference         text           not null default '',
  notes             text           not null default '',
  created_at        timestamptz    not null default now()
);

create index if not exists advance_repayments_advance_idx
  on public.advance_repayments (advance_id, repayment_date desc);

alter table public.advance_repayments enable row level security;

create policy "Users can view own company advance repayments"
  on public.advance_repayments for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Payroll managers can insert advance repayments"
  on public.advance_repayments for insert to authenticated
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Payroll managers can update advance repayments"
  on public.advance_repayments for update to authenticated
  using  (public.can_manage_payroll() and company_id = public.current_user_company_id())
  with check (public.can_manage_payroll() and company_id = public.current_user_company_id());

create policy "Admins can delete advance repayments"
  on public.advance_repayments for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.advance_repayments to authenticated;
grant select, insert, update, delete on public.advance_repayments to service_role;
