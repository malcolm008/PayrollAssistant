import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../../hooks/useAuth";
import { useEmployees } from "../../hooks/useEmployees";
import { searchNavigation, type SearchResult } from "../../types/navigationIndex";

export function GlobalSearch() {
    const { user } = useAuth();
    const { employees } = useEmployees();
    const navigate = useNavigate();

    const [query, setQuery] = useState("");
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);

    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const results = useMemo(() => searchNavigation(query, user, employees), [query, user, employees]);

    useEffect(() => {
        const onKeyDown = (event: globalThis.KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                inputRef.current?.focus();
                setOpen(true);
            }
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    useEffect(() => {
        if (!open) return;
        const onMouseDown = (event: MouseEvent) => {
            if (!containerRef.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", onMouseDown);
        return () => document.removeEventListener("mousedown", onMouseDown);
    }, [open]);

    const go = (result: SearchResult) => {
        navigate(result.to);
        setQuery("");
        setOpen(false);
        inputRef.current?.blur();
    };

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActiveIndex((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((i) => Math.max(i - 1, 0));
        } else if (event.key === "Enter") {
            event.preventDefault();
            const target = results[activeIndex];
            if (target) go(target);
        } else if (event.key === "Escape") {
            setOpen(false);
            inputRef.current?.blur();
        }
    };

    const activeResult = open ? results[activeIndex] : undefined;

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <Search
        size={17}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
      />

      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="Search pages, tools and employees"
        aria-expanded={open}
        aria-controls="global-search-results"
        aria-autocomplete="list"
        aria-activedescendant={
          activeResult ? `search-option-${activeResult.id}` : undefined
        }
        value={query}
        placeholder="Search pages, tools, employees..."
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] pl-10 pr-14 text-sm text-[var(--color-text)] outline-none transition-all placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand)]/60 focus:ring-1 focus:ring-[var(--color-brand)]/20"
      />

      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-[var(--color-border-strong)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)] md:block">
        Ctrl K
      </kbd>

      {open && (
        <div
          id="global-search-results"
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[420px] overflow-y-auto rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] py-2 shadow-2xl"
        >
          {results.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-[var(--color-text-muted)]">
              No matches for &ldquo;{query.trim()}&rdquo;. Try a page name, a
              payroll step, a tool, or an employee name or number.
            </p>
          ) : (
            results.map((result, index) => {
              const showHeader =
                index === 0 || results[index - 1].group !== result.group;
              const isActive = index === activeIndex;

              return (
                <div key={result.id}>
                  {showHeader && (
                    <div className="px-4 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      {result.group}
                    </div>
                  )}

                  <button
                    id={`search-option-${result.id}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => go(result)}
                    className={`flex w-full items-center gap-3 px-4 py-2 text-left transition-colors ${
                      isActive
                        ? "bg-[var(--color-surface-hover)]"
                        : "hover:bg-[var(--color-surface-hover)]"
                    }`}
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
                      <result.icon size={15} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--color-text)]">
                        {result.label}
                      </p>
                      {result.sublabel && (
                        <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                          {result.sublabel}
                        </p>
                      )}
                    </div>
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}