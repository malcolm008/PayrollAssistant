import { supabase } from "../lib/supabase";
import { logSystemNotification } from "./notificationLogger";
import type {
  PayrollRegistrationRecord,
  PayrollRegistrationStatus,
} from "../types/payrollRegistration";

interface PayrollRegistrationRow {
  id: string;
  company_id: string;
  payroll_period_id: string;
  employee_id: string;
  status: PayrollRegistrationStatus;
  registered_by: string | null;
  registered_at: string;
  notes: string;
}

const COLUMNS =
  "id, company_id, payroll_period_id, employee_id, status, registered_by, registered_at, notes";

function mapRow(row: PayrollRegistrationRow): PayrollRegistrationRecord {
  return {
    id:              row.id,
    companyId:       row.company_id,
    payrollPeriodId: row.payroll_period_id,
    employeeId:      row.employee_id,
    status:          row.status,
    registeredBy:    row.registered_by ?? undefined,
    registeredAt:    row.registered_at,
    notes:           row.notes ?? "",
  };
}

export async function fetchPayrollRegistrations(
  companyId: string,
  payrollPeriodId: string,
): Promise<PayrollRegistrationRecord[]> {
  const { data, error } = await supabase
    .from("payroll_registrations")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .eq("payroll_period_id", payrollPeriodId)
    .order("registered_at", { ascending: false });

  if (error) throw new Error(error.message);
  const created = ((data ?? []) as unknown as PayrollRegistrationRow[]).map(
    mapRow,
  );
  if (created.length > 0) {
    void logSystemNotification({
      companyId,
      category: "payroll",
      severity: "info",
      title: "Employees Registered to Payroll",
      message: `${created.length} employee(s) registered for the selected payroll period.`,
      actionPath: "/payroll/register",
      actorId: registeredBy,
    });
  }
  return created;
}

/**
 * Register one or many eligible employees for a payroll period.
 */
export async function registerEmployeesBatch(
  companyId: string,
  payrollPeriodId: string,
  employeeIds: string[],
  registeredBy?: string,
): Promise<PayrollRegistrationRecord[]> {
  const uniqueIds = Array.from(new Set(employeeIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  const rows = uniqueIds.map((employeeId) => ({
    company_id:        companyId,
    payroll_period_id: payrollPeriodId,
    employee_id:       employeeId,
    status:            "Registered" as const,
    registered_by:     registeredBy ?? null,
    registered_at:     new Date().toISOString(),
  }));

  const { data, error } = await supabase
    .from("payroll_registrations")
    .upsert(rows, {
      onConflict: "company_id,payroll_period_id,employee_id",
      ignoreDuplicates: true,
    })
    .select(COLUMNS);

  if (error) throw new Error(error.message);
  const created = ((data ?? []) as unknown as PayrollRegistrationRow[]).map(
    mapRow,
  );
  if (created.length > 0) {
    void logSystemNotification({
      companyId,
      category: "payroll",
      severity: "info",
      title: "Employees Registered to Payroll",
      message: `${created.length} employee(s) registered for the selected payroll period.`,
      actionPath: "/payroll/register",
      actorId: registeredBy,
    });
  }
  return created;
}

/**
 * Drop one or many registered employees from an Open payroll period.
 */
export async function dropEmployeesBatch(
  companyId: string,
  payrollPeriodId: string,
  employeeIds: string[],
): Promise<void> {
  const uniqueIds = Array.from(new Set(employeeIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;

  const { error } = await supabase
    .from("payroll_registrations")
    .delete()
    .eq("company_id", companyId)
    .eq("payroll_period_id", payrollPeriodId)
    .in("employee_id", uniqueIds);

  if (error) throw new Error(error.message);
  void logSystemNotification({
    companyId,
    category: "payroll",
    severity: "warning",
    title: "Employees Dropped from Payroll",
    message: `${uniqueIds.length} employee(s) removed from the open payroll period.`,
    actionPath: "/payroll/register",
  });
}
