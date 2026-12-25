import {
  CheckCircle2,
  Download,
  Laptop,
  RefreshCw,
  Share,
  Smartphone,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { usePwa } from "../../hooks/usePwa";

export default function AppInstallSection() {
  const {
    canInstall,
    isInstalled,
    isOffline,
    platform,
    updateAvailable,
    promptInstall,
    applyUpdate,
  } = usePwa();

  const [installFeedback, setInstallFeedback] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  const handleInstall = async () => {
    setInstalling(true);
    setInstallFeedback(null);
    try {
      const outcome = await promptInstall();
      if (outcome === "accepted") {
        setInstallFeedback(
          "Payroll Assistant has been installed. You can now launch it directly from your desktop or home screen.",
        );
      } else if (outcome === "dismissed") {
        setInstallFeedback("Installation was dismissed. You can install anytime from here.");
      } else {
        setInstallFeedback(
          "Automatic prompt is not active right now. Use your browser menu to install or add to home screen.",
        );
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--color-border)] pb-4">
        <h2 className="text-base font-semibold text-[var(--color-text)]">
          Desktop &amp; Mobile App
        </h2>
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          Install Payroll Assistant as a standalone app so your team can open it
          from their desktop, taskbar, or phone home screen without browser tabs
          or address bars.
        </p>
      </div>

      {/* Current Runtime & Connection Status */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--color-text-muted)]">
              App Mode
            </span>
            {isInstalled ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-success-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-success)]">
                <CheckCircle2 size={12} />
                Standalone App
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-brand)]">
                Browser Tab
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
            {isInstalled
              ? "You are running Payroll Assistant in its dedicated app window."
              : "Install once to launch directly from your device icon bar."}
          </p>
        </div>

        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--color-text-muted)]">
              Connection &amp; Sync
            </span>
            {isOffline ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-warning-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-warning)]">
                <WifiOff size={12} />
                Offline
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-success-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-success)]">
                <Wifi size={12} />
                Connected
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-[var(--color-text-secondary)]">
            {isOffline
              ? "Network unavailable. Live payroll and database syncing will resume automatically once back online."
              : "Live sync and background app caching are active."}
          </p>
        </div>
      </div>

      {/* App Update Notice */}
      {updateAvailable && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--color-brand)]/40 bg-[var(--color-brand-soft)] px-4 py-3">
          <div>
            <p className="text-xs font-semibold text-[var(--color-text)]">
              A newer version of Payroll Assistant is ready
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
              Reload now to apply the latest updates without losing your saved data.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={applyUpdate}
            className="gap-1.5"
          >
            <RefreshCw size={14} />
            Update &amp; Reload
          </Button>
        </div>
      )}

      {/* Primary Install Action */}
      {!isInstalled && (
        <div className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <img
                src="/icons/android-chrome-192x192.png"
                alt="Payroll Assistant app icon"
                className="h-12 w-12 shrink-0 rounded-xl border border-[var(--color-border-strong)] bg-white object-contain"
              />
              <div>
                <h3 className="text-sm font-semibold text-[var(--color-text)]">
                  Payroll Assistant
                </h3>
                <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                  Dedicated window, quick launch shortcuts, and native push alert icons.
                </p>
              </div>
            </div>

            {canInstall && (
              <Button
                type="button"
                variant="primary"
                disabled={installing}
                onClick={() => void handleInstall()}
                className="gap-2"
              >
                <Download size={14} />
                {installing ? "Opening Prompt..." : "Install App"}
              </Button>
            )}
          </div>

          {installFeedback && (
            <p className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-text-secondary)]">
              {installFeedback}
            </p>
          )}
        </div>
      )}

      {/* Device Instructions */}
      <div className="grid gap-3 md:grid-cols-3">
        <div
          className={`rounded-lg border p-4 ${
            platform === "desktop"
              ? "border-[var(--color-brand)]/40 bg-[var(--color-surface-raised)]"
              : "border-[var(--color-border)] bg-[var(--color-surface-raised)]/60"
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text)]">
            <Laptop size={15} className="text-[var(--color-brand)]" />
            Windows / Mac Desktop
          </div>
          <ol className="mt-2.5 space-y-1.5 text-[11px] text-[var(--color-text-secondary)]">
            <li>1. Open this app in Chrome or Microsoft Edge.</li>
            <li>
              2. Click <strong>Install App</strong> above, or click the install
              icon on the right side of the browser address bar.
            </li>
            <li>3. Pin to Taskbar or Dock for one-click access.</li>
          </ol>
        </div>

        <div
          className={`rounded-lg border p-4 ${
            platform === "android"
              ? "border-[var(--color-brand)]/40 bg-[var(--color-surface-raised)]"
              : "border-[var(--color-border)] bg-[var(--color-surface-raised)]/60"
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text)]">
            <Smartphone size={15} className="text-[var(--color-brand)]" />
            Android Phone / Tablet
          </div>
          <ol className="mt-2.5 space-y-1.5 text-[11px] text-[var(--color-text-secondary)]">
            <li>1. Open in Google Chrome or Edge.</li>
            <li>
              2. Tap <strong>Install App</strong> above, or tap the browser
              menu (⋮) and choose <strong>Install app</strong>.
            </li>
            <li>3. Launch anytime from your app drawer or home screen.</li>
          </ol>
        </div>

        <div
          className={`rounded-lg border p-4 ${
            platform === "ios"
              ? "border-[var(--color-brand)]/40 bg-[var(--color-surface-raised)]"
              : "border-[var(--color-border)] bg-[var(--color-surface-raised)]/60"
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text)]">
            <Share size={15} className="text-[var(--color-brand)]" />
            iPhone / iPad (Safari)
          </div>
          <ol className="mt-2.5 space-y-1.5 text-[11px] text-[var(--color-text-secondary)]">
            <li>1. Open in Apple Safari (required on iOS).</li>
            <li>
              2. Tap the <strong>Share</strong> button at the bottom or top bar.
            </li>
            <li>
              3. Scroll and tap <strong>Add to Home Screen</strong>, then tap{" "}
              <strong>Add</strong>.
            </li>
          </ol>
        </div>
      </div>
    </div>
  );
}
