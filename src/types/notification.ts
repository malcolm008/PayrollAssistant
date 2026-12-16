import type { ApprovalTaskType } from "./approvingManager";

export type NotificationCategory =
  | "payroll"
  | "leave"
  | "advance"
  | "increment"
  | "employee"
  | "attendance"
  | "settings"
  | "report"
  | "system";

export type NotificationSeverity = "info" | "success" | "warning" | "action";

export interface SystemNotificationRecord {
  id: string;
  companyId: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  actionPath?: string;
  actorId?: string;
  actorName?: string;
  targetRoles: string[];
  createdAt: string;
  read: boolean;
}

export interface CreateSystemNotificationInput {
  companyId: string;
  category: NotificationCategory;
  severity?: NotificationSeverity;
  title: string;
  message: string;
  actionPath?: string;
  actorId?: string;
  actorName?: string;
  targetRoles?: string[];
  metadata?: Record<string, unknown>;
}

export interface PendingReviewItem {
  id: string;
  taskType: ApprovalTaskType;
  categoryLabel: string;
  title: string;
  subtitle: string;
  actionPath: string;
  createdAt: string;
  authorizedToApprove: boolean;
}
