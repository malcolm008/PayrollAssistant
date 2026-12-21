import { useCallback, useEffect, useRef, useState } from "react";

import {
  dispatchBrowserNotification,
  playSubtleNotificationTone,
  shouldNotifyForCategory,
} from "../lib/browserNotifications";
import { supabase } from "../lib/supabase";
import {
  fetchNotificationPreferences,
  NOTIF_PREFS_UPDATED_EVENT,
  readCachedNotificationPreferences,
} from "../services/notificationPreferences";
import {
  fetchPendingReviewItems,
  fetchSystemNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATIONS_UPDATED_EVENT,
} from "../services/notifications";
import type { User } from "../types/authTypes";
import type {
  NotificationCategory,
  NotificationSeverity,
  PendingReviewItem,
  SystemNotificationRecord,
} from "../types/notification";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationPreferences,
} from "../types/notificationSettings";
import { useAuth } from "./useAuth";

interface RealtimeNotificationRow {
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

const SAFETY_REFRESH_MS = 5 * 60_000;

function fromRealtimeRow(row: RealtimeNotificationRow): SystemNotificationRecord {
  return {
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
    read: false,
  };
}

export function useNotifications(onNavigate?: (path: string) => void) {
  const { user, company } = useAuth();
  const companyId = company?.id ?? user?.companyId ?? "";
  const userId = user?.id ?? "";

  const userRef = useRef<User | null>(user);
  const onNavigateRef = useRef(onNavigate);
  const prefsRef = useRef<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES,
  );
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const loadSeqRef = useRef(0);
  const optimisticReadIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  const [notifications, setNotifications] = useState<SystemNotificationRecord[]>([]);
  const [pendingReviews, setPendingReviews] = useState<PendingReviewItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [incoming, setIncoming] = useState<SystemNotificationRecord | null>(null);

  useEffect(() => {
    if (!userId) return;
    prefsRef.current = readCachedNotificationPreferences(userId);
    void fetchNotificationPreferences(userId)
      .then((loaded) => {
        prefsRef.current = loaded;
      })
      .catch(() => {});

    const handlePrefsUpdate = () => {
      prefsRef.current = readCachedNotificationPreferences(userId);
    };

    window.addEventListener(NOTIF_PREFS_UPDATED_EVENT, handlePrefsUpdate);
    return () => {
      window.removeEventListener(NOTIF_PREFS_UPDATED_EVENT, handlePrefsUpdate);
    };
  }, [userId]);

  const load = useCallback(async () => {
    if (!companyId || !userId) return;
    const seq = ++loadSeqRef.current;
    const [activity, pending] = await Promise.all([
      fetchSystemNotifications(companyId, userId, 40),
      fetchPendingReviewItems(companyId, userRef.current),
    ]);
    if (seq !== loadSeqRef.current) return;
    setNotifications(
      activity.map((item) =>
        optimisticReadIdsRef.current.has(item.id)
          ? { ...item, read: true }
          : item,
      ),
    );
    setPendingReviews(pending);
  }, [companyId, userId]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await load();
    } catch {
      // Keep the last known state if the refresh fails
    } finally {
      setLoading(false);
    }
  }, [load]);

  // Live updates: a new row in system_notifications triggers refresh + OS browser notifications
  useEffect(() => {
    if (!companyId || !userId) return;

    const refreshQuietly = () => {
      void load().catch(() => {});
    };

    refreshQuietly();

    const channel = supabase
      .channel(`system-notifications-${companyId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "system_notifications",
          filter: `company_id=eq.${companyId}`,
        },
        (payload) => {
          const row = payload.new as RealtimeNotificationRow;
          refreshQuietly();

          if (row.actor_id === userId || notifiedIdsRef.current.has(row.id)) {
            return;
          }
          notifiedIdsRef.current.add(row.id);

          const mapped = fromRealtimeRow(row);
          const prefs = prefsRef.current;
          if (!shouldNotifyForCategory(mapped.category, prefs)) {
            return;
          }

          if (prefs.inAppToastEnabled) {
            setIncoming(mapped);
          }

          const tabHidden =
            typeof document !== "undefined" &&
            (document.visibilityState !== "visible" || !document.hasFocus());

          if (
            prefs.browserNotificationsEnabled &&
            (!prefs.onlyWhenTabHidden || tabHidden)
          ) {
            dispatchBrowserNotification({
              title: mapped.title,
              body: mapped.message,
              tag: mapped.id,
              actionPath: mapped.actionPath,
              onNavigate: onNavigateRef.current,
            });
          }

          if (prefs.soundEnabled) {
            playSubtleNotificationTone();
          }
        },
      )
      .subscribe();

    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, refreshQuietly);
    window.addEventListener("focus", refreshQuietly);
    const safety = window.setInterval(refreshQuietly, SAFETY_REFRESH_MS);

    return () => {
      void supabase.removeChannel(channel);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, refreshQuietly);
      window.removeEventListener("focus", refreshQuietly);
      window.clearInterval(safety);
    };
  }, [companyId, userId, load]);

  const dismissIncoming = useCallback(() => setIncoming(null), []);

  const markRead = useCallback(
    async (notificationId: string) => {
      if (!userId) return;
      optimisticReadIdsRef.current.add(notificationId);
      loadSeqRef.current += 1;
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notificationId ? { ...item, read: true } : item,
        ),
      );
      await markNotificationRead(notificationId, userId);
    },
    [userId],
  );

  const markAllRead = useCallback(async () => {
    if (!userId) return;
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;

    for (const id of unreadIds) {
      optimisticReadIdsRef.current.add(id);
    }
    loadSeqRef.current += 1;
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    await markAllNotificationsRead(unreadIds, userId);
  }, [notifications, userId]);

  const unreadActivityCount = notifications.filter((n) => !n.read).length;
  const actionableReviewCount = pendingReviews.filter(
    (p) => p.authorizedToApprove,
  ).length;
  const totalBadgeCount = unreadActivityCount + actionableReviewCount;

  return {
    notifications,
    pendingReviews,
    loading,
    unreadActivityCount,
    actionableReviewCount,
    totalBadgeCount,
    incoming,
    dismissIncoming,
    refresh,
    markRead,
    markAllRead,
  };
}
