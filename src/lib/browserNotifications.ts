import type { NotificationCategory } from "../types/notification";
import type {
  BrowserPermissionState,
  NotificationPreferences,
} from "../types/notificationSettings";

export function getBrowserNotificationPermission(): BrowserPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserPermissionState> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "granted") {
    return "granted";
  }
  const result = await Notification.requestPermission();
  return result;
}

export function shouldNotifyForCategory(
  category: NotificationCategory,
  prefs: NotificationPreferences,
): boolean {
  switch (category) {
    case "payroll":
      return prefs.notifyPayroll;
    case "leave":
      return prefs.notifyLeave;
    case "advance":
      return prefs.notifyAdvances;
    case "increment":
      return prefs.notifyIncrements;
    case "employee":
      return prefs.notifyEmployees;
    case "attendance":
      return prefs.notifyAttendance;
    case "report":
      return prefs.notifyReports;
    case "system":
    case "settings":
      return prefs.notifySupport;
    default:
      return true;
  }
}

export function dispatchBrowserNotification(options: {
  title: string;
  body: string;
  tag?: string;
  actionPath?: string;
  onNavigate?: (path: string) => void;
}): boolean {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  if (Notification.permission !== "granted") {
    return false;
  }

  try {
    const iconUrl = "/icons/android-chrome-192x192.png";
    const tag = options.tag ?? "payroll-system-notification";

    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      void navigator.serviceWorker.ready
        .then((registration) =>
          registration.showNotification(options.title, {
            body: options.body,
            icon: iconUrl,
            badge: iconUrl,
            tag,
            data: { actionPath: options.actionPath ?? "/dashboard" },
          }),
        )
        .catch(() => {
          // Ignore SW notification failure
        });
      return true;
    }

    const notification = new Notification(options.title, {
      body: options.body,
      icon: iconUrl,
      tag,
      silent: false,
    });

    notification.onclick = () => {
      window.focus();
      if (options.actionPath && options.onNavigate) {
        options.onNavigate(options.actionPath);
      }
      notification.close();
    };

    return true;
  } catch {
    return false;
  }
}

export function playSubtleNotificationTone(): void {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.09);

    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // Ignore autoplay restriction errors
  }
}
