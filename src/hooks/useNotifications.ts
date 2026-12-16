import { useCallback, useEffect, useState } from "react";

import { useAuth } from "./useAuth";
import {
  fetchPendingReviewItems,
  fetchSystemNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATIONS_UPDATED_EVENT,
} from "../services/notifications";
import type {
  PendingReviewItem,
  SystemNotificationRecord,
} from "../types/notification";

export function useNotifications() {
  const { user, company } = useAuth();
  const companyId = company?.id ?? user?.companyId ?? "";
  const userId = user?.id ?? "";

  const [notifications, setNotifications] = useState<
    SystemNotificationRecord[]
  >([]);
  const [pendingReviews, setPendingReviews] = useState<PendingReviewItem[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!companyId || !userId) return;
    setLoading(true);
    try {
      const [activity, pending] = await Promise.all([
        fetchSystemNotifications(companyId, userId, 40),
        fetchPendingReviewItems(companyId, user),
      ]);
      setNotifications(activity);
      setPendingReviews(pending);
    } finally {
      setLoading(false);
    }
  }, [companyId, userId, user]);

  useEffect(() => {
    if (!companyId || !userId) return;
    let active = true;

    const load = async () => {
      try {
        const [activity, pending] = await Promise.all([
          fetchSystemNotifications(companyId, userId, 40),
          fetchPendingReviewItems(companyId, user),
        ]);
        if (!active) return;
        setNotifications(activity);
        setPendingReviews(pending);
      } catch {
        // Non-fatal background refresh
      }
    };

    void load();

    const handleUpdated = () => {
      void load();
    };
    const handleFocus = () => {
      void load();
    };
    const interval = window.setInterval(() => {
      void load();
    }, 60_000);

    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleUpdated);
    window.addEventListener("focus", handleFocus);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleUpdated);
      window.removeEventListener("focus", handleFocus);
    };
  }, [companyId, userId, user]);

  const markRead = useCallback(
    async (notificationId: string) => {
      if (!userId) return;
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
    refresh,
    markRead,
    markAllRead,
  };
}
