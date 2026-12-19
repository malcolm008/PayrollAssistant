import { supabase } from "../lib/supabase";
import { canApproveTask, hasModuleAccess } from "../lib/permissions";
import { fetchAdvances } from "./advances";
import { fetchEmployees } from "./employees";
import { fetchSalaryIncrementBatches } from "./increments";
import { fetchLeaveWorkspaceData } from "./leave";
import { fetchLoans } from "./loans";
import {
  emitNotificationsUpdated,
  logSystemNotification,
  NOTIFICATIONS_UPDATED_EVENT,
} from "./notificationLogger";
import { fetchPayrollRuns } from "./payrollRuns";
import type { User } from "../types/authTypes";
import type {
  NotificationCategory,
  NotificationSeverity,
  PendingReviewItem,
  SystemNotificationRecord,
} from "../types/notification";

export {
  emitNotificationsUpdated,
  logSystemNotification,
  NOTIFICATIONS_UPDATED_EVENT,
};

interface SystemNotificationRow {
  id: string;
  company_id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  action_path: string | null;
  actor_id: string | null;
  actor_name: string | null;
  target_roles: string[] | null;
  created_at: string;
}

export async function fetchSystemNotifications(
  companyId: string,
  userId: string,
  limit = 40,
): Promise<SystemNotificationRecord[]> {
  if (!companyId || !userId) return [];

  const [notifRes, readRes] = await Promise.all([
    supabase
      .from("system_notifications")
      .select(
        "id, company_id, category, severity, title, message, action_path, actor_id, actor_name, target_roles, created_at",
      )
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(limit),
    supabase
      .from("notification_reads")
      .select("notification_id")
      .eq("user_id", userId),
  ]);

  if (notifRes.error) {
    // Allow graceful fallback before migration 021 is applied
    console.warn("System notifications query skipped:", notifRes.error.message);
    return [];
  }

  const readIds = new Set(
    ((readRes.data ?? []) as { notification_id: string }[]).map(
      (r) => r.notification_id,
    ),
  );

  return ((notifRes.data ?? []) as unknown as SystemNotificationRow[]).map(
    (row) => ({
      id: row.id,
      companyId: row.company_id,
      category: row.category,
      severity: row.severity,
      title: row.title,
      message: row.message,
      actionPath: row.action_path ?? undefined,
      actorId: row.actor_id ?? undefined,
      actorName: row.actor_name ?? undefined,
      targetRoles: row.target_roles ?? [],
      createdAt: row.created_at,
      read: readIds.has(row.id) || row.actor_id === userId,
    }),
  );
}

export async function markNotificationRead(
  notificationId: string,
  userId: string,
): Promise<void> {
  if (!notificationId || !userId) return;
  const { error } = await supabase
    .from("notification_reads")
    .upsert(
      { notification_id: notificationId, user_id: userId },
      { onConflict: "notification_id,user_id" },
    );

  if (!error) {
    emitNotificationsUpdated();
  }
}

export async function markAllNotificationsRead(
  notificationIds: string[],
  userId: string,
): Promise<void> {
  if (!userId || notificationIds.length === 0) return;

  const rows = notificationIds.map((id) => ({
    notification_id: id,
    user_id: userId,
  }));

  const { error } = await supabase
    .from("notification_reads")
    .upsert(rows, { onConflict: "notification_id,user_id" });

  if (!error) {
    emitNotificationsUpdated();
  }
}

export async function fetchPendingReviewItems(
  companyId: string,
  user: User | null,
): Promise<PendingReviewItem[]> {
  if (!companyId || !user) return [];

  const [leaveRes, advanceRes, loanRes, incrementRes, payrollRes, employeesRes] =
    await Promise.allSettled([
      fetchLeaveWorkspaceData(companyId),
      fetchAdvances(companyId),
      fetchLoans(companyId),
      fetchSalaryIncrementBatches(companyId),
      fetchPayrollRuns(companyId),
      fetchEmployees(companyId),
    ]);

  const employeeNameById = new Map<string, string>(
    employeesRes.status === "fulfilled"
      ? employeesRes.value.map((e) => [e.id, `${e.name} ${e.surname}`.trim()])
      : [],
  );

  const items: PendingReviewItem[] = [];

  if (
    leaveRes.status === "fulfilled" &&
    (canApproveTask(user, "leave") ||
      hasModuleAccess(user, "leave", 1))
  ) {
    const canApprove = canApproveTask(user, "leave");
    for (const app of leaveRes.value.applications) {
      if (app.status !== "Pending") continue;
      const empName = employeeNameById.get(app.employeeId) || "Employee";
      items.push({
        id: `pending-leave-${app.id}`,
        taskType: "leave",
        categoryLabel: "Leave Request",
        title: `${empName} — ${app.leaveTypeName}`,
        subtitle: `${app.days} day(s) (${app.fromDate} to ${app.toDate})`,
        actionPath: "/dashboard?open=leave-workspace",
        createdAt: app.submittedAt || app.fromDate,
        authorizedToApprove: canApprove,
      });
    }
  }

  if (
    advanceRes.status === "fulfilled" &&
    (canApproveTask(user, "advance") ||
      hasModuleAccess(user, "payroll", 1))
  ) {
    const canApprove = canApproveTask(user, "advance");
    for (const adv of advanceRes.value) {
      if (adv.status !== "Pending Approval") continue;
      items.push({
        id: `pending-advance-${adv.id}`,
        taskType: "advance",
        categoryLabel: "Advance Request",
        title: `${adv.employeeName} — ${adv.type}`,
        subtitle: `${adv.advanceCode} • TZS ${adv.amount.toLocaleString()} (${adv.installments} mo)`,
        actionPath: "/advances",
        createdAt: adv.submittedAt ?? adv.requestDate,
        authorizedToApprove: canApprove,
      });
    }
  }

  if (
    loanRes.status === "fulfilled" &&
    (canApproveTask(user, "loan") ||
      hasModuleAccess(user, "payroll", 1))
  ) {
    const canApprove = canApproveTask(user, "loan");
    for (const loan of loanRes.value) {
      if (loan.status !== "Pending Approval") continue;
      items.push({
        id: `pending-loan-${loan.id}`,
        taskType: "loan",
        categoryLabel: "Loan Request",
        title: `${loan.employeeName} — ${loan.loanTypeName}`,
        subtitle: `${loan.loanCode} • ${loan.lenderName || loan.loanCategory} • TZS ${loan.principalAmount.toLocaleString()}`,
        actionPath: "/loans",
        createdAt: loan.submittedAt ?? loan.applicationDate,
        authorizedToApprove: canApprove,
      });
    }
  }

  if (
    incrementRes.status === "fulfilled" &&
    (canApproveTask(user, "increment") ||
      hasModuleAccess(user, "payroll", 1))
  ) {
    const canApprove = canApproveTask(user, "increment");
    for (const batch of incrementRes.value) {
      if (batch.status !== "Pending") continue;
      items.push({
        id: `pending-increment-${batch.id}`,
        taskType: "increment",
        categoryLabel: "Salary Increment",
        title: `${batch.kind === "global" ? "Global" : "Individual"} Increment (${batch.affectedCount} staff)`,
        subtitle: `Effective ${batch.effectiveDate} • Submitted by ${batch.submittedByName || "Payroll Officer"}`,
        actionPath: batch.kind === "global"
          ? "/dashboard?open=global-increment"
          : "/dashboard?open=individual-increment",
        createdAt: batch.createdAt,
        authorizedToApprove: canApprove,
      });
    }
  }

  if (
    payrollRes.status === "fulfilled" &&
    (canApproveTask(user, "payroll") ||
      hasModuleAccess(user, "payroll", 1))
  ) {
    const canApprove = canApproveTask(user, "payroll");
    for (const run of payrollRes.value) {
      if (run.status !== "Processed") continue;
      items.push({
        id: `pending-payroll-${run.id}`,
        taskType: "payroll",
        categoryLabel: "Payroll Sign-Off",
        title: `${run.payrollPeriodName} — Run #${run.runNumber}`,
        subtitle: `${run.totals.employeeCount} employees • Net TZS ${Math.round(run.totals.totalNetPay).toLocaleString()}`,
        actionPath: "/payroll",
        createdAt: run.processedAt,
        authorizedToApprove: canApprove,
      });
    }
  }

  return items.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}
