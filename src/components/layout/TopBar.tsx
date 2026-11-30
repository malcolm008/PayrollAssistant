import { Bell, Building2, ChevronDown, LogOut, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ROLES } from "../../data/roles";
import { useAuth } from "../../hooks/useAuth";
import { getInitials } from "../../lib/utils";

interface TopBarProps {
  sidebarCollapsed: boolean;
}

export function TopBar({ sidebarCollapsed }: TopBarProps) {
  const { user, company, logout } = useAuth();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const initials = getInitials(user?.name);
  const roleLabel = user ? ROLES[user.role]?.label ?? user.role : "";

  useEffect(() => {
    if (!menuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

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
        {/* Search */}
        <div className="relative w-full max-w-md">
          <Search
            size={17}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
          />

          <input
            type="text"
            placeholder="Search..."
            className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] pl-10 pr-4 text-sm text-[var(--color-text)] outline-none transition-all placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand)]/60 focus:ring-1 focus:ring-[var(--color-brand)]/20"
          />
        </div>

        {/* Right side */}
        <div className="ml-3 flex items-center gap-2 md:ml-6 md:gap-3">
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
          <button
            className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-transparent text-[var(--color-text-secondary)] transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
            aria-label="Notifications"
          >
            <Bell size={19} strokeWidth={1.8} />

            <span className="absolute right-2.5 top-2 h-1.5 w-1.5 rounded-full bg-[var(--color-brand)]" />
          </button>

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
    </header>
  );
}
