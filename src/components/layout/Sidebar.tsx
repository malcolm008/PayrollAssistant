import { useEffect, useState } from "react";
import {
  BarChart3,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LayoutDashboard,
  Settings,
  UsersRound,
  UserMinus,
  History,
  ClipboardList,
  Receipt,
  UserPlus,
  ChevronDown,
  HandCoins,
  CreditCardIcon,
  CircleDollarSign,
  Landmark,
  ReceiptText,
  LogOut,
  X,
  LayoutGrid,
} from "lucide-react";

import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ROLES } from "../../data/roles";
import { useAuth } from "../../hooks/useAuth";
import { getInitials } from "../../lib/utils";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

const payrollChildren = [
  {
    label: "Payroll Input",
    path: "/payroll/input",
    icon: ClipboardList,
  },
  {
    label: "Payroll Registration",
    path: "/payroll/registration",
    icon: UserPlus,
  },
  {
    label: "Payroll Register",
    path: "/payroll/register",
    icon: Receipt,
  },
  {
    label: "Payslips",
    path: "/payroll/payslips",
    icon: ReceiptText,
  },
  {
    label: "Payroll History",
    path: "/payroll/history",
    icon: History,
  },
];

const navigation = [
  {
    label: "Dashboard",
    path: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Employees",
    path: "/employees",
    icon: UsersRound,
  },
  {
    label: "Attendance",
    path: "/attendance",
    icon: CalendarClock,
  },
  {
    label: "Payroll",
    path: "/payroll",
    icon: CircleDollarSign,
    children: payrollChildren,
  },
  {
    label: "Advances",
    path: "/advances",
    icon: CreditCardIcon,
  },
  {
    label: "Loans",
    path: "/loans",
    icon: Landmark,
  },
  {
    label: "Reports",
    path: "/reports",
    icon: BarChart3,
  },
  {
    label: "Terminations",
    path: "/terminations",
    icon: UserMinus,
  },
];

const mobileOverflowItems = [
  { label: "Advances", path: "/advances", icon: CreditCardIcon },
  { label: "Loans", path: "/loans", icon: Landmark },
  { label: "Reports", path: "/reports", icon: BarChart3 },
  { label: "Terminations", path: "/terminations", icon: UserMinus },
  { label: "Settings", path: "/settings", icon: Settings },
];

export function Sidebar({
  collapsed,
  onToggle,
  mobileOpen = false,
  onMobileClose,
}: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const isPayrollRoute = location.pathname.startsWith("/payroll");
  const isOverflowRoute = mobileOverflowItems.some((item) =>
    location.pathname.startsWith(item.path),
  );
  const [payrollExpanded, setPayrollExpanded] = useState(isPayrollRoute);
  const [popoverState, setPopoverState] = useState<{
    menu: "payroll" | "more";
    path: string;
  } | null>(null);
  const mobileMenuPopover =
    popoverState && popoverState.path === location.pathname
      ? popoverState.menu
      : null;
  const isPayrollActive = isPayrollRoute;

  const initials = getInitials(user?.name);
  const roleLabel = user ? ROLES[user.role]?.label ?? user.role : "";

  const handleSignOut = async () => {
    onMobileClose?.();
    setPopoverState(null);
    await logout();
    navigate("/company", { replace: true });
  };

  useEffect(() => {
    if (!mobileOpen && !mobileMenuPopover) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPopoverState(null);
        onMobileClose?.();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [mobileOpen, mobileMenuPopover, onMobileClose]);

  const renderNavLinks = (isMobileDrawer = false) => (
    <>
      <div className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--color-text-muted)]">
        {(isMobileDrawer || !collapsed) && "Workspace"}
      </div>

      <div className="space-y-1">
        {navigation.map((item) => {
          const Icon = item.icon;

          if ("children" in item && item.children) {
            return (
              <div key={item.label}>
                <button
                  type="button"
                  title={!isMobileDrawer && collapsed ? item.label : undefined}
                  onClick={() => setPayrollExpanded((expanded) => !expanded)}
                  aria-expanded={payrollExpanded}
                  aria-label={
                    payrollExpanded
                      ? "Collapse Payroll submenu"
                      : "Expand Payroll submenu"
                  }
                  className={`group relative flex w-full min-w-0 items-center rounded-lg px-3 py-3 text-sm transition-all duration-200 ${
                    isPayrollActive
                      ? "bg-[var(--color-surface-hover)] text-[var(--color-text)]"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                  }`}
                >
                  {isPayrollActive && (
                    <span className="absolute left-0 h-6 w-[3px] rounded-r-full bg-[var(--color-brand)]" />
                  )}

                  <Icon
                    size={19}
                    strokeWidth={isPayrollActive ? 2.2 : 1.8}
                    className={`shrink-0 ${
                      isPayrollActive
                        ? "text-[var(--color-brand)]"
                        : "text-[var(--color-text-muted)] group-hover:text-[var(--color-brand)]"
                    }`}
                  />

                  {(isMobileDrawer || !collapsed) && (
                    <>
                      <span className="ml-3 flex-1 whitespace-nowrap text-left">
                        {item.label}
                      </span>
                      <ChevronDown
                        size={15}
                        className={`transition-transform duration-200 ${
                          payrollExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </>
                  )}
                </button>

                {(isMobileDrawer || !collapsed) && payrollExpanded && (
                  <div className="ml-5 mt-1 space-y-1 border-l border-[var(--color-border-strong)] pl-3">
                    {item.children.map((child) => {
                      const ChildIcon = child.icon;

                      return (
                        <NavLink
                          key={child.path}
                          to={child.path}
                          onClick={isMobileDrawer ? onMobileClose : undefined}
                          className={({ isActive }) =>
                            `group flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs transition-all duration-200 ${
                              isActive
                                ? "bg-[var(--color-brand-soft)] font-semibold text-[var(--color-brand)]"
                                : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                            }`
                          }
                        >
                          <ChildIcon size={15} className="shrink-0" />
                          <span>{child.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          return (
            <NavLink
              key={item.label}
              to={item.path}
              onClick={isMobileDrawer ? onMobileClose : undefined}
              className={({ isActive }) =>
                `group relative flex w-full items-center rounded-lg px-3 py-3 text-sm transition-all duration-200 ${
                  isActive
                    ? "bg-[var(--color-surface-hover)] text-[var(--color-text)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute left-0 h-6 w-[3px] rounded-r-full bg-[var(--color-brand)]" />
                  )}

                  <Icon
                    size={19}
                    strokeWidth={isActive ? 2.2 : 1.8}
                    className={`shrink-0 ${
                      isActive
                        ? "text-[var(--color-brand)]"
                        : "text-[var(--color-text-muted)] group-hover:text-[var(--color-brand)]"
                    }`}
                  />

                  {(isMobileDrawer || !collapsed) && (
                    <span className="ml-3 whitespace-nowrap">{item.label}</span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </div>

      {/* System */}
      <div className="mt-8">
        <div className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--color-text-muted)]">
          {(isMobileDrawer || !collapsed) && "System"}
        </div>

        <NavLink
          to="/settings"
          onClick={isMobileDrawer ? onMobileClose : undefined}
          className={({ isActive }) =>
            `group relative flex w-full items-center rounded-lg px-3 py-3 text-sm transition-all duration-200 ${
              isActive
                ? "bg-[var(--color-surface-hover)] text-[var(--color-text)]"
                : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <span className="absolute left-0 h-6 w-[3px] rounded-r-full bg-[var(--color-brand)]" />
              )}

              <Settings
                size={19}
                strokeWidth={isActive ? 2.2 : 1.8}
                className={`shrink-0 ${
                  isActive
                    ? "text-[var(--color-brand)]"
                    : "text-[var(--color-text-muted)] group-hover:text-[var(--color-brand)]"
                }`}
              />

              {(isMobileDrawer || !collapsed) && (
                <span className="ml-3 whitespace-nowrap">Settings</span>
              )}
            </>
          )}
        </NavLink>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop / tablet sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-[var(--color-border-strong)] bg-[var(--color-surface)] transition-all duration-300 md:flex ${
          collapsed ? "w-[76px]" : "w-[250px]"
        }`}
      >
        {/* Brand */}
        <div className="flex h-[76px] items-center border-b border-[var(--color-border)] px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand)] text-[var(--color-bg)] shadow-[0_0_20px_rgba(212,175,55,0.15)]">
              <HandCoins size={19} strokeWidth={2.5} />
            </div>

            {!collapsed && (
              <div className="overflow-hidden">
                <div className="whitespace-nowrap text-sm font-bold tracking-[0.18em] text-[var(--color-text)]">
                  PAYROLL
                </div>

                <div className="whitespace-nowrap text-[10px] font-medium tracking-[0.3em] text-[var(--color-brand)]">
                  ASSISTANT
                </div>
              </div>
            )}
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-6">
          {renderNavLinks(false)}
        </nav>

        {/* User */}
        <div className="border-t border-[var(--color-border)] p-3">
          <div
            className={`flex items-center rounded-lg bg-[var(--color-surface-raised)] ${
              collapsed ? "justify-center p-2" : "gap-3 p-3"
            }`}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-brand)]">
              {initials}
            </div>

            {!collapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[var(--color-text)]">
                    {user?.name ?? "User"}
                  </div>

                  <div className="truncate text-[11px] text-[var(--color-text-muted)]">
                    {roleLabel}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Sign out"
                  aria-label="Sign out"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-danger)]/10 hover:text-[var(--color-danger)]"
                >
                  <LogOut size={15} />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Collapse button */}
        <button
          onClick={onToggle}
          className="absolute -right-3 top-[68px] flex h-6 w-6 items-center justify-center rounded-full border border-[var(--color-border-strong)] bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-brand)] hover:text-[var(--color-brand)]"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>
      </aside>

      {/* Mobile slide-over drawer (mirrors desktop sidebar + expandable dropdowns) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onMobileClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          />

          <aside className="relative z-10 flex h-full w-[280px] max-w-[84vw] flex-col border-r border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-[var(--color-border)] px-5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand)] text-[var(--color-bg)]">
                  <HandCoins size={19} strokeWidth={2.5} />
                </div>
                <div>
                  <div className="whitespace-nowrap text-sm font-bold tracking-[0.18em] text-[var(--color-text)]">
                    PAYROLL
                  </div>
                  <div className="whitespace-nowrap text-[10px] font-medium tracking-[0.3em] text-[var(--color-brand)]">
                    ASSISTANT
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onMobileClose}
                aria-label="Close navigation"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
              >
                <X size={18} />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-5">
              {renderNavLinks(true)}
            </nav>

            <div className="border-t border-[var(--color-border)] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <div className="flex items-center gap-3 rounded-lg bg-[var(--color-surface-raised)] p-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-brand)]">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[var(--color-text)]">
                    {user?.name ?? "User"}
                  </div>
                  <div className="truncate text-[11px] text-[var(--color-text-muted)]">
                    {roleLabel}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Sign out"
                  aria-label="Sign out"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-danger)]/10 hover:text-[var(--color-danger)]"
                >
                  <LogOut size={15} />
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile bottom bar floating dropdown backdrop + sheet */}
      {mobileMenuPopover && (
        <>
          <button
            type="button"
            aria-label="Dismiss mobile submenu"
            onClick={() => setPopoverState(null)}
            className="fixed inset-0 z-30 bg-black/40 md:hidden"
          />

          <div
            role="menu"
            className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-2 shadow-2xl md:hidden"
          >
            <div className="flex items-center justify-between border-b border-[var(--color-border)] px-3 py-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                {mobileMenuPopover === "payroll"
                  ? "Payroll Modules"
                  : "More Modules"}
              </span>
              <button
                type="button"
                onClick={() => setPopoverState(null)}
                className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                aria-label="Close menu"
              >
                <X size={14} />
              </button>
            </div>

            <div className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2">
              {(mobileMenuPopover === "payroll"
                ? payrollChildren
                : mobileOverflowItems
              ).map((entry) => {
                const EntryIcon = entry.icon;
                return (
                  <NavLink
                    key={entry.path}
                    to={entry.path}
                    onClick={() => setPopoverState(null)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                        isActive
                          ? "bg-[var(--color-brand-soft)] font-semibold text-[var(--color-brand)]"
                          : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                      }`
                    }
                  >
                    <EntryIcon size={17} className="shrink-0" />
                    <span>{entry.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-stretch border-t border-[var(--color-border-strong)] bg-[var(--color-surface)] pb-[env(safe-area-inset-bottom)] md:hidden">
        {[
          { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
          { label: "Employees", path: "/employees", icon: UsersRound },
          { label: "Attendance", path: "/attendance", icon: CalendarClock },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setPopoverState(null)}
              className="relative flex flex-1 flex-col items-center justify-center gap-0.5 px-1"
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-[var(--color-brand)]" />
                  )}
                  <Icon
                    size={19}
                    strokeWidth={isActive ? 2.2 : 1.8}
                    className={
                      isActive
                        ? "text-[var(--color-brand)]"
                        : "text-[var(--color-text-muted)]"
                    }
                  />
                  <span
                    className={`text-[10px] font-medium ${
                      isActive
                        ? "text-[var(--color-brand)]"
                        : "text-[var(--color-text-muted)]"
                    }`}
                  >
                    {item.label}
                  </span>
                </>
              )}
            </NavLink>
          );
        })}

        {/* Expandable Payroll dropdown trigger on mobile */}
        <button
          type="button"
          onClick={() =>
            setPopoverState((prev) =>
              prev && prev.menu === "payroll" && prev.path === location.pathname
                ? null
                : { menu: "payroll", path: location.pathname },
            )
          }
          aria-expanded={mobileMenuPopover === "payroll"}
          className="relative flex flex-1 flex-col items-center justify-center gap-0.5 px-1"
        >
          {(isPayrollActive || mobileMenuPopover === "payroll") && (
            <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-[var(--color-brand)]" />
          )}
          <div className="relative flex items-center">
            <CircleDollarSign
              size={19}
              strokeWidth={isPayrollActive ? 2.2 : 1.8}
              className={
                isPayrollActive || mobileMenuPopover === "payroll"
                  ? "text-[var(--color-brand)]"
                  : "text-[var(--color-text-muted)]"
              }
            />
            <ChevronUp
              size={11}
              className={`ml-0.5 transition-transform duration-150 ${
                mobileMenuPopover === "payroll"
                  ? "rotate-180 text-[var(--color-brand)]"
                  : "text-[var(--color-text-muted)]"
              }`}
            />
          </div>
          <span
            className={`text-[10px] font-medium ${
              isPayrollActive || mobileMenuPopover === "payroll"
                ? "text-[var(--color-brand)]"
                : "text-[var(--color-text-muted)]"
            }`}
          >
            Payroll
          </span>
        </button>

        {/* More modules dropdown trigger on mobile */}
        <button
          type="button"
          onClick={() =>
            setPopoverState((prev) =>
              prev && prev.menu === "more" && prev.path === location.pathname
                ? null
                : { menu: "more", path: location.pathname },
            )
          }
          aria-expanded={mobileMenuPopover === "more"}
          className="relative flex flex-1 flex-col items-center justify-center gap-0.5 px-1"
        >
          {(isOverflowRoute || mobileMenuPopover === "more") && (
            <span className="absolute top-0 h-[3px] w-8 rounded-b-full bg-[var(--color-brand)]" />
          )}
          <LayoutGrid
            size={19}
            strokeWidth={isOverflowRoute ? 2.2 : 1.8}
            className={
              isOverflowRoute || mobileMenuPopover === "more"
                ? "text-[var(--color-brand)]"
                : "text-[var(--color-text-muted)]"
            }
          />
          <span
            className={`text-[10px] font-medium ${
              isOverflowRoute || mobileMenuPopover === "more"
                ? "text-[var(--color-brand)]"
                : "text-[var(--color-text-muted)]"
            }`}
          >
            More
          </span>
        </button>
      </nav>
    </>
  );
}