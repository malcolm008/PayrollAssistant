import {
  Bell,
  BookOpen,
  ExternalLink,
  LifeBuoy,
  Palette,
  Smartphone,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { buildHelpUrl } from "../../lib/supportConfig";
import AppInstallSection from "./AppInstallSection";
import HelpSection from "./HelpSection";
import NotificationSettingsSection from "./NotificationSettingsSection";
import SupportSection from "./SupportSection";
import ThemeSettingsSection from "./ThemeSettingsSection";

type SettingsTabId =
  | "appearance"
  | "notifications"
  | "install"
  | "support"
  | "help";

interface SettingsNavItem {
  id: SettingsTabId;
  label: string;
  description: string;
  icon: typeof Palette;
}

const SETTINGS_TABS: SettingsNavItem[] = [
  {
    id: "appearance",
    label: "Appearance",
    description: "Theme & interface",
    icon: Palette,
  },
  {
    id: "notifications",
    label: "Notifications",
    description: "Browser & live alerts",
    icon: Bell,
  },
  {
    id: "install",
    label: "App & Install",
    description: "Desktop & mobile icon",
    icon: Smartphone,
  },
  {
    id: "support",
    label: "Support",
    description: "Report an issue",
    icon: LifeBuoy,
  },
  {
    id: "help",
    label: "Help Center",
    description: "Guides & website",
    icon: BookOpen,
  },
];

function resolveTab(raw: string | null): SettingsTabId {
  if (
    raw === "appearance" ||
    raw === "notifications" ||
    raw === "install" ||
    raw === "support" ||
    raw === "help"
  ) {
    return raw;
  }
  return "appearance";
}

export default function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveTab(searchParams.get("tab"));

  const selectTab = (tab: SettingsTabId) => {
    setSearchParams({ tab }, { replace: true });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--color-text)]">
            Settings
          </h1>
        </div>

        <a
          href={buildHelpUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-brand)]/50 hover:text-[var(--color-text)]"
        >
          Help Website
          <ExternalLink size={12} />
        </a>
      </div>

      {/* Main Split Workspace */}
      <div className="grid gap-6 lg:grid-cols-[230px_1fr]">
        {/* Left Navigation Rail */}
        <nav
          aria-label="Settings sections"
          className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
        >
          {SETTINGS_TABS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex shrink-0 items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? "border-[var(--color-brand)]/50 bg-[var(--color-brand-soft)] text-[var(--color-text)]"
                    : "border-transparent bg-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-surface)] hover:text-[var(--color-text)]"
                }`}
              >
                <Icon
                  size={16}
                  className={
                    active
                      ? "text-[var(--color-brand)]"
                      : "text-[var(--color-text-muted)]"
                  }
                />
                <div>
                  <span className="block text-xs font-semibold">
                    {item.label}
                  </span>
                  <span className="hidden text-[11px] text-[var(--color-text-muted)] lg:block">
                    {item.description}
                  </span>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Active Settings Content Panel */}
        <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 sm:p-6">
          {activeTab === "appearance" && <ThemeSettingsSection />}
          {activeTab === "notifications" && <NotificationSettingsSection />}
          {activeTab === "install" && <AppInstallSection />}
          {activeTab === "support" && <SupportSection />}
          {activeTab === "help" && <HelpSection />}
        </section>
      </div>
    </div>
  );
}
