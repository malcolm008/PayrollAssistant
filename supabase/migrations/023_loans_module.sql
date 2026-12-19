-- ============================================================
-- 023_loans_module.sql
-- Flexible Employee Loans Module:
--   * Supports In-House / Company Loans
--   * Supports Government Loans (Tanzania: HESLB, etc.)
--   * Supports Third-Party Loans (Banks, SACCOs, Microfinance)
--   * Supports Fixed Monthly Installment or % of Basic/Gross
--   * Approval workflow via public.can_approve_task('loan')
--   * Integrated with Payroll deduction & repayment ledger
-- ============================================================

-- 1. Extend loan_types with category & calculation defaults
alter table public.loan_types
  add column if not exists loan_category text not null default 'in_house'
    check (loan_category in ('in_house', 'government', 'third_party'));

alter table public.loan_types
  add column if not exists default_lender_name text not null default '';

alter table public.loan_types
  add column if not exists default_deduction_mode text not null default 'fixed_amount'
    check (default_deduction_mode in ('fixed_amount', 'percent_basic', 'percent_gross'));

alter table public.loan_types
  add column if not exists default_deduction_percent numeric(6, 3) not null default 0
    check (default_deduction_percent >= 0 and default_deduction_percent <= 100);

-- 2. Employee Loans Ledger
create table if not exists public.loans (
  id                    uuid           primary key default gen_random_uuid(),
  company_id            uuid           not null references public.companies(id) on delete cascade,
  employee_id           uuid           references public.employees(id) on delete set null,
  payroll_period_id     uuid           references public.payroll_periods(id) on delete set null,
  loan_type_id          uuid           references public.loan_types(id) on delete set null,
  loan_code             text           not null,
  employee_number       text           not null default '',
  employee_name         text           not null,
  department            text           not null default '',
  job_title             text           not null default '',
  basic_salary          numeric(15, 2) not null default 0,
  loan_category         text           not null default 'in_house'
    check (loan_category in ('in_house', 'government', 'third_party')),
  loan_type_name        text           not null,
  lender_name           text           not null default '',
  external_reference    text           not null default '',
  remittance_account    text           not null default '',
  principal_amount      numeric(15, 2) not null check (principal_amount > 0),
  interest_rate         numeric(6, 3)  not null default 0 check (interest_rate >= 0),
  total_repayable       numeric(15, 2) not null check (total_repayable > 0),
  recovered_amount      numeric(15, 2) not null default 0 check (recovered_amount >= 0),
  repayment_method      text           not null default 'Payroll Deduction'
    check (repayment_method in ('Payroll Deduction', 'Manual', 'Both')),
  deduction_mode        text           not null default 'fixed_amount'
    check (deduction_mode in ('fixed_amount', 'percent_basic', 'percent_gross')),
  deduction_percent     numeric(6, 3)  not null default 0 check (deduction_percent >= 0 and deduction_percent <= 100),
  installments          integer        not null default 12 check (installments >= 1),
  monthly_deduction     numeric(15, 2) not null default 0 check (monthly_deduction >= 0),
  first_deduction_month text           not null,
  application_date      date           not null default current_date,
  purpose               text           not null default '',
  notes                 text           not null default '',
  status                text           not null default 'Draft'
    check (status in (
      'Draft',
      'Pending Approval',
      'Approved',
      'Active',
      'Partially Repaid',
      'Fully Repaid',
      'Paused',
      'Rejected',
      'Cancelled'
    )),
  submitted_by          uuid           references public.profiles(id) on delete set null,
  submitted_at          timestamptz,
  approved_by           text,
  approved_at           timestamptz,
  rejected_at           timestamptz,
  rejection_reason      text,
  disbursed_at          timestamptz,
  created_at            timestamptz    not null default now(),
  updated_at            timestamptz    not null default now(),
  unique (company_id, loan_code)
);

create index if not exists idx_loans_company_status
  on public.loans (company_id, status);

create index if not exists idx_loans_company_category
  on public.loans (company_id, loan_category);

alter table public.loans enable row level security;

drop policy if exists "loans_select_company" on public.loans;
create policy "loans_select_company"
  on public.loans
  for select
  to authenticated
  using (company_id = public.current_user_company_id());

drop policy if exists "loans_insert_company" on public.loans;
create policy "loans_insert_company"
  on public.loans
  for insert
  to authenticated
  with check (
    company_id = public.current_user_company_id()
    and (
      public.is_admin()
      or public.can_manage_payroll()
      or public.can_approve_task('loan')
    )
  );

drop policy if exists "loans_update_company" on public.loans;
create policy "loans_update_company"
  on public.loans
  for update
  to authenticated
  using (company_id = public.current_user_company_id())
  with check (
    company_id = public.current_user_company_id()
    and (
      public.is_admin()
      or public.can_manage_payroll()
      or public.can_approve_task('loan')
    )
  );

drop policy if exists "loans_delete_admin" on public.loans;
create policy "loans_delete_admin"
  on public.loans
  for delete
  to authenticated
  using (
    company_id = public.current_user_company_id()
    and public.is_admin()
  );

grant select, insert, update, delete on public.loans to authenticated;
grant select, insert, update, delete on public.loans to service_role;

-- 3. Loan Repayment Ledger (Manual & Auto-Payroll Recoveries)
create table if not exists public.loan_repayments (
  id                uuid           primary key default gen_random_uuid(),
  company_id        uuid           not null references public.companies(id) on delete cascade,
  loan_id           uuid           not null references public.loans(id) on delete cascade,
  payroll_period_id uuid           references public.payroll_periods(id) on delete set null,
  repayment_date    date           not null default current_date,
  amount            numeric(15, 2) not null check (amount > 0),
  method            text           not null default 'Payroll Deduction'
    check (method in ('Payroll Deduction', 'Manual', 'Both')),
  reference         text           not null default '',
  notes             text           not null default '',
  created_at        timestamptz    not null default now()
);

create index if not exists idx_loan_repayments_loan_date
  on public.loan_repayments (loan_id, repayment_date desc);

alter table public.loan_repayments enable row level security;

drop policy if exists "loan_repayments_select_company" on public.loan_repayments;
create policy "loan_repayments_select_company"
  on public.loan_repayments
  for select
  to authenticated
  using (company_id = public.current_user_company_id());

drop policy if exists "loan_repayments_insert_company" on public.loan_repayments;
create policy "loan_repayments_insert_company"
  on public.loan_repayments
  for insert
  to authenticated
  with check (
    company_id = public.current_user_company_id()
    and (public.is_admin() or public.can_manage_payroll())
  );

drop policy if exists "loan_repayments_update_company" on public.loan_repayments;
create policy "loan_repayments_update_company"
  on public.loan_repayments
  for update
  to authenticated
  using (company_id = public.current_user_company_id())
  with check (
    company_id = public.current_user_company_id()
    and (public.is_admin() or public.can_manage_payroll())
  );

drop policy if exists "loan_repayments_delete_admin" on public.loan_repayments;
create policy "loan_repayments_delete_admin"
  on public.loan_repayments
  for delete
  to authenticated
  using (
    company_id = public.current_user_company_id()
    and public.is_admin()
  );

grant select, insert, update, delete on public.loan_repayments to authenticated;
grant select, insert, update, delete on public.loan_repayments to service_role;
