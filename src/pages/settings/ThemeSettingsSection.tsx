import { Check, Monitor, Moon, Sun } from "lucide-react";
import type { Theme } from "../../context/ThemeContext";
import { useTheme } from "../../hooks/useTheme";

interface ThemeCardOption {
  id: Theme;
  label: string;
  caption: string;
  icon: typeof Sun;
}

const THEME_OPTIONS: ThemeCardOption[] = [
  {
    id: "dark",
    label: "Dark",
    caption: "Low-glare charcoal surface with teal accents.",
    icon: Moon,
  },
  {
    id: "light",
    label: "Light",
    caption: "Crisp daylight workspace with high-contrast slate ink.",
    icon: Sun,
  },
  {
    id: "system",
    label: "Match System",
    caption: "Automatically follows your device appearance preference.",
    icon: Monitor,
  },
];

function ThemeWireframePreview({ mode }: { mode: Theme }) {
  if (mode === "system") {
    return (
      <div className="relative h-24 w-full overflow-hidden rounded-md border border-[var(--color-border-strong)]">
        {/* Left half: Dark */}
        <div className="absolute inset-y-0 left-0 w-1/2 bg-[#080b0b] p-2">
          <div className="flex h-full gap-1.5">
            <div className="w-5 rounded-sm bg-[#0c1010] border border-[#1e2626] p-1 space-y-1">
              <div className="h-1.5 w-full rounded-sm bg-[#2dd4bf]" />
              <div className="h-1 w-full rounded-sm bg-[#1e2626]" />
              <div className="h-1 w-3/4 rounded-sm bg-[#1e2626]" />
            </div>
            <div className="flex-1 space-y-1.5">
              <div className="h-2.5 w-full rounded-sm bg-[#111616] border border-[#1e2626]" />
              <div className="h-10 w-full rounded-sm bg-[#0c1010] border border-[#1e2626] p-1.5 space-y-1">
                <div className="h-1.5 w-4/5 rounded-sm bg-[#2dd4bf]/70" />
                <div className="h-1 w-full rounded-sm bg-[#1e2626]" />
              </div>
            </div>
          </div>
        </div>

        {/* Right half: Light */}
        <div className="absolute inset-y-0 right-0 w-1/2 bg-[#f2f5f5] p-2">
          <div className="flex h-full gap-1.5">
            <div className="w-5 rounded-sm bg-white border border-[#dfe6e5] p-1 space-y-1">
              <div className="h-1.5 w-full rounded-sm bg-[#0f8f85]" />
              <div className="h-1 w-full rounded-sm bg-[#dfe6e5]" />
              <div className="h-1 w-3/4 rounded-sm bg-[#dfe6e5]" />
            </div>
            <div className="flex-1 space-y-1.5">
              <div className="h-2.5 w-full rounded-sm bg-white border border-[#dfe6e5]" />
              <div className="h-10 w-full rounded-sm bg-white border border-[#dfe6e5] p-1.5 space-y-1">
                <div className="h-1.5 w-4/5 rounded-sm bg-[#0f8f85]/70" />
                <div className="h-1 w-full rounded-sm bg-[#dfe6e5]" />
              </div>
            </div>
          </div>
        </div>

        <div className="absolute inset-y-0 left-1/2 w-px bg-[var(--color-border-strong)]" />
      </div>
    );
  }

  const isDark = mode === "dark";
  const bg = isDark ? "#080b0b" : "#f2f5f5";
  const surface = isDark ? "#0c1010" : "#ffffff";
  const raised = isDark ? "#111616" : "#ffffff";
  const border = isDark ? "#1e2626" : "#dfe6e5";
  const brand = isDark ? "#2dd4bf" : "#0f8f85";
  const ink = isDark ? "#94a3a3" : "#4f5b5a";

  return (
    <div
      className="h-24 w-full overflow-hidden rounded-md border p-2.5"
      style={{ backgroundColor: bg, borderColor: border }}
    >
      <div className="flex h-full gap-2">
        {/* Mini sidebar */}
        <div
          className="flex w-9 flex-col gap-1.5 rounded-sm border p-1.5"
          style={{ backgroundColor: surface, borderColor: border }}
        >
          <div
            className="h-2 w-full rounded-sm"
            style={{ backgroundColor: brand }}
          />
          <div
            className="h-1.5 w-4/5 rounded-sm opacity-40"
            style={{ backgroundColor: ink }}
          />
          <div
            className="h-1.5 w-full rounded-sm opacity-30"
            style={{ backgroundColor: ink }}
          />
          <div
            className="mt-auto h-1.5 w-3/4 rounded-sm opacity-25"
            style={{ backgroundColor: ink }}
          />
        </div>

        {/* Mini workspace */}
        <div className="flex flex-1 flex-col gap-1.5">
          {/* Mini top bar */}
          <div
            className="flex h-3.5 items-center justify-between rounded-sm border px-1.5"
            style={{ backgroundColor: raised, borderColor: border }}
          >
            <div
              className="h-1.5 w-10 rounded-sm opacity-35"
              style={{ backgroundColor: ink }}
            />
            <div
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: brand }}
            />
          </div>

          {/* Mini table rows */}
          <div
            className="flex-1 rounded-sm border p-1.5 space-y-1.5"
            style={{ backgroundColor: surface, borderColor: border }}
          >
            <div className="flex items-center justify-between">
              <div
                className="h-1.5 w-14 rounded-sm"
                style={{ backgroundColor: brand, opacity: 0.8 }}
              />
              <div
                className="h-1.5 w-6 rounded-sm opacity-35"
                style={{ backgroundColor: ink }}
              />
            </div>
            <div
              className="h-1 w-full rounded-sm opacity-25"
              style={{ backgroundColor: ink }}
            />
            <div
              className="h-1 w-5/6 rounded-sm opacity-20"
              style={{ backgroundColor: ink }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ThemeSettingsSection() {
  const { theme, resolvedTheme, setTheme } = useTheme();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] pb-4">
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text)]">
            Appearance & Theme
          </h2>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)]">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-brand)]" />
          {theme === "system"
            ? `System (${resolvedTheme === "dark" ? "Dark" : "Light"})`
            : resolvedTheme === "dark"
              ? "Dark Mode"
              : "Light Mode"}
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon;
          const selected = theme === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setTheme(option.id)}
              aria-pressed={selected}
              className={`group flex flex-col rounded-lg border p-3 text-left transition-colors ${
                selected
                  ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]"
                  : "border-[var(--color-border)] bg-[var(--color-surface-raised)] hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-hover)]"
              }`}
            >
              <ThemeWireframePreview mode={option.id} />

              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Icon
                    size={14}
                    className={
                      selected
                        ? "text-[var(--color-brand)]"
                        : "text-[var(--color-text-muted)]"
                    }
                  />
                  <span className="text-sm font-medium text-[var(--color-text)]">
                    {option.label}
                  </span>
                </div>

                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
                    selected
                      ? "border-[var(--color-brand)] bg-[var(--color-brand)] text-[var(--color-text-disabled)]"
                      : "border-[var(--color-border-strong)] bg-transparent"
                  }`}
                >
                  {selected && <Check size={10} strokeWidth={3} />}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Ledger visual details */}
      <div className="grid gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 sm:grid-cols-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
            Active Accent
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="h-3.5 w-3.5 rounded-sm bg-[var(--color-brand)]" />
            <span className="font-mono text-xs text-[var(--color-text)]">
              {resolvedTheme === "dark" ? "#2DD4BF Teal" : "#0F8F85 Teal"}
            </span>
          </div>
        </div>

        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
            Interface Typography
          </p>
          <p className="mt-1.5 text-xs font-medium text-[var(--color-text)]">
            Hanken Grotesk & IBM Plex Mono
          </p>
        </div>

        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
            Financial Tables
          </p>
          <p className="mt-1.5 text-xs font-medium text-[var(--color-text)]">
            Tabular-numeral ledger alignment
          </p>
        </div>
      </div>
    </div>
  );
}
