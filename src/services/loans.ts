import { supabase } from "../lib/supabase";
import { logSystemNotification } from "./notificationLogger";
import type {
  LoanCategory,
  LoanDeductionMode,
  LoanRecord,
  LoanRepaymentMethod,
  LoanRepaymentRecord,
  LoanStatus,
} from "../types/loan";

export interface CreateLoanPayload {
  employeeId?: string;
  payrollPeriodId?: string;
  loanTypeId?: string;
  employeeNumber: string;
  employeeName: string;
  department: string;
  jobTitle: string;
  basicSalary: number;
  loanCategory: LoanCategory;
  loanTypeName: string;
  lenderName: string;
  externalReference?: string;
  remittanceAccount?: string;
  principalAmount: number;
  interestRate: number;
  totalRepayable: number;
  repaymentMethod: LoanRepaymentMethod;
  deductionMode: LoanDeductionMode;
  deductionPercent: number;
  installments: number;
  monthlyDeduction: number;
  firstDeductionMonth: string;
  applicationDate: string;
  purpose: string;
  notes?: string;
}

interface LoanRow {
  id: string;
  company_id: string;
  employee_id: string | null;
  payroll_period_id: string | null;
  loan_type_id: string | null;
  loan_code: string;
  employee_number: string;
  employee_name: string;
  department: string;
  job_title: string;
  basic_salary: number | string;
  loan_category: LoanCategory;
  loan_type_name: string;
  lender_name: string;
  external_reference: string;
  remittance_account: string;
  principal_amount: number | string;
  interest_rate: number | string;
  total_repayable: number | string;
  recovered_amount: number | string;
  repayment_method: LoanRepaymentMethod;
  deduction_mode: LoanDeductionMode;
  deduction_percent: number | string;
  installments: number;
  monthly_deduction: number | string;
  first_deduction_month: string;
  application_date: string;
  purpose: string;
  notes: string;
  status: LoanStatus;
  submitted_by: string | null;
  submitted_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  disbursed_at: string | null;
}

interface LoanRepaymentRow {
  id: string;
  loan_id: string;
  payroll_period_id: string | null;
  repayment_date: string;
  amount: number | string;
  method: LoanRepaymentMethod;
  reference: string;
  notes: string;
}

const LOAN_COLUMNS = [
  "id",
  "company_id",
  "employee_id",
  "payroll_period_id",
  "loan_type_id",
  "loan_code",
  "employee_number",
  "employee_name",
  "department",
  "job_title",
  "basic_salary",
  "loan_category",
  "loan_type_name",
  "lender_name",
  "external_reference",
  "remittance_account",
  "principal_amount",
  "interest_rate",
  "total_repayable",
  "recovered_amount",
  "repayment_method",
  "deduction_mode",
  "deduction_percent",
  "installments",
  "monthly_deduction",
  "first_deduction_month",
  "application_date",
  "purpose",
  "notes",
  "status",
  "submitted_by",
  "submitted_at",
  "approved_by",
  "approved_at",
  "rejected_at",
  "rejection_reason",
  "disbursed_at",
].join(", ");

const REPAYMENT_COLUMNS = [
  "id",
  "loan_id",
  "payroll_period_id",
  "repayment_date",
  "amount",
  "method",
  "reference",
  "notes",
].join(", ");

function mapRepayment(row: LoanRepaymentRow): LoanRepaymentRecord {
  return {
    id: row.id,
    payrollPeriodId: row.payroll_period_id ?? undefined,
    date: row.repayment_date,
    amount: Number(row.amount || 0),
    method: row.method,
    reference: row.reference ?? "",
    notes: row.notes ?? undefined,
  };
}

function mapLoan(
  row: LoanRow,
  repayments: LoanRepaymentRecord[] = [],
): LoanRecord {
  return {
    id: row.id,
    companyId: row.company_id,
    employeeId: row.employee_id ?? undefined,
    payrollPeriodId: row.payroll_period_id ?? undefined,
    loanTypeId: row.loan_type_id ?? undefined,
    loanCode: row.loan_code,
    employeeNumber: row.employee_number ?? "",
    employeeName: row.employee_name,
    department: row.department ?? "",
    jobTitle: row.job_title ?? "",
    basicSalary: Number(row.basic_salary || 0),
    loanCategory: row.loan_category ?? "in_house",
    loanTypeName: row.loan_type_name,
    lenderName: row.lender_name ?? "",
    externalReference: row.external_reference ?? "",
    remittanceAccount: row.remittance_account ?? "",
    principalAmount: Number(row.principal_amount || 0),
    interestRate: Number(row.interest_rate || 0),
    totalRepayable: Number(row.total_repayable || 0),
    recoveredAmount: Number(row.recovered_amount || 0),
    repaymentMethod: row.repayment_method,
    deductionMode: row.deduction_mode ?? "fixed_amount",
    deductionPercent: Number(row.deduction_percent || 0),
    installments: Number(row.installments || 1),
    monthlyDeduction: Number(row.monthly_deduction || 0),
    firstDeductionMonth: row.first_deduction_month,
    applicationDate: row.application_date,
    purpose: row.purpose ?? "",
    notes: row.notes ?? "",
    status: row.status,
    submittedBy: row.submitted_by ?? undefined,
    submittedAt: row.submitted_at ?? undefined,
    approvedBy: row.approved_by ?? undefined,
    approvedAt: row.approved_at ?? undefined,
    rejectedAt: row.rejected_at ?? undefined,
    rejectionReason: row.rejection_reason ?? undefined,
    disbursedAt: row.disbursed_at ?? undefined,
    repayments,
  };
}

function generateLoanCode(dateStr: string): string {
  const ym = (dateStr || new Date().toISOString().slice(0, 10))
    .slice(0, 7)
    .replace("-", "");
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `LN-${ym}-${suffix}`;
}

export function calculateLoanInstallmentForPayroll(
  loan: LoanRecord,
  basicSalary: number,
  grossPay: number,
): number {
  const remaining = Math.max(0, Number(loan.totalRepayable) - Number(loan.recoveredAmount));
  if (remaining <= 0) return 0;

  const planned =
    loan.deductionMode === "percent_basic"
      ? basicSalary * (Number(loan.deductionPercent || 0) / 100)
      : loan.deductionMode === "percent_gross"
        ? grossPay * (Number(loan.deductionPercent || 0) / 100)
        : Number(loan.monthlyDeduction || 0);

  const rounded = Math.round((planned + Number.EPSILON) * 100) / 100;
  return Math.max(0, Math.min(rounded, remaining));
}

export async function fetchLoans(companyId: string): Promise<LoanRecord[]> {
  if (!companyId) return [];

  const [loanRes, repRes] = await Promise.all([
    supabase
      .from("loans")
      .select(LOAN_COLUMNS)
      .eq("company_id", companyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("loan_repayments")
      .select(REPAYMENT_COLUMNS)
      .eq("company_id", companyId)
      .order("repayment_date", { ascending: false }),
  ]);

  if (loanRes.error) throw new Error(loanRes.error.message);
  if (repRes.error) throw new Error(repRes.error.message);

  const byLoan = new Map<string, LoanRepaymentRecord[]>();
  for (const r of (repRes.data ?? []) as unknown as LoanRepaymentRow[]) {
    const arr = byLoan.get(r.loan_id) ?? [];
    arr.push(mapRepayment(r));
    byLoan.set(r.loan_id, arr);
  }

  return ((loanRes.data ?? []) as unknown as LoanRow[]).map((row) =>
    mapLoan(row, byLoan.get(row.id) ?? []),
  );
}

export async function createLoanRow(
  companyId: string,
  data: CreateLoanPayload,
  initialStatus: "Draft" | "Pending Approval" | "Approved" | "Active",
  actorId?: string,
  actorName?: string,
): Promise<LoanRecord> {
  const now = new Date().toISOString();

  const { data: inserted, error } = await supabase
    .from("loans")
    .insert({
      company_id: companyId,
      employee_id: data.employeeId ?? null,
      payroll_period_id: data.payrollPeriodId ?? null,
      loan_type_id: data.loanTypeId ?? null,
      loan_code: generateLoanCode(data.applicationDate),
      employee_number: data.employeeNumber.trim(),
      employee_name: data.employeeName.trim(),
      department: data.department.trim(),
      job_title: data.jobTitle.trim(),
      basic_salary: Number(data.basicSalary || 0),
      loan_category: data.loanCategory,
      loan_type_name: data.loanTypeName.trim(),
      lender_name: data.lenderName.trim(),
      external_reference: (data.externalReference ?? "").trim(),
      remittance_account: (data.remittanceAccount ?? "").trim(),
      principal_amount: Number(data.principalAmount),
      interest_rate: Number(data.interestRate || 0),
      total_repayable: Number(data.totalRepayable),
      recovered_amount: 0,
      repayment_method: data.repaymentMethod,
      deduction_mode: data.deductionMode,
      deduction_percent: Number(data.deductionPercent || 0),
      installments: Math.max(1, Math.round(data.installments || 1)),
      monthly_deduction: Number(data.monthlyDeduction || 0),
      first_deduction_month: data.firstDeductionMonth,
      application_date: data.applicationDate,
      purpose: data.purpose.trim(),
      notes: (data.notes ?? "").trim(),
      status: initialStatus,
      submitted_by: actorId ?? null,
      submitted_at: initialStatus === "Pending Approval" ? now : null,
      approved_at:
        initialStatus === "Approved" || initialStatus === "Active" ? now : null,
      approved_by:
        initialStatus === "Approved" || initialStatus === "Active"
          ? actorName ?? "Authorized Approver"
          : null,
      disbursed_at: initialStatus === "Active" ? now : null,
    })
    .select(LOAN_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  const record = mapLoan(inserted as unknown as LoanRow, []);

  void logSystemNotification({
    companyId,
    category: "payroll",
    severity: initialStatus === "Pending Approval" ? "action" : "info",
    title:
      initialStatus === "Pending Approval"
        ? "Loan Application Awaiting Approval"
        : `Loan Recorded (${initialStatus})`,
    message: `${record.employeeName} — ${record.loanTypeName} (${record.loanCode}) • TZS ${record.principalAmount.toLocaleString()}.`,
    actionPath: "/loans",
    actorId,
    actorName,
  });

  return record;
}

export async function updateLoanStatusRow(
  companyId: string,
  loanId: string,
  status: LoanStatus,
  metadata?: {
    approvedBy?: string;
    rejectionReason?: string;
  },
): Promise<LoanRecord> {
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status,
    updated_at: now,
  };

  if (status === "Pending Approval") {
    patch.submitted_at = now;
  } else if (status === "Approved") {
    patch.approved_at = now;
    patch.approved_by = metadata?.approvedBy ?? "Loan Approver";
  } else if (status === "Active") {
    patch.disbursed_at = now;
    if (metadata?.approvedBy) {
      patch.approved_by = metadata.approvedBy;
    }
  } else if (status === "Rejected") {
    patch.rejected_at = now;
    if (metadata?.rejectionReason) {
      patch.rejection_reason = metadata.rejectionReason;
    }
  }

  const { data, error } = await supabase
    .from("loans")
    .update(patch)
    .eq("id", loanId)
    .eq("company_id", companyId)
    .select(LOAN_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  const updated = mapLoan(data as unknown as LoanRow, []);

  void logSystemNotification({
    companyId,
    category: "payroll",
    severity:
      status === "Approved" || status === "Active"
        ? "success"
        : status === "Rejected"
          ? "warning"
          : "info",
    title: `Loan ${status}`,
    message: `${updated.employeeName} (${updated.loanCode} • ${updated.loanTypeName}) is now ${status}.`,
    actionPath: "/loans",
    actorName: metadata?.approvedBy,
  });

  return updated;
}

export async function recordLoanRepaymentRow(
  companyId: string,
  loan: LoanRecord,
  repayment: {
    payrollPeriodId?: string;
    date: string;
    amount: number;
    method: LoanRepaymentMethod;
    reference: string;
    notes?: string;
  },
): Promise<{ repayment: LoanRepaymentRecord; updatedLoan: LoanRecord }> {
  const { data: repData, error: repError } = await supabase
    .from("loan_repayments")
    .insert({
      company_id: companyId,
      loan_id: loan.id,
      payroll_period_id: repayment.payrollPeriodId ?? null,
      repayment_date: repayment.date,
      amount: Number(repayment.amount),
      method: repayment.method,
      reference: repayment.reference.trim(),
      notes: (repayment.notes ?? "").trim(),
    })
    .select(REPAYMENT_COLUMNS)
    .single();

  if (repError) throw new Error(repError.message);

  const newRecovered = Math.min(
    loan.totalRepayable,
    Number(loan.recoveredAmount) + Number(repayment.amount),
  );
  const nextStatus: LoanStatus =
    newRecovered >= loan.totalRepayable - 0.01
      ? "Fully Repaid"
      : "Partially Repaid";

  const { data: loanData, error: loanError } = await supabase
    .from("loans")
    .update({
      recovered_amount: newRecovered,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", loan.id)
    .eq("company_id", companyId)
    .select(LOAN_COLUMNS)
    .single();

  if (loanError) throw new Error(loanError.message);

  const mappedRepayment = mapRepayment(
    repData as unknown as LoanRepaymentRow,
  );
  const updatedLoan = mapLoan(loanData as unknown as LoanRow, [
    mappedRepayment,
    ...loan.repayments,
  ]);

  return { repayment: mappedRepayment, updatedLoan };
}

export async function updateLoanTermsRow(
  companyId: string,
  loan: LoanRecord,
  patch: {
    lenderName: string;
    externalReference: string;
    remittanceAccount: string;
    repaymentMethod: LoanRepaymentMethod;
    deductionMode: LoanDeductionMode;
    deductionPercent: number;
    monthlyDeduction: number;
    firstDeductionMonth: string;
    notes: string;
  },
): Promise<LoanRecord> {
  const { data, error } = await supabase
    .from("loans")
    .update({
      lender_name: patch.lenderName.trim(),
      external_reference: patch.externalReference.trim(),
      remittance_account: patch.remittanceAccount.trim(),
      repayment_method: patch.repaymentMethod,
      deduction_mode: patch.deductionMode,
      deduction_percent: Number(patch.deductionPercent || 0),
      monthly_deduction: Number(patch.monthlyDeduction || 0),
      first_deduction_month: patch.firstDeductionMonth,
      notes: patch.notes.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", loan.id)
    .eq("company_id", companyId)
    .select(LOAN_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  return mapLoan(data as unknown as LoanRow, loan.repayments);
}

export async function deleteLoanRow(
  companyId: string,
  loanId: string,
): Promise<void> {
  const { error } = await supabase
    .from("loans")
    .delete()
    .eq("id", loanId)
    .eq("company_id", companyId);

  if (error) throw new Error(error.message);
}
