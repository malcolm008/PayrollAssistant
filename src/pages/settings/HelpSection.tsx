import {
  ArrowUpRight,
  BookOpen,
  ExternalLink,
  Search,
} from "lucide-react";
import {
  buildHelpUrl,
  HELP_TOPICS,
} from "../../lib/supportConfig";

export default function HelpSection() {
  const mainHelpUrl = buildHelpUrl();

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--color-border)] pb-4">
        <h2 className="text-base font-semibold text-[var(--color-text)]">
          Help Center & Documentation
        </h2>
      </div>

      {/* Primary Redirect Card */}
      <div className="flex flex-col gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
            <BookOpen size={19} />
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[var(--color-text)]">
              Payroll Assistant Online Help Site
            </h3>
          </div>
        </div>

        <a
          href={mainHelpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-[4px] bg-[var(--color-brand)] px-4 text-xs font-semibold text-[var(--color-text-disabled)] transition-colors hover:bg-[var(--color-brand-hover)]"
        >
          Open Help Website
          <ExternalLink size={14} />
        </a>
      </div>

      {/* Quick Topic Deep Links */}
      <div>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Quick Documentation Topics
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {HELP_TOPICS.map((topic) => (
            <a
              key={topic.id}
              href={buildHelpUrl(topic.path)}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-start justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 transition-colors hover:border-[var(--color-brand)]/50 hover:bg-[var(--color-surface-hover)]"
            >
              <div>
                <h4 className="text-xs font-semibold text-[var(--color-text)] group-hover:text-[var(--color-brand)]">
                  {topic.title}
                </h4>
              </div>
              <ArrowUpRight
                size={15}
                className="mt-0.5 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--color-brand)]"
              />
            </a>
          ))}
        </div>
      </div>

      {/* Workspace Tip */}
      <div className="flex items-start gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <Search size={15} className="mt-0.5 shrink-0 text-[var(--color-brand)]" />
        <p className="text-xs text-[var(--color-text-secondary)]">
          Tip: You can also use the global search bar at the top of any screen
          to jump straight to payroll variables, income tax bands, approving
          managers, leave settings, or reports.
        </p>
      </div>
    </div>
  );
}
