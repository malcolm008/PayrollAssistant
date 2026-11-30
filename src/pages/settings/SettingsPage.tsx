import { useState } from "react";
import {
  ChevronDown,
  Moon,
  Sun,
  Check,

} from "lucide-react";
import { useTheme } from "../../hooks/useTheme";

type ThemeOption = {
  id: "dark" | "light";
  name: string;
  description: string;
  icon: typeof Sun;
};

const themeOptions: ThemeOption[] = [
  {
    id: "dark",
    name: "Dark",
    description:
      "The default Payroll Assistant dark interface.",
    icon: Moon,
  },
  {
    id: "light",
    name: "Light",
    description:
      "A clean light interface with gold Accent.",
    icon: Sun,
  },
];

type SectionKey = "appearance" | "company" | "payroll" | "banking" ;

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
 
  const [expandedSections, setExpandedSections] = useState<
    Record<SectionKey, boolean>
  >({
    appearance: true,
    company: true,
    payroll: true,
    banking: true,
  });

  const toggleSection = (key: SectionKey) => {
    setExpandedSections((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <div>
        <h1 className="text-2xl font-semibold text-[var(--color-text)]">
          Settings
        </h1>
      </div>

      {/* APPEARANCE */}
      <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
        <button
          type="button"
          onClick={() => toggleSection("appearance")}
          className="flex w-full items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] px-6 py-5 text-left transition-colors hover:bg-[var(--color-surface-hover)]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
              <Sun size={20} />
            </div>

            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Section
              </span>
              <h2 className="text-base font-semibold text-[var(--color-text)]">
                Appearance
              </h2>
            </div>
          </div>

          <ChevronDown
            size={19}
            className={`shrink-0 text-[var(--color-text-muted)] transition-transform ${
              expandedSections.appearance ? "rotate-180" : ""
            }`}
          />
        </button>

        {expandedSections.appearance && (
          <div className="p-6">
            <div className="mb-4">
              <h3 className="text-sm font-medium text-[var(--color-text)]">
                Theme
              </h3>

              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                Choose the interface theme you want to use.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {themeOptions.map((option) => {
                const Icon = option.icon;
                const selected = theme === option.id;

                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setTheme(option.id)}
                    className={`relative rounded-xl border p-5 text-left transition-all ${
                      selected
                        ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]"
                        : "border-[var(--color-border)] bg-[var(--color-surface-raised)] hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-hover)]"
                    }`}
                  >
                    {selected && (
                      <div className="absolute right-4 top-4 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-brand)] text-[var(--color-bg)]">
                        <Check size={13} strokeWidth={3} />
                      </div>
                    )}

                    <div
                      className={`mb-4 flex h-10 w-10 items-center justify-center rounded-lg ${
                        selected
                          ? "bg-[var(--color-brand)] text-[var(--color-bg)]"
                          : "bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)]"
                      }`}
                    >
                      <Icon size={18} />
                    </div>

                    <h4 className="font-medium text-[var(--color-text)]">
                      {option.name}
                    </h4>

                    <p className="mt-1 pr-6 text-xs leading-5 text-[var(--color-text-secondary)]">
                      {option.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
