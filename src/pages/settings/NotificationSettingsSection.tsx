import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  Send,
  Volume2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { useAuth } from "../../hooks/useAuth";
import {
  dispatchBrowserNotification,
  getBrowserNotificationPermission,
  playSubtleNotificationTone,
  requestBrowserNotificationPermission,
} from "../../lib/browserNotifications";
import {
  fetchNotificationPreferences,
  readCachedNotificationPreferences,
  saveNotificationPreferences,
} from "../../services/notificationPreferences";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type BrowserPermissionState,
  type NotificationPreferences,
} from "../../types/notificationSettings";

interface CategoryToggleMeta {
  key: keyof Pick<
    NotificationPreferences,
    | "notifyPayroll"
    | "notifyLeave"
    | "notifyAdvances"
    | "notifyIncrements"
    | "notifyEmployees"
    | "notifyAttendance"
    | "notifyReports"
    | "notifySupport"
  >;
  label: string;
  description: string;
}

const CATEGORY_TOGGLES: CategoryToggleMeta[] = [
  {
    key: "notifyPayroll",
    label: "Payroll Runs & Broadcasts",
    description: "Payroll calculations, approvals, payouts, and payslip notices.",
  },
  {
    key: "notifyLeave",
    label: "Leave Applications",
    description: "New leave requests submitted and approval decisions.",
  },
  {
    key: "notifyAdvances",
    label: "Salary Advances",
    description: "Advance applications, approvals, and recovery activity.",
  },
  {
    key: "notifyIncrements",
    label: "Salary Increments",
    description: "Global or individual salary increment proposals & approvals.",
  },
  {
    key: "notifyEmployees",
    label: "Employee Records",
    description: "New hires, profile edits, and status changes.",
  },
  {
    key: "notifyAttendance",
    label: "Attendance & RFID",
    description: "Device check-in alerts and daily attendance exceptions.",
  },
  {
    key: "notifyReports",
    label: "Reports & Branding",
    description: "Report exports and company report template updates.",
  },
  {
    key: "notifySupport",
    label: "Support & System Notices",
    description: "Submitted support tickets and security updates.",
  },
];

export default function NotificationSettingsSection() {
  const { user, company } = useAuth();
  const userId = user?.id ?? "";
  const companyId = user?.companyId ?? company?.id ?? "";

  const [permission, setPermission] = useState<BrowserPermissionState>(() =>
    getBrowserNotificationPermission(),
  );
  const [prefs, setPrefs] = useState<NotificationPreferences>(() =>
    readCachedNotificationPreferences(userId),
  );
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void fetchNotificationPreferences(userId).then((loaded) => {
      if (active) setPrefs(loaded);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const persistPrefs = async (next: NotificationPreferences, msg?: string) => {
    setPrefs(next);
    setSaving(true);
    try {
      const { syncedToServer, errorMessage } = await saveNotificationPreferences(
        userId,
        companyId,
        next,
      );
      if (syncedToServer) {
        setStatusMessage(
          msg ?? "Preferences saved to your account and this browser.",
        );
      } else {
        setStatusMessage(
          msg
            ? `${msg} (Saved locally; server sync pending: ${errorMessage ?? "apply migration 025"})`
            : `Saved on this browser (server sync failed: ${errorMessage ?? "apply migration 025"}).`,
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEnableBrowserPermission = async () => {
    setStatusMessage("");
    const result = await requestBrowserNotificationPermission();
    setPermission(result);

    if (result === "granted") {
      await persistPrefs(
        { ...prefs, browserNotificationsEnabled: true },
        "Browser notifications enabled on this machine.",
      );
      dispatchBrowserNotification({
        title: "Payroll Desktop Notifications Active",
        body: "You will now receive important payroll, leave, and approval alerts on your computer.",
        tag: "payroll-notif-enabled",
      });
    } else if (result === "denied") {
      await persistPrefs(
        { ...prefs, browserNotificationsEnabled: false },
        "Permission blocked by browser. Allow notifications in site settings to enable.",
      );
    }
  };

  const handleToggleBrowserAlerts = async () => {
    if (!prefs.browserNotificationsEnabled) {
      if (permission !== "granted") {
        await handleEnableBrowserPermission();
        return;
      }
      await persistPrefs({ ...prefs, browserNotificationsEnabled: true });
      return;
    }

    await persistPrefs({ ...prefs, browserNotificationsEnabled: false });
  };

  const handleSendTest = () => {
    setStatusMessage("");
    const currentPerm = getBrowserNotificationPermission();
    setPermission(currentPerm);

    if (currentPerm !== "granted") {
      setStatusMessage(
        "Grant browser notification permission first before sending a test alert.",
      );
      return;
    }

    const ok = dispatchBrowserNotification({
      title: `${company?.name || "Payroll Assistant"} — Test Alert`,
      body: "Browser notifications are configured and working on this machine.",
      tag: `test-${Date.now()}`,
    });

    if (prefs.soundEnabled) {
      playSubtleNotificationTone();
    }

    setStatusMessage(
      ok
        ? "Test notification dispatched to your operating system."
        : "Unable to dispatch notification. Check your OS focus/do-not-disturb settings.",
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] pb-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text)]">
            Notification & Browser Alert Settings
          </h2>
        </div>

        {statusMessage && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-brand)]/30 bg-[var(--color-brand-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-brand)]">
            <CheckCircle2 size={12} />
            {statusMessage}
          </span>
        )}
      </div>

      {/* Browser Permission Card */}
      <div className="flex flex-col gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${
              permission === "granted"
                ? "bg-[var(--color-success)]/15 text-[var(--color-success)]"
                : permission === "denied"
                  ? "bg-[var(--color-danger)]/15 text-[var(--color-danger)]"
                  : "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
            }`}
          >
            {permission === "denied" || permission === "unsupported" ? (
              <BellOff size={18} />
            ) : (
              <Bell size={18} />
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-medium text-[var(--color-text)]">
                Desktop Browser Permission
              </h3>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                  permission === "granted"
                    ? "bg-[var(--color-success)]/15 text-[var(--color-success)]"
                    : permission === "denied"
                      ? "bg-[var(--color-danger)]/15 text-[var(--color-danger)]"
                      : "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]"
                }`}
              >
                {permission}
              </span>
            </div>

            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              {permission === "granted" &&
                "This browser is authorized to show native notifications on your screen."}
              {permission === "default" &&
                "Click Allow Browser Notifications so alerts appear even when working in another window."}
              {permission === "denied" &&
                "Notifications were blocked for this site. Click the lock/settings icon in your browser address bar, set Notifications to Allow, then reload."}
              {permission === "unsupported" &&
                "This browser or context does not support Web Desktop Notifications."}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {permission === "default" && (
            <Button
              type="button"
              onClick={() => void handleEnableBrowserPermission()}
              disabled={saving}
            >
              <Bell size={14} />
              Allow Notifications
            </Button>
          )}

          {permission === "granted" && (
            <Button
              type="button"
              variant="secondary"
              onClick={handleSendTest}
            >
              <Send size={13} />
              Send Test Alert
            </Button>
          )}

          {permission === "denied" && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-warning)]">
              <AlertTriangle size={14} />
              Blocked in browser settings
            </span>
          )}
        </div>
      </div>

      {/* Delivery Channels */}
      <div className="divide-y divide-[var(--color-border)] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)]">
        <ToggleRow
          title="Browser Desktop Notifications"
          checked={
            prefs.browserNotificationsEnabled && permission === "granted"
          }
          disabled={permission === "unsupported" || permission === "denied"}
          onChange={() => void handleToggleBrowserAlerts()}
        />

        <ToggleRow
          title="Only Show Browser Alerts When Tab Is Unfocused"
          checked={prefs.onlyWhenTabHidden}
          disabled={!prefs.browserNotificationsEnabled}
          onChange={() =>
            void persistPrefs({
              ...prefs,
              onlyWhenTabHidden: !prefs.onlyWhenTabHidden,
            })
          }
        />

        <ToggleRow
          title="In-App Live Alert Banner"
          checked={prefs.inAppToastEnabled}
          onChange={() =>
            void persistPrefs({
              ...prefs,
              inAppToastEnabled: !prefs.inAppToastEnabled,
            })
          }
        />

        <ToggleRow
          title="Audio Notification Chime"
          icon={<Volume2 size={14} className="text-[var(--color-text-muted)]" />}
          checked={prefs.soundEnabled}
          onChange={() =>
            void persistPrefs({
              ...prefs,
              soundEnabled: !prefs.soundEnabled,
            })
          }
        />
      </div>

      {/* Event Subscriptions */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium text-[var(--color-text)]">
              Alert Categories
            </h3>
            <p className="text-xs text-[var(--color-text-muted)]">
              Choose which operational events trigger live and browser alerts.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void persistPrefs({
                ...DEFAULT_NOTIFICATION_PREFERENCES,
                browserNotificationsEnabled: prefs.browserNotificationsEnabled,
              })
            }
            className="text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-brand)]"
          >
            Reset categories
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {CATEGORY_TOGGLES.map((cat) => {
            const active = prefs[cat.key];
            return (
              <label
                key={cat.key}
                className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3.5 transition-colors hover:border-[var(--color-border-strong)]"
              >
                <div>
                  <span className="block text-xs font-semibold text-[var(--color-text)]">
                    {cat.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-[var(--color-text-muted)]">
                    {cat.description}
                  </span>
                </div>

                <SwitchControl
                  checked={active}
                  onChange={() =>
                    void persistPrefs({
                      ...prefs,
                      [cat.key]: !active,
                    })
                  }
                />
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  checked,
  disabled,
  icon,
  onChange,
}: {
  title: string;
  checked: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
      <div>
        <div className="flex items-center gap-1.5">
          {icon}
          <span className="text-xs font-semibold text-[var(--color-text)]">
            {title}
          </span>
        </div>
      </div>

      <SwitchControl
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
    </div>
  );
}

function SwitchControl({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
        checked
          ? "border-[var(--color-brand)] bg-[var(--color-brand)]"
          : "border-[var(--color-border-strong)] bg-[var(--color-surface-hover)]"
      } disabled:cursor-not-allowed disabled:opacity-45`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-4" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}
