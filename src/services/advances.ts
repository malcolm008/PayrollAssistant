import { supabase } from "../lib/supabase";
import { logSystemNotification } from "./notificationLogger";
import type {
  AdvanceRecord,
  AdvanceRepayment,
  AdvanceStatus,
  RepaymentMethod,
} from "../types/advance";

export interface CreateAdvancePayload {
  payrollPeriodId?: string;
  advanceTypeId?: string;
  employeeNumber: string;
  employeeName: string;
  department: string;
  position: string;
  basicSalary: number;
  type: string;
  amount: number;
  repaymentMethod: RepaymentMethod;
  installments: number;
  installmentAmount: number;
  firstDeductionMonth: string;
  requestDate: string;
  reason: string;
  notes?: string;
}

interface AdvanceRow {
  id: string;
  advance_code: string;
  payroll_period_id: string | null;
  advance_type_id: string | null;
  employee_number: string;
  employee_name: string;
  department: string;
  position: string;
  basic_salary: number | string;
  type: string;
  amount: number | string;
  recovered: number | string;
  repayment_method: RepaymentMethod;
  installments: number;
  installment_amount: number | string;
  first_deduction_month: string;
  request_date: string;
  reason: string;
  notes: string;
  status: AdvanceStatus;
  submitted_at: string | null;
  approved_at: string | null;
  approved_by: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  paid_at: string | null;
}

interface RepaymentRow {
  id: string;
  advance_id: string;
  payroll_period_id: string | null;
  repayment_date: string;
  amount: number | string;
  method: RepaymentMethod;
  reference: string;
  notes: string;
}

const ADVANCE_COLUMNS = [
  "id",
  "advance_code",
  "payroll_period_id",
  "advance_type_id",
  "employee_number",
  "employee_name",
  "department",
  "position",
  "basic_salary",
  "type",
  "amount",
  "recovered",
  "repayment_method",
  "installments",
  "installment_amount",
  "first_deduction_month",
  "request_date",
  "reason",
  "notes",
  "status",
  "submitted_at",
  "approved_at",
  "approved_by",
  "rejected_at",
  "rejection_reason",
  "paid_at",
].join(", ");

const REPAYMENT_COLUMNS =
  "id, advance_id, payroll_period_id, repayment_date, amount, method, reference, notes";

const mapRepayment = (row: RepaymentRow): AdvanceRepayment => ({
  id:              row.id,
  payrollPeriodId: row.payroll_period_id ?? undefined,
  date:            row.repayment_date,
  amount:          Number(row.amount ?? 0),
  method:          row.method,
  reference:       row.reference || undefined,
  notes:           row.notes || undefined,
});

const mapAdvance = (
  row: AdvanceRow,
  repayments: AdvanceRepayment[],
): AdvanceRecord => ({
  id:                  row.id,
  advanceCode:         row.advance_code,
  payrollPeriodId:     row.payroll_period_id ?? undefined,
  advanceTypeId:       row.advance_type_id ?? undefined,
  employeeNumber:      row.employee_number ?? "",
  employeeName:        row.employee_name,
  department:          row.department ?? "",
  position:            row.position ?? "",
  basicSalary:         Number(row.basic_salary ?? 0),
  type:                row.type,
  amount:              Number(row.amount ?? 0),
  recovered:           Number(row.recovered ?? 0),
  repaymentMethod:     row.repayment_method,
  installments:        Number(row.installments ?? 1),
  installmentAmount:   Number(row.installment_amount ?? 0),
  firstDeductionMonth: row.first_deduction_month,
  requestDate:         row.request_date,
  reason:              row.reason ?? "",
  notes:               row.notes || undefined,
  status:              row.status,
  submittedAt:         row.submitted_at ?? undefined,
  approvedAt:          row.approved_at ?? undefined,
  approvedBy:          row.approved_by ?? undefined,
  rejectedAt:          row.rejected_at ?? undefined,
  rejectionReason:     row.rejection_reason ?? undefined,
  paidAt:              row.paid_at ?? undefined,
  repayments,
});

function generateAdvanceCode(requestDate: string) {
  const ym = (requestDate || new Date().toISOString().slice(0, 10))
    .slice(0, 7)
    .replace("-", "");
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `ADV-${ym}-${suffix}`;
}

export async function fetchAdvances(companyId: string): Promise<AdvanceRecord[]> {
  const [advRes, repRes] = await Promise.all([
    supabase
      .from("advances")
      .select(ADVANCE_COLUMNS)
      .eq("company_id", companyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("advance_repayments")
      .select(REPAYMENT_COLUMNS)
      .eq("company_id", companyId)
      .order("repayment_date", { ascending: false }),
  ]);

  if (advRes.error) throw new Error(advRes.error.message);
  if (repRes.error) throw new Error(repRes.error.message);

  const byAdvance = new Map<string, AdvanceRepayment[]>();
  for (const row of (repRes.data ?? []) as unknown as RepaymentRow[]) {
    const list = byAdvance.get(row.advance_id) ?? [];
    list.push(mapRepayment(row));
    byAdvance.set(row.advance_id, list);
  }

  return ((advRes.data ?? []) as unknown as AdvanceRow[]).map((row) =>
    mapAdvance(row, byAdvance.get(row.id) ?? []),
  );
}

export async function createAdvanceRow(
  companyId: string,
  data: CreateAdvancePayload,
  status: "Draft" | "Pending Approval" | "Approved" | "Paid" = "Draft",
  actorName?: string,
): Promise<AdvanceRecord> {
  const now = new Date().toISOString();

  const { data: inserted, error } = await supabase
    .from("advances")
    .insert({
      company_id:            companyId,
      payroll_period_id:     data.payrollPeriodId ?? null,
      advance_type_id:       data.advanceTypeId ?? null,
      advance_code:          generateAdvanceCode(data.requestDate),
      employee_number:       data.employeeNumber.trim(),
      employee_name:         data.employeeName.trim(),
      department:            data.department.trim(),
      position:              data.position.trim(),
      basic_salary:          Number(data.basicSalary || 0),
      type:                  data.type.trim(),
      amount:                Number(data.amount),
      recovered:             0,
      repayment_method:      data.repaymentMethod,
      installments:          Math.max(1, Math.round(data.installments || 1)),
      installment_amount:    Number(data.installmentAmount || 0),
      first_deduction_month: data.firstDeductionMonth,
      request_date:          data.requestDate,
      reason:                data.reason.trim(),
      notes:                 (data.notes ?? "").trim(),
      status,
      submitted_at:          status === "Pending Approval" ? now : null,
      approved_at:           status === "Approved" || status === "Paid" ? now : null,
      approved_by:           status === "Approved" || status === "Paid" ? (actorName ?? "Auto-approved") : null,
      paid_at:               status === "Paid" ? now : null,
    })
    .select(ADVANCE_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  const record = mapAdvance(inserted as unknown as AdvanceRow, []);
  void logSystemNotification({
    companyId,
    category: "advance",
    severity: status === "Pending Approval" ? "action" : "info",
    title:
      status === "Pending Approval"
        ? "Advance Request Awaiting Approval"
        : `Advance Recorded (${status})`,
    message: `${record.employeeName} — ${record.type} (${record.advanceCode}) for TZS ${record.amount.toLocaleString()}.`,
    actionPath: "/advances",
    actorName,
  });
  return record;
}

export async function updateAdvanceStatusRow(
  companyId: string,
  id: string,
  status: AdvanceStatus,
  metadata?: {
    approvedBy?: string;
    rejectionReason?: string;
  },
): Promise<AdvanceRecord> {
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status,
    updated_at: now,
  };

  if (status === "Pending Approval") {
    patch.submitted_at = now;
  } else if (status === "Approved") {
    patch.approved_at = now;
    patch.approved_by = metadata?.approvedBy ?? "System Administrator";
  } else if (status === "Rejected") {
    patch.rejected_at = now;
    if (metadata?.rejectionReason) {
      patch.rejection_reason = metadata.rejectionReason;
    }
  } else if (status === "Paid") {
    patch.paid_at = now;
  }

  const { data, error } = await supabase
    .from("advances")
    .update(patch)
    .eq("id", id)
    .eq("company_id", companyId)
    .select(ADVANCE_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  const updated = mapAdvance(data as unknown as AdvanceRow, []);
  void logSystemNotification({
    companyId,
    category: "advance",
    severity:
      status === "Pending Approval"
        ? "action"
        : status === "Approved" || status === "Paid"
          ? "success"
          : status === "Rejected"
            ? "warning"
            : "info",
    title: `Advance ${status}`,
    message: `${updated.employeeName} (${updated.advanceCode}) marked as ${status}.`,
    actionPath: "/advances",
    actorName: metadata?.approvedBy,
  });
  return updated;
}

export async function recordAdvanceRepaymentRow(
  companyId: string,
  advance: AdvanceRecord,
  repayment: Omit<AdvanceRepayment, "id">,
): Promise<{
  repayment: AdvanceRepayment;
  recovered: number;
  status: AdvanceStatus;
}> {
  if (!Number.isFinite(repayment.amount) || repayment.amount <= 0) {
    throw new Error("Repayment amount must be greater than zero.");
  }

  const outstanding = Math.max(advance.amount - advance.recovered, 0);
  if (outstanding <= 0) {
    throw new Error("This advance is already fully recovered.");
  }
  if (repayment.amount > outstanding) {
    throw new Error("Repayment amount cannot exceed the outstanding balance.");
  }

  const { data: repData, error: repError } = await supabase
    .from("advance_repayments")
    .insert({
      company_id:        companyId,
      advance_id:        advance.id,
      payroll_period_id: repayment.payrollPeriodId ?? null,
      repayment_date:    repayment.date,
      amount:            Number(repayment.amount),
      method:            repayment.method,
      reference:         (repayment.reference ?? "").trim(),
      notes:             (repayment.notes ?? "").trim(),
    })
    .select(REPAYMENT_COLUMNS)
    .single();

  if (repError) throw new Error(repError.message);

  const newRecovered = advance.recovered + Number(repayment.amount);
  const newStatus: AdvanceStatus =
    newRecovered >= advance.amount ? "Fully Recovered" : "Partially Recovered";

  const { error: advError } = await supabase
    .from("advances")
    .update({
      recovered:  newRecovered,
      status:     newStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", advance.id)
    .eq("company_id", companyId);

  if (advError) throw new Error(advError.message);

  return {
    repayment: mapRepayment(repData as unknown as RepaymentRow),
    recovered: newRecovered,
    status:    newStatus,
  };
}
