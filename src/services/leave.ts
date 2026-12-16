import { supabase } from "../lib/supabase";
import { logSystemNotification } from "./notificationLogger";
import type {
  CalendarDay,
  LeaveApplicationRecord,
  LeaveApplicationStatus,
} from "../types/leave";

interface CalendarMonthRow {
  month: string;
  days: CalendarDay[] | null;
}

interface LeaveApplicationRow {
  id: string;
  company_id: string;
  employee_id: string;
  leave_type_id: string | null;
  leave_type_name: string;
  deduct_from_balance: boolean;
  from_date: string;
  to_date: string;
  days: number;
  reason: string;
  status: LeaveApplicationStatus;
  submitted_at: string;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
}

const APPLICATION_COLUMNS = [
  "id",
  "company_id",
  "employee_id",
  "leave_type_id",
  "leave_type_name",
  "deduct_from_balance",
  "from_date",
  "to_date",
  "days",
  "reason",
  "status",
  "submitted_at",
  "reviewed_by_name",
  "reviewed_at",
  "rejection_reason",
].join(", ");

function mapApplication(row: LeaveApplicationRow): LeaveApplicationRecord {
  return {
    id:                row.id,
    companyId:         row.company_id,
    employeeId:        row.employee_id,
    leaveTypeId:       row.leave_type_id ?? null,
    leaveTypeName:     row.leave_type_name,
    deductFromBalance: Boolean(row.deduct_from_balance),
    fromDate:          row.from_date,
    toDate:            row.to_date,
    days:              Number(row.days || 0),
    reason:            row.reason ?? "",
    status:            row.status,
    submittedAt:       row.submitted_at,
    reviewedByName:    row.reviewed_by_name ?? undefined,
    reviewedAt:        row.reviewed_at ?? undefined,
    rejectionReason:   row.rejection_reason ?? undefined,
  };
}

export async function fetchLeaveWorkspaceData(companyId: string): Promise<{
  calendar: Record<string, CalendarDay[]>;
  applications: LeaveApplicationRecord[];
}> {
  const [calRes, appRes] = await Promise.all([
    supabase
      .from("leave_calendar_months")
      .select("month, days")
      .eq("company_id", companyId)
      .order("month", { ascending: true }),
    supabase
      .from("leave_applications")
      .select(APPLICATION_COLUMNS)
      .eq("company_id", companyId)
      .order("submitted_at", { ascending: false }),
  ]);

  if (calRes.error) throw new Error(calRes.error.message);
  if (appRes.error) throw new Error(appRes.error.message);

  const calendar: Record<string, CalendarDay[]> = {};
  for (const row of (calRes.data ?? []) as unknown as CalendarMonthRow[]) {
    if (Array.isArray(row.days)) {
      calendar[row.month] = row.days;
    }
  }

  const applications = (
    (appRes.data ?? []) as unknown as LeaveApplicationRow[]
  ).map(mapApplication);

  return { calendar, applications };
}

export async function saveLeaveCalendarMonth(
  companyId: string,
  month: string,
  days: CalendarDay[],
  updatedBy?: string,
): Promise<CalendarDay[]> {
  const { data, error } = await supabase
    .from("leave_calendar_months")
    .upsert(
      {
        company_id: companyId,
        month,
        days,
        updated_by: updatedBy ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "company_id,month" },
    )
    .select("month, days")
    .single();

  if (error) throw new Error(error.message);
  const row = data as unknown as CalendarMonthRow;
  return Array.isArray(row.days) ? row.days : days;
}

export async function createLeaveApplicationRow(
  companyId: string,
  input: {
    employeeId: string;
    leaveTypeId?: string | null;
    leaveTypeName: string;
    deductFromBalance: boolean;
    fromDate: string;
    toDate: string;
    days: number;
    reason: string;
  },
): Promise<LeaveApplicationRecord> {
  const { data, error } = await supabase
    .from("leave_applications")
    .insert({
      company_id:          companyId,
      employee_id:         input.employeeId,
      leave_type_id:       input.leaveTypeId ?? null,
      leave_type_name:     input.leaveTypeName.trim(),
      deduct_from_balance: input.deductFromBalance,
      from_date:           input.fromDate,
      to_date:             input.toDate,
      days:                input.days,
      reason:              input.reason.trim(),
      status:              "Pending",
      submitted_at:        new Date().toISOString(),
    })
    .select(APPLICATION_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  const record = mapApplication(data as unknown as LeaveApplicationRow);
  void logSystemNotification({
    companyId,
    category: "leave",
    severity: "action",
    title: "Leave Application Submitted",
    message: `${record.leaveTypeName} request for ${record.days} day(s) (${record.fromDate} to ${record.toDate}) awaits review.`,
    actionPath: "/dashboard",
  });
  return record;
}

export async function updateLeaveApplicationStatusRow(
  companyId: string,
  id: string,
  status: "Approved" | "Rejected" | "Cancelled",
  metadata?: {
    reviewedByName?: string;
    rejectionReason?: string;
  },
): Promise<LeaveApplicationRecord> {
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    status,
    updated_at: now,
  };

  if (status === "Approved" || status === "Rejected") {
    patch.reviewed_at = now;
    if (metadata?.reviewedByName) {
      patch.reviewed_by_name = metadata.reviewedByName;
    }
    if (status === "Rejected" && metadata?.rejectionReason) {
      patch.rejection_reason = metadata.rejectionReason.trim();
    }
  }

  const { data, error } = await supabase
    .from("leave_applications")
    .update(patch)
    .eq("id", id)
    .eq("company_id", companyId)
    .select(APPLICATION_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  const updated = mapApplication(data as unknown as LeaveApplicationRow);
  void logSystemNotification({
    companyId,
    category: "leave",
    severity:
      status === "Approved"
        ? "success"
        : status === "Rejected"
          ? "warning"
          : "info",
    title: `Leave Application ${status}`,
    message: `${updated.leaveTypeName} (${updated.fromDate} to ${updated.toDate}) was ${status.toLowerCase()}.`,
    actionPath: "/dashboard",
    actorName: metadata?.reviewedByName,
  });
  return updated;
}
