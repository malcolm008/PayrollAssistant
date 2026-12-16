import { supabase } from "../lib/supabase";
import { logSystemNotification } from "./notificationLogger";
import type {
  IncrementEmployee,
  IncrementKind,
  IncrementMethod,
  IncrementStatus,
  SalaryIncrementBatch,
  SalaryIncrementItem,
} from "../types/increment";

interface SalaryIncrementBatchRow {
  id: string;
  company_id: string;
  kind: IncrementKind;
  method: IncrementMethod;
  value: number | string;
  effective_date: string;
  apply_to: "all" | "department" | "individual";
  department: string;
  employee_status: "Active" | "All" | "Individual";
  reason: string;
  status: IncrementStatus;
  affected_count: number;
  total_previous_payroll: number | string;
  total_increase: number | string;
  total_new_payroll: number | string;
  submitted_by_name: string;
  approved_by_name: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  created_at: string;
}

interface SalaryIncrementItemRow {
  id: string;
  batch_id: string;
  employee_id: string;
  employee_name: string;
  department: string;
  previous_salary: number | string;
  increase_amount: number | string;
  new_salary: number | string;
}

const BATCH_COLUMNS = [
  "id",
  "company_id",
  "kind",
  "method",
  "value",
  "effective_date",
  "apply_to",
  "department",
  "employee_status",
  "reason",
  "status",
  "affected_count",
  "total_previous_payroll",
  "total_increase",
  "total_new_payroll",
  "submitted_by_name",
  "approved_by_name",
  "approved_at",
  "rejection_reason",
  "created_at",
].join(", ");

const ITEM_COLUMNS = [
  "id",
  "batch_id",
  "employee_id",
  "employee_name",
  "department",
  "previous_salary",
  "increase_amount",
  "new_salary",
].join(", ");

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatIncrementCurrency(value: number, currency = "TZS") {
  try {
    return new Intl.NumberFormat("en-TZ", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency} ${Math.round(value).toLocaleString()}`;
  }
}

export function getTodayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeIncrementAmounts(
  previousSalary: number,
  method: IncrementMethod,
  value: number,
): { previousSalary: number; increaseAmount: number; newSalary: number } {
  const prev = Math.max(0, round2(Number(previousSalary || 0)));
  const cleanVal = Math.max(0, Number(value || 0));
  const increaseAmount =
    method === "percentage"
      ? round2(prev * (cleanVal / 100))
      : round2(cleanVal);
  const newSalary = round2(prev + increaseAmount);
  return { previousSalary: prev, increaseAmount, newSalary };
}

function mapItem(row: SalaryIncrementItemRow): SalaryIncrementItem {
  return {
    id:             row.id,
    batchId:        row.batch_id,
    employeeId:     row.employee_id,
    employeeName:   row.employee_name,
    department:     row.department ?? "",
    previousSalary: Number(row.previous_salary || 0),
    increaseAmount: Number(row.increase_amount || 0),
    newSalary:      Number(row.new_salary || 0),
  };
}

function mapBatch(
  row: SalaryIncrementBatchRow,
  items: SalaryIncrementItem[],
): SalaryIncrementBatch {
  return {
    id:                   row.id,
    companyId:            row.company_id,
    kind:                 row.kind,
    method:               row.method,
    value:                Number(row.value || 0),
    effectiveDate:        row.effective_date,
    applyTo:              row.apply_to,
    department:           row.department ?? "",
    employeeStatus:       row.employee_status,
    reason:               row.reason ?? "",
    status:               row.status,
    affectedCount:        Number(row.affected_count || 0),
    totalPreviousPayroll: Number(row.total_previous_payroll || 0),
    totalIncrease:        Number(row.total_increase || 0),
    totalNewPayroll:      Number(row.total_new_payroll || 0),
    submittedByName:      row.submitted_by_name ?? "",
    approvedByName:       row.approved_by_name ?? undefined,
    approvedAt:           row.approved_at ?? undefined,
    rejectionReason:      row.rejection_reason ?? undefined,
    createdAt:            row.created_at,
    items,
  };
}

export async function fetchEmployeeBasicSalaryMap(
  companyId: string,
): Promise<Map<string, { basicSalary: number; currency: string }>> {
  const { data, error } = await supabase
    .from("employee_payroll_profiles")
    .select("employee_id, basic_salary, currency")
    .eq("company_id", companyId);

  if (error) throw new Error(error.message);

  const map = new Map<string, { basicSalary: number; currency: string }>();
  for (const row of (data ?? []) as Array<{
    employee_id: string;
    basic_salary: number | string;
    currency: string;
  }>) {
    map.set(row.employee_id, {
      basicSalary: Number(row.basic_salary || 0),
      currency: row.currency || "TZS",
    });
  }
  return map;
}

export async function fetchSalaryIncrementBatches(
  companyId: string,
  kind?: IncrementKind,
): Promise<SalaryIncrementBatch[]> {
  let batchQuery = supabase
    .from("salary_increment_batches")
    .select(BATCH_COLUMNS)
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (kind) {
    batchQuery = batchQuery.eq("kind", kind);
  }

  const { data: batchData, error: batchError } = await batchQuery;
  if (batchError) throw new Error(batchError.message);

  const batchRows = (batchData ?? []) as unknown as SalaryIncrementBatchRow[];
  if (batchRows.length === 0) return [];

  const batchIds = batchRows.map((b) => b.id);
  const { data: itemData, error: itemError } = await supabase
    .from("salary_increment_items")
    .select(ITEM_COLUMNS)
    .eq("company_id", companyId)
    .in("batch_id", batchIds)
    .order("employee_name", { ascending: true });

  if (itemError) throw new Error(itemError.message);

  const itemsByBatch = new Map<string, SalaryIncrementItem[]>();
  for (const row of (itemData ?? []) as unknown as SalaryIncrementItemRow[]) {
    const mapped = mapItem(row);
    const list = itemsByBatch.get(mapped.batchId) ?? [];
    list.push(mapped);
    itemsByBatch.set(mapped.batchId, list);
  }

  return batchRows.map((row) => mapBatch(row, itemsByBatch.get(row.id) ?? []));
}

export async function submitSalaryIncrementBatch(params: {
  companyId: string;
  kind: IncrementKind;
  method: IncrementMethod;
  value: number;
  effectiveDate: string;
  applyTo: "all" | "department" | "individual";
  department: string;
  employeeStatus: "Active" | "All" | "Individual";
  reason: string;
  employees: IncrementEmployee[];
  submittedByName?: string;
  applyImmediately?: boolean;
}): Promise<SalaryIncrementBatch> {
  const {
    companyId,
    kind,
    method,
    value,
    effectiveDate,
    applyTo,
    department,
    employeeStatus,
    reason,
    employees,
    submittedByName,
    applyImmediately,
  } = params;

  if (!effectiveDate) throw new Error("Effective date is required.");
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Increment value must be greater than zero.");
  }
  if (employees.length === 0) {
    throw new Error("Select at least one employee to receive an increment.");
  }

  const lines = employees.map((emp) => {
    const calc = computeIncrementAmounts(emp.basicSalary, method, value);
    return {
      employee_id:     emp.id,
      employee_name:   emp.name,
      department:      emp.department ?? "",
      previous_salary: calc.previousSalary,
      increase_amount: calc.increaseAmount,
      new_salary:      calc.newSalary,
    };
  });

  const totalPreviousPayroll = round2(
    lines.reduce((sum, l) => sum + l.previous_salary, 0),
  );
  const totalIncrease = round2(
    lines.reduce((sum, l) => sum + l.increase_amount, 0),
  );
  const totalNewPayroll = round2(
    lines.reduce((sum, l) => sum + l.new_salary, 0),
  );

  const { data: batchData, error: batchError } = await supabase
    .from("salary_increment_batches")
    .insert({
      company_id:             companyId,
      kind,
      method,
      value,
      effective_date:         effectiveDate,
      apply_to:               applyTo,
      department,
      employee_status:        employeeStatus,
      reason:                 reason.trim(),
      affected_count:         lines.length,
      total_previous_payroll: totalPreviousPayroll,
      total_increase:         totalIncrease,
      total_new_payroll:      totalNewPayroll,
      submitted_by_name:      (submittedByName ?? "").trim(),
    })
    .select(BATCH_COLUMNS)
    .single();

  if (batchError) throw new Error(batchError.message);
  const insertedBatch = batchData as unknown as SalaryIncrementBatchRow;

  const { data: insertedItemsData, error: itemsError } = await supabase
    .from("salary_increment_items")
    .insert(
      lines.map((line) => ({
        ...line,
        company_id: companyId,
        batch_id:   insertedBatch.id,
      })),
    )
    .select(ITEM_COLUMNS);

  if (itemsError) {
    await supabase
      .from("salary_increment_batches")
      .delete()
      .eq("id", insertedBatch.id)
      .eq("company_id", companyId);
    throw new Error(itemsError.message);
  }

  const mappedItems = (
    (insertedItemsData ?? []) as unknown as SalaryIncrementItemRow[]
  ).map(mapItem);

  if (!applyImmediately) {
    const pendingBatch = mapBatch(insertedBatch, mappedItems);
    void logSystemNotification({
      companyId,
      category: "increment",
      severity: "action",
      title: `${pendingBatch.kind === "global" ? "Global" : "Individual"} Increment Pending Approval`,
      message: `${pendingBatch.affectedCount} employee(s), effective ${pendingBatch.effectiveDate}.`,
      actionPath: "/dashboard",
      actorName: submittedByName,
    });
    return pendingBatch;
  }

  const { data: appliedData, error: rpcError } = await supabase.rpc(
    "apply_salary_increment_batch",
    {
      p_batch_id:      insertedBatch.id,
      p_reviewer_name: (submittedByName ?? "").trim() || null,
    },
  );

  if (rpcError) throw new Error(rpcError.message);
  const appliedBatch = mapBatch(
    appliedData as unknown as SalaryIncrementBatchRow,
    mappedItems,
  );
  void logSystemNotification({
    companyId,
    category: "increment",
    severity: "success",
    title: `${appliedBatch.kind === "global" ? "Global" : "Individual"} Increment Applied`,
    message: `Applied immediately to ${appliedBatch.affectedCount} employee(s) (effective ${appliedBatch.effectiveDate}).`,
    actionPath: "/dashboard",
    actorName: submittedByName,
  });
  return appliedBatch;
}

export async function approveSalaryIncrementBatch(
  batchId: string,
  reviewerName?: string,
  existingItems: SalaryIncrementItem[] = [],
): Promise<SalaryIncrementBatch> {
  const { data, error } = await supabase.rpc("apply_salary_increment_batch", {
    p_batch_id:      batchId,
    p_reviewer_name: (reviewerName ?? "").trim() || null,
  });

  if (error) throw new Error(error.message);
  const batch = mapBatch(
    data as unknown as SalaryIncrementBatchRow,
    existingItems,
  );
  void logSystemNotification({
    companyId: batch.companyId,
    category: "increment",
    severity: "success",
    title: "Salary Increment Batch Approved",
    message: `${batch.affectedCount} employee salary adjustment(s) effective ${batch.effectiveDate}.`,
    actionPath: "/dashboard",
    actorName: reviewerName,
  });
  return batch;
}

export async function rejectSalaryIncrementBatch(
  batchId: string,
  reason?: string,
  reviewerName?: string,
  existingItems: SalaryIncrementItem[] = [],
): Promise<SalaryIncrementBatch> {
  const { data, error } = await supabase.rpc("reject_salary_increment_batch", {
    p_batch_id:      batchId,
    p_reason:        (reason ?? "").trim() || null,
    p_reviewer_name: (reviewerName ?? "").trim() || null,
  });

  if (error) throw new Error(error.message);
  const batch = mapBatch(
    data as unknown as SalaryIncrementBatchRow,
    existingItems,
  );
  void logSystemNotification({
    companyId: batch.companyId,
    category: "increment",
    severity: "warning",
    title: "Salary Increment Batch Rejected",
    message: `${batch.affectedCount} employee increment proposal rejected${reason ? `: ${reason}` : "."}`,
    actionPath: "/dashboard",
    actorName: reviewerName,
  });
  return batch;
}
