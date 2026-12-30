import {
  Banknote,
  Bell,
  Building2,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  Clock,
  Download,
  FileBarChart2,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ROLES } from "../../data/roles";
import { useAuth } from "../../hooks/useAuth";
import { useNotifications } from "../../hooks/useNotifications";
import { usePwa } from "../../hooks/usePwa";
import { getInitials } from "../../lib/utils";
import type {
  NotificationCategory,
  PendingReviewItem,
  SystemNotificationRecord,
} from "../../types/notification";
import { GlobalSearch } from "../dashboard/globalSearch";
import { LiveNotificationToast } from "./LiveNotificationToast";

interface TopBarProps {
  sidebarCollapsed: boolean;
  onOpenMobileMenu?: () => void;
}

export function TopBar({ sidebarCollapsed, onOpenMobileMenu }: TopBarProps) {
  const { user, company, isSuperAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const {
    canInstall,
    isInstalled,
    isOffline,
    updateAvailable,
    promptInstall,
    applyUpdate,
  } = usePwa();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<"review" | "activity">("review");
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const {
    notifications,
    pendingReviews,
    loading: notifLoading,
    unreadActivityCount,
    actionableReviewCount,
    totalBadgeCount,
    refresh: refreshNotifications,
    markRead,
    markAllRead,
    incoming,
    dismissIncoming,
  } = useNotifications((path) => navigate(path));


  const initials = getInitials(user?.name);
  const roleLabel = user ? ROLES[user.role]?.label ?? user.role : "";

  useEffect(() => {
    if (!menuOpen && !notifOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen, notifOpen]);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
      navigate("/company", { replace: true });
    } finally {
      setSigningOut(false);
      setMenuOpen(false);
    }
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-30 h-16 border-b border-[var(--color-border)] bg-[color-mix(in_srgb,var(--color-bg)_95%,transparent)] backdrop-blur-xl transition-all duration-300 md:h-[76px] ${
        sidebarCollapsed ? "md:left-[76px]" : "md:left-[250px]"
      }`}
    >
      <div className="flex h-full items-center justify-between px-4 md:px-8">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label="Open navigation menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-brand)] hover:text-[var(--color-brand)] md:hidden"
            >
              <Menu size={19} />
            </button>
          )}
          {/* Search */}
          <GlobalSearch />
        </div>

        {/* Right side */}
        <div className="ml-3 flex items-center gap-2 md:ml-6 md:gap-3">
          {isOffline && (
            <div
              title="You are currently offline"
              className="flex items-center gap-1.5 rounded-lg border border-[var(--color-warning)]/40 bg-[var(--color-warning-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-warning)]"
            >
              <WifiOff size={13} />
              <span className="hidden sm:inline">Offline</span>
            </div>
          )}

          {updateAvailable && (
            <button
              type="button"
              onClick={applyUpdate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-brand)]/40 bg-[var(--color-brand-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--color-brand)] transition-colors hover:bg-[var(--color-brand)] hover:text-[var(--color-bg)]"
            >
              <RefreshCw size={12} />
              <span className="hidden sm:inline">Update App</span>
            </button>
          )}

          {canInstall && !isInstalled && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              title="Install Payroll Assistant on this device"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-brand)]/40 bg-[var(--color-brand-soft)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--color-brand)] transition-colors hover:bg-[var(--color-brand)] hover:text-[var(--color-bg)]"
            >
              <Download size={13} />
              <span className="hidden sm:inline">Install App</span>
            </button>
          )}

          {/* Active company pill */}
          {company && (
            <div className="hidden items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 lg:flex">
              <Building2 size={14} className="text-[var(--color-brand)]" />
              <span className="max-w-[180px] truncate text-xs font-medium text-[var(--color-text-secondary)]">
                {company.name}
              </span>
            </div>
          )}

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                const next = !notifOpen;
                setNotifOpen(next);
                setMenuOpen(false);
                if (next) {
                  if (pendingReviews.length === 0 && notifications.length > 0) {
                    setNotifTab("activity");
                  }
                  void refreshNotifications();
                }
              }}
              aria-expanded={notifOpen}
              aria-label="Notifications"
              className={`relative flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
                notifOpen
                  ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
              }`}
            >
              <Bell size={19} strokeWidth={1.8} />

              {totalBadgeCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--color-brand)] px-1 text-[10px] font-bold text-white shadow-sm">
                  {totalBadgeCount > 99 ? "99+" : totalBadgeCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-[390px] max-w-[92vw] overflow-hidden rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
                <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--color-text)]">
                      Notifications | Approvals
                    </h3>
                  </div>

                  <div className="flex items-center gap-1">
                    {unreadActivityCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllRead()}
                        title="Mark all activity as read"
                        className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--color-brand)] transition-colors hover:bg-[var(--color-surface-hover)]"
                      >
                        <CheckCheck size={13} />
                        Read All
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void refreshNotifications()}
                      title="Refresh notifications"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                    >
                      <RefreshCw
                        size={13}
                        className={notifLoading ? "animate-spin" : ""}
                      />
                    </button>
                  </div>
                </div>

                {/* Tabs */}
                <div className="grid grid-cols-2 border-b border-[var(--color-border)] bg-[var(--color-surface-hover)] p-1">
                  <button
                    type="button"
                    onClick={() => setNotifTab("review")}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                      notifTab === "review"
                        ? "bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm"
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    <span>Review</span>
                    {pendingReviews.length > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          actionableReviewCount > 0
                            ? "bg-[var(--color-warning-soft)] text-[var(--color-warning)]"
                            : "bg-[var(--color-border)] text-[var(--color-text-secondary)]"
                        }`}
                      >
                        {pendingReviews.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifTab("activity")}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                      notifTab === "activity"
                        ? "bg-[var(--color-surface)] text-[var(--color-text)] shadow-sm"
                        : "text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    <span>Activity</span>
                    {unreadActivityCount > 0 && (
                      <span className="rounded-full bg-[var(--color-brand-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
                        {unreadActivityCount}
                      </span>
                    )}
                  </button>
                </div>

                <div className="max-h-[360px] overflow-y-auto divide-y divide-[var(--color-border)]">
                  {notifTab === "review" ? (
                    pendingReviews.length === 0 ? (
                      <div className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                        No pending requests require review right now.
                      </div>
                    ) : (
                      pendingReviews.map((item) => (
                        <PendingReviewRow
                          key={item.id}
                          item={item}
                          onSelect={() => {
                            setNotifOpen(false);
                            navigate(item.actionPath);
                          }}
                        />
                      ))
                    )
                  ) : notifications.length === 0 ? (
                    <div className="px-4 py-10 text-center text-xs text-[var(--color-text-muted)]">
                      No recorded activity notifications yet. Actions such as
                      payroll runs, approvals, leave requests, and report
                      exports will appear here.
                    </div>
                  ) : (
                    notifications.map((item) => (
                      <ActivityNotificationRow
                        key={item.id}
                        item={item}
                        onSelect={() => {
                          if (!item.read) void markRead(item.id);
                          setNotifOpen(false);
                          if (item.actionPath) navigate(item.actionPath);
                        }}
                      />
                    ))
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface-hover)]/60 px-4 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate("/settings?tab=notifications");
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand)]"
                  >
                    <Settings size={12} />
                    Notification settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      navigate("/settings?tab=support");
                    }}
                    className="text-[11px] font-medium text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text)]"
                  >
                    Report issue
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="h-7 w-px bg-[var(--color-border-strong)]" />

          {/* User menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-[var(--color-surface-hover)]"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--color-surface-hover)] text-[10px] font-bold text-[var(--color-brand)]">
                {initials}
              </div>

              <div className="hidden text-left md:block">
                <div className="text-xs font-semibold text-[var(--color-text)]">
                  {user?.name ?? "User"}
                </div>

                <div className="text-[10px] text-[var(--color-text-muted)]">
                  {roleLabel}
                </div>
              </div>

              <ChevronDown
                size={14}
                className={`hidden text-[var(--color-text-muted)] transition-transform duration-150 md:block ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl"
              >
                <div className="border-b border-[var(--color-border)] px-4 py-3">
                  <p className="truncate text-xs font-semibold text-[var(--color-text)]">
                    {user?.name}
                  </p>
                  <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                    {user?.email}
                  </p>
                  {company && (
                    <p className="mt-1.5 truncate text-[10px] font-medium uppercase tracking-wider text-[var(--color-brand)]">
                      {company.name}
                    </p>
                  )}
                </div>

                <div className="p-1.5">
                  {isSuperAdmin && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate("/owner");
                      }}
                      className="mb-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[var(--color-brand)] transition-colors hover:bg-[var(--color-brand-soft)]"
                    >
                      <ShieldCheck size={15} />
                      System Owner Console
                    </button>
                  )}

                  {!isInstalled && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        if (canInstall) {
                          void promptInstall();
                        } else {
                          navigate("/settings?tab=install");
                        }
                      }}
                      className="mb-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                    >
                      <Smartphone size={15} className="text-[var(--color-brand)]" />
                      Install Desktop / Mobile App
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--color-danger)] transition-colors hover:bg-[var(--color-danger)]/10 disabled:opacity-50"
                  >
                    <LogOut size={15} />
                    {signingOut ? "Signing out..." : "Sign Out"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <LiveNotificationToast notification={incoming} onDismiss={dismissIncoming} />
    </header>
  );
}

const CATEGORY_ICONS: Partial<Record<NotificationCategory, LucideIcon>> = {
  payroll: Banknote,
  leave: CalendarClock,
  advance: Wallet,
  increment: TrendingUp,
  employee: Users,
  attendance: Clock,
  report: FileBarChart2,
  settings: ShieldAlert,
};

function CategoryIcon({
  category,
  size = 15,
}: {
  category: NotificationCategory;
  size?: number;
}) {
  const Icon = CATEGORY_ICONS[category] ?? Bell;
  return <Icon size={size} />;
}

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString();
}

function PendingReviewRow({
  item,
  onSelect,
}: {
  item: PendingReviewItem;
  onSelect: () => void;
}) {
  const category: NotificationCategory =
    item.taskType === "leave"
      ? "leave"
      : item.taskType === "advance"
        ? "advance"
        : item.taskType === "increment"
          ? "increment"
          : "payroll";

  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--color-surface-hover)]"
    >
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-warning-soft)] text-[var(--color-warning)]">
        <CategoryIcon category={category} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            {item.categoryLabel}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              item.authorizedToApprove
                ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                : "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]"
            }`}
          >
            {item.authorizedToApprove ? "Review / Approve" : "Pending Manager"}
          </span>
        </div>
        <p className="mt-0.5 truncate text-xs font-semibold text-[var(--color-text)]">
          {item.title}
        </p>
        <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
          {item.subtitle}
        </p>
      </div>
    </button>
  );
}

function ActivityNotificationRow({
  item,
  onSelect,
}: {
  item: SystemNotificationRecord;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--color-surface-hover)] ${
        !item.read ? "bg-[var(--color-brand-soft)]/30" : ""
      }`}
    >

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-xs font-semibold text-[var(--color-text)]">
            {item.title}
          </p>
          <span className="shrink-0 text-[10px] text-[var(--color-text-muted)]">
            {formatRelativeTime(item.createdAt)}
          </span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--color-text-secondary)]">
          {item.message}
        </p>
        {item.actorName && (
          <p className="mt-1 text-[10px] text-[var(--color-text-muted)]">
            By {item.actorName}
          </p>
        )}
      </div>

      {!item.read && (
        <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--color-brand)]" />
      )}
    </button>
  );
}
