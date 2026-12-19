import { X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";

import type { SystemNotificationRecord } from "../../types/notification";

const TOAST_MS = 6000;

const toneBorder: Record<SystemNotificationRecord["severity"], string> = {
  action: "border-l-[var(--color-warning)]",
  warning: "border-l-[var(--color-warning)]",
  success: "border-l-[var(--color-success)]",
  info: "border-l-[var(--color-brand)]",
}

export function LiveNotificationToast({
    notification,
    onDismiss,
}: {
    notification: SystemNotificationRecord | null;
    onDismiss: () => void;
}) {
    const navigate = useNavigate();

    useEffect(() => {
        if (!notification) return;
        const timer = window.setTimeout(onDismiss, TOAST_MS);
        return () => window.clearInterval(timer);
    }, [notification, onDismiss]);

    if (!notification) return null;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 top-20 z-[60] w-[340px] max-w-[92vw]"
    >
      <div
        className={`flex items-start gap-3 rounded-xl border border-l-4 bg-[var(--color-surface)] p-3.5 shadow-2xl ${toneBorder[notification.severity]}`}
      >
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={() => {
            onDismiss();
            if (notification.actionPath) navigate(notification.actionPath);
          }}
        >
          <p className="text-xs font-semibold text-[var(--color-text)]">
            {notification.title}
          </p>
          <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--color-text-secondary)]">
            {notification.message}
          </p>
          {notification.actorName && (
            <p className="mt-1 text-[10px] text-[var(--color-text-muted)]">
              By {notification.actorName}
            </p>
          )}
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="shrink-0 text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        >
          <X size={14} />
        </button>
      </div>
    </div>,
    document.body,
  );
}