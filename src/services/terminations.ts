import { supabase } from "../lib/supabase";
import { logSystemNotification } from "./notificationLogger";
import type {
  EmployeeTermination,
  TerminalBenefitSettlementItem,
  TerminationSettlement,
  TerminationStatus,
} from "../types/termination";

const LOCAL_STORAGE_PREFIX = "payroll_employee_terminations";

interface TerminationRow {
  id: string;
  company_id: string;
  employee_id: string;
  employee_number: string;
  employee_name: string;
  department: string;
  cost_code: string;
  employment_date: string;
  termination_date: string;
  years_of_service: number | string;
  reason: string;
  status: TerminationStatus;
  settlement: TerminationSettlement;
  terminal_benefits: TerminalBenefitSettlementItem[] | null;
  gross_pay: number | string;
  taxable_gross: number | string;
  total_deduction: number | string;
  take_home: number | string;
  submitted_by: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  terminated_at: string;
}

const COLUMNS = [
  "id",
  "company_id",
  "employee_id",
  "employee_number",
  "employee_name",
  "department",
  "cost_code",
  "employment_date",
  "termination_date",
  "years_of_service",
  "reason",
  "status",
  "settlement",
  "terminal_benefits",
  "gross_pay",
  "taxable_gross",
  "total_deduction",
  "take_home",
  "submitted_by",
  "approved_by",
  "approved_at",
  "rejection_reason",
  "terminated_at",
].join(", ");

function localKey(companyId?: string | null): string {
  return companyId ? `${LOCAL_STORAGE_PREFIX}:${companyId}` : LOCAL_STORAGE_PREFIX;
}

export function readLocalTerminations(companyId?: string | null): EmployeeTermination[] {
  try {
    const raw =
      localStorage.getItem(localKey(companyId)) ??
      localStorage.getItem(LOCAL_STORAGE_PREFIX);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EmployeeTermination[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalTerminations(
  companyId: string | null | undefined,
  rows: EmployeeTermination[],
): void {
  try {
    localStorage.setItem(localKey(companyId), JSON.stringify(rows));
  } catch {
    // Ignore storage quota restrictions
  }
}

function isMissingTerminationsTableError(error: { message?: string } | null): boolean {
  const msg = (error?.message ?? "").toLowerCase();
  return (
    msg.includes("employee_terminations") &&
    (msg.includes("does not exist") || msg.includes("could not find"))
  );
}

function mapRow(row: TerminationRow): EmployeeTermination {
  const settlementObj = row.settlement ?? ({} as TerminationSettlement);
  const items = Array.isArray(row.terminal_benefits)
    ? row.terminal_benefits
    : Array.isArray(settlementObj.terminalBenefits)
      ? settlementObj.terminalBenefits
      : [];

  return {
    id:              row.id,
    companyId:       row.company_id,
    employeeId:      row.employee_id,
    employeeNumber:  row.employee_number ?? "",
    employeeName:    row.employee_name ?? "",
    department:      row.department ?? "",
    costCode:        row.cost_code ?? "",
    employmentDate:  row.employment_date ?? "",
    terminationDate: row.termination_date,
    yearsOfService:  Number(row.years_of_service ?? 0),
    reason:          row.reason ?? "",
    status:          row.status ?? "Completed",
    submittedBy:     row.submitted_by ?? undefined,
    approvedBy:      row.approved_by ?? undefined,
    approvedAt:      row.approved_at ?? undefined,
    rejectionReason: row.rejection_reason ?? undefined,
    settlement: {
      ...settlementObj,
      terminalBenefits: items,
      terminalBenefitsTotal:
        settlementObj.terminalBenefitsTotal ??
        items.reduce((sum, item) => sum + (item.included ? Number(item.amount || 0) : 0), 0),
      grossPay:       Number(row.gross_pay ?? settlementObj.grossPay ?? 0),
      taxableGross:   Number(row.taxable_gross ?? settlementObj.taxableGross ?? 0),
      totalDeduction: Number(row.total_deduction ?? settlementObj.totalDeduction ?? 0),
      takeHome:       Number(row.take_home ?? settlementObj.takeHome ?? 0),
    },
    terminatedAt: row.terminated_at,
  };
}

export async function fetchTerminations(
  companyId: string,
): Promise<EmployeeTermination[]> {
  if (!companyId) return [];

  const { data, error } = await supabase
    .from("employee_terminations")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .order("terminated_at", { ascending: false });

  if (error) {
    if (isMissingTerminationsTableError(error)) {
      return readLocalTerminations(companyId);
    }
    console.warn("Unable to load terminations:", error.message);
    return readLocalTerminations(companyId);
  }

  const mapped = ((data ?? []) as unknown as TerminationRow[]).map(mapRow);
  writeLocalTerminations(companyId, mapped);
  return mapped;
}

export async function createTerminationRecord(
  companyId: string,
  termination: EmployeeTermination,
): Promise<EmployeeTermination> {
  const payload = {
    id:               termination.id,
    company_id:       companyId,
    employee_id:      termination.employeeId,
    employee_number:  termination.employeeNumber,
    employee_name:    termination.employeeName,
    department:       termination.department,
    cost_code:        termination.costCode,
    employment_date:  termination.employmentDate,
    termination_date: termination.terminationDate,
    years_of_service: Number(termination.yearsOfService ?? 0),
    reason:           termination.reason,
    status:           termination.status ?? "Completed",
    settlement:       termination.settlement,
    terminal_benefits: termination.settlement.terminalBenefits ?? [],
    gross_pay:        termination.settlement.grossPay,
    taxable_gross:    termination.settlement.taxableGross,
    total_deduction:  termination.settlement.totalDeduction,
    take_home:        termination.settlement.takeHome,
    submitted_by:     termination.submittedBy ?? null,
    approved_by:      termination.approvedBy ?? null,
    approved_at:      termination.approvedAt ?? null,
    terminated_at:    termination.terminatedAt,
  };

  let saved: EmployeeTermination = { ...termination, companyId };

  const { data, error } = await supabase
    .from("employee_terminations")
    .insert(payload)
    .select(COLUMNS)
    .single();

  if (error) {
    if (!isMissingTerminationsTableError(error)) {
      throw new Error(error.message);
    }
    const existing = readLocalTerminations(companyId);
    writeLocalTerminations(companyId, [saved, ...existing]);
  } else {
    saved = mapRow(data as unknown as TerminationRow);
  }

  const isPending = saved.status === "Pending Approval";
  void logSystemNotification({
    companyId,
    category: "employee",
    severity: isPending ? "action" : "warning",
    title: isPending
      ? "Termination Awaiting Approval"
      : "Employee Termination Completed",
    message: isPending
      ? `${saved.employeeName} (${saved.employeeNumber}) submitted for termination settlement approval (Take-home TZS ${Math.round(saved.settlement.takeHome).toLocaleString()}).`
      : `${saved.employeeName} (${saved.employeeNumber}) terminated effective ${saved.terminationDate} (Take-home TZS ${Math.round(saved.settlement.takeHome).toLocaleString()}).`,
    actionPath: "/terminations",
    actorName: saved.submittedBy ?? saved.approvedBy,
  });

  return saved;
}

export async function updateTerminationStatusRecord(params: {
  companyId: string;
  id: string;
  status: TerminationStatus;
  approverName?: string;
  rejectionReason?: string;
}): Promise<EmployeeTermination> {
  const { companyId, id, status, approverName, rejectionReason } = params;
  const nowIso = new Date().toISOString();

  const patch: Record<string, unknown> = {
    status,
    updated_at: nowIso,
  };

  if (status === "Completed" || status === "Approved") {
    patch.approved_by = approverName ?? "Approving Manager";
    patch.approved_at = nowIso;
    patch.rejection_reason = null;
  } else if (status === "Rejected") {
    patch.approved_by = approverName ?? "Approving Manager";
    patch.approved_at = nowIso;
    patch.rejection_reason = rejectionReason?.trim() || "Rejected by approver.";
  }

  const { data, error } = await supabase
    .from("employee_terminations")
    .update(patch)
    .eq("id", id)
    .eq("company_id", companyId)
    .select(COLUMNS)
    .single();

  if (error) {
    if (!isMissingTerminationsTableError(error)) {
      throw new Error(error.message);
    }

    const current = readLocalTerminations(companyId);
    const target = current.find((t) => t.id === id);
    if (!target) throw new Error("Termination record not found.");
    const updated: EmployeeTermination = {
      ...target,
      status,
      approvedBy:      String(patch.approved_by ?? ""),
      approvedAt:      nowIso,
      rejectionReason: rejectionReason?.trim() || undefined,
    };
    writeLocalTerminations(
      companyId,
      current.map((t) => (t.id === id ? updated : t)),
    );
    return updated;
  }

  const updated = mapRow(data as unknown as TerminationRow);

  void logSystemNotification({
    companyId,
    category: "employee",
    severity: status === "Rejected" ? "warning" : "success",
    title:
      status === "Rejected"
        ? "Termination Request Rejected"
        : "Termination Approved & Completed",
    message:
      status === "Rejected"
        ? `Termination for ${updated.employeeName} was rejected${updated.rejectionReason ? `: ${updated.rejectionReason}` : "."}`
        : `Termination for ${updated.employeeName} approved effective ${updated.terminationDate}.`,
    actionPath: "/terminations",
    actorName: approverName,
  });

  return updated;
}

export async function deleteTerminationRecord(
  companyId: string,
  id: string,
): Promise<void> {
  const { error } = await supabase
    .from("employee_terminations")
    .delete()
    .eq("id", id)
    .eq("company_id", companyId);

  if (error) {
    if (!isMissingTerminationsTableError(error)) {
      throw new Error(error.message);
    }
    const current = readLocalTerminations(companyId);
    writeLocalTerminations(
      companyId,
      current.filter((t) => t.id !== id),
    );
  }
}
