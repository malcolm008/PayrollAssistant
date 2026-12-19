export type BrowserPermissionState =
  | "granted"
  | "denied"
  | "default"
  | "unsupported";

export interface NotificationPreferences {
  browserNotificationsEnabled: boolean;
  inAppToastEnabled: boolean;
  soundEnabled: boolean;
  onlyWhenTabHidden: boolean;
  notifyPayroll: boolean;
  notifyLeave: boolean;
  notifyAdvances: boolean;
  notifyIncrements: boolean;
  notifyEmployees: boolean;
  notifyAttendance: boolean;
  notifyReports: boolean;
  notifySupport: boolean;
  updatedAt?: string;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  browserNotificationsEnabled: false,
  inAppToastEnabled: true,
  soundEnabled: false,
  onlyWhenTabHidden: false,
  notifyPayroll: true,
  notifyLeave: true,
  notifyAdvances: true,
  notifyIncrements: true,
  notifyEmployees: true,
  notifyAttendance: true,
  notifyReports: true,
  notifySupport: true,
};
