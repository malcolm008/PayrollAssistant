import { supabase } from "../lib/supabase";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
} from "../types/notificationSettings";

export const NOTIF_PREFS_UPDATED_EVENT = "payroll:notif-prefs-updated";

const inFlightFetchByUser = new Map<string, Promise<NotificationPreferences>>();

function storageKey(userId: string): string {
  return `payroll-notif-prefs:${userId || "anon"}`;
}

export function readCachedNotificationPreferences(
  userId: string,
): NotificationPreferences {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
}

function writeCachedNotificationPreferences(
  userId: string,
  prefs: NotificationPreferences,
) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIF_PREFS_UPDATED_EVENT));
  }
}

interface NotificationPrefsRow {
  browser_notifications_enabled: boolean;
  in_app_toast_enabled: boolean;
  sound_enabled: boolean;
  only_when_tab_hidden: boolean;
  notify_payroll: boolean;
  notify_leave: boolean;
  notify_advances: boolean;
  notify_increments: boolean;
  notify_employees: boolean;
  notify_attendance: boolean;
  notify_reports: boolean;
  notify_support: boolean;
  updated_at: string | null;
}

const COLS = [
  "browser_notifications_enabled",
  "in_app_toast_enabled",
  "sound_enabled",
  "only_when_tab_hidden",
  "notify_payroll",
  "notify_leave",
  "notify_advances",
  "notify_increments",
  "notify_employees",
  "notify_attendance",
  "notify_reports",
  "notify_support",
  "updated_at",
].join(", ");

export async function fetchNotificationPreferences(
  userId: string,
): Promise<NotificationPreferences> {
  const cached = readCachedNotificationPreferences(userId);
  if (!userId) return cached;

  const existing = inFlightFetchByUser.get(userId);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) return cached;

      const { data, error } = await supabase
        .from("user_notification_preferences")
        .select(COLS)
        .eq("user_id", userId)
        .maybeSingle();

      if (error || !data) {
        return cached;
      }

      const row = data as unknown as NotificationPrefsRow;
      const clean: NotificationPreferences = {
        browserNotificationsEnabled: row.browser_notifications_enabled,
        inAppToastEnabled: row.in_app_toast_enabled,
        soundEnabled: row.sound_enabled,
        onlyWhenTabHidden: row.only_when_tab_hidden,
        notifyPayroll: row.notify_payroll,
        notifyLeave: row.notify_leave,
        notifyAdvances: row.notify_advances,
        notifyIncrements: row.notify_increments,
        notifyEmployees: row.notify_employees,
        notifyAttendance: row.notify_attendance,
        notifyReports: row.notify_reports,
        notifySupport: row.notify_support,
        updatedAt: row.updated_at ?? undefined,
      };

      try {
        localStorage.setItem(storageKey(userId), JSON.stringify(clean));
      } catch {
        // ignore
      }

      return clean;
    } finally {
      inFlightFetchByUser.delete(userId);
    }
  })();

  inFlightFetchByUser.set(userId, promise);
  return promise;
}

export async function saveNotificationPreferences(
  userId: string,
  companyId: string,
  prefs: NotificationPreferences,
): Promise<{
  saved: NotificationPreferences;
  syncedToServer: boolean;
  errorMessage?: string;
}> {
  const withTimestamp: NotificationPreferences = {
    ...prefs,
    updatedAt: new Date().toISOString(),
  };
  writeCachedNotificationPreferences(userId, withTimestamp);

  if (!userId || !companyId) {
    return {
      saved: withTimestamp,
      syncedToServer: false,
      errorMessage: "Missing user or company session; saved locally only.",
    };
  }

  const { error } = await supabase
    .from("user_notification_preferences")
    .upsert(
      {
        user_id: userId,
        company_id: companyId,
        browser_notifications_enabled: prefs.browserNotificationsEnabled,
        in_app_toast_enabled: prefs.inAppToastEnabled,
        sound_enabled: prefs.soundEnabled,
        only_when_tab_hidden: prefs.onlyWhenTabHidden,
        notify_payroll: prefs.notifyPayroll,
        notify_leave: prefs.notifyLeave,
        notify_advances: prefs.notifyAdvances,
        notify_increments: prefs.notifyIncrements,
        notify_employees: prefs.notifyEmployees,
        notify_attendance: prefs.notifyAttendance,
        notify_reports: prefs.notifyReports,
        notify_support: prefs.notifySupport,
        updated_at: withTimestamp.updatedAt,
      },
      { onConflict: "user_id" },
    );

  return {
    saved: withTimestamp,
    syncedToServer: !error,
    errorMessage: error?.message,
  };
}
