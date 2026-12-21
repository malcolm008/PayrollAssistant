import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  LifeBuoy,
  Mail,
  Phone,
  Send,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { useAuth } from "../../hooks/useAuth";
import { SUPPORT_CONTACT } from "../../lib/supportConfig";
import {
  createSupportTicket,
  fetchSupportTickets,
  notifySupportDesk,
  updateSupportTicketStatus,
} from "../../services/support";
import type {
  SupportCategory,
  SupportPriority,
  SupportTicket,
} from "../../types/support";

const CATEGORY_OPTIONS: Array<{ value: SupportCategory; label: string }> = [
  { value: "bug", label: "System Bug / Technical Error" },
  { value: "payroll_query", label: "Payroll Calculation / Tax Query" },
  { value: "account_access", label: "User Access / Permissions" },
  { value: "billing", label: "Billing & Account Plan" },
  { value: "feature_request", label: "Feature Request" },
  { value: "other", label: "General Support" },
];

const PRIORITY_OPTIONS: Array<{ value: SupportPriority; label: string }> = [
  { value: "low", label: "Low — General question" },
  { value: "normal", label: "Normal — Standard issue" },
  { value: "high", label: "High — Workflow impacted" },
  { value: "urgent", label: "Urgent — Payroll run blocked" },
];

export default function SupportSection() {
  const { user, company } = useAuth();
  const companyId = company?.id ?? user?.companyId ?? "";

  const [category, setCategory] = useState<SupportCategory>("bug");
  const [priority, setPriority] = useState<SupportPriority>("normal");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [contactEmail, setContactEmail] = useState(() => user?.email ?? "");
  const [contactPhone, setContactPhone] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submittedTicket, setSubmittedTicket] = useState<SupportTicket | null>(
    null,
  );
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const [deliveryNote, setDeliveryNote] = useState("");

  useEffect(() => {
    if (!companyId) return;
    let active = true;
    void fetchSupportTickets(companyId).then((rows) => {
      if (active) setTickets(rows);
    });
    return () => {
      active = false;
    };
  }, [companyId]);

  const buildDiagnosticsSummary = () => {
    if (!includeDiagnostics || typeof window === "undefined") return "";
    return [
      `Company: ${company?.name || companyId}`,
      `Role: ${user?.role || "unknown"}`,
      `Screen: ${window.innerWidth}x${window.innerHeight}`,
      `Browser: ${navigator.userAgent}`,
    ].join(" | ");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || submitting) return;
    setError("");
    setDeliveryNote("");
    setSubmitting(true);

    try {
      const { ticket, savedRemotely } = await createSupportTicket({
        companyId,
        userId: user?.id,
        submittedByName: user?.name || user?.email || "Client User",
        category,
        priority,
        subject,
        description,
        contactEmail: contactEmail || user?.email || "",
        contactPhone,
        pageContext: buildDiagnosticsSummary(),
      });

      setSubmittedTicket(ticket);
      setSubject("");
      setDescription("");

      if (savedRemotely) {
        setDeliveryNote("Sending to the support desk...");
        const delivery = await notifySupportDesk(ticket, savedRemotely);
        setDeliveryNote(
          delivery.sent
            ? "Your request was emailed to the support desk."
            : `Your request was saved, but the email did not go through (${delivery.error ?? "unknown error"}). Use Email Directly below.`,
        );
        setTickets(await fetchSupportTickets(companyId));
      } else {
        setDeliveryNote(
          "Saved on this device only. Use Email Directly below to reach the support desk.",
        );
        setTickets((prev) => [ticket, ...prev]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit your support request.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_CONTACT.email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const buildMailtoHref = (ticket?: SupportTicket | null) => {
    const sub = ticket
      ? `[${ticket.ticketCode}] ${ticket.subject}`
      : `[Support Request] ${company?.name || "Payroll Client"}`;
    const body = ticket
      ? `Ticket Reference: ${ticket.ticketCode}\nCategory: ${ticket.category}\nPriority: ${ticket.priority}\nCompany: ${company?.name || ""}\n\n${ticket.description}`
      : `Company: ${company?.name || ""}\nSubmitted By: ${user?.name || ""}\n\nPlease describe your issue here:`;
    return `mailto:${encodeURIComponent(SUPPORT_CONTACT.email)}?subject=${encodeURIComponent(sub)}&body=${encodeURIComponent(body)}`;
  };

  const handleMarkClosed = async (ticketId: string) => {
    await updateSupportTicketStatus(companyId, ticketId, "closed");
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? { ...t, status: "closed" } : t)),
    );
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--color-border)] pb-4">
        <h2 className="text-base font-semibold text-[var(--color-text)]">
          Report an Issue & Customer Support
        </h2>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Support Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-5"
        >
          {error && (
            <div className="rounded-md border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-3.5 py-2.5 text-xs text-[var(--color-danger)]">
              {error}
            </div>
          )}

          {submittedTicket && (
            <div className="rounded-md border border-[var(--color-success)]/40 bg-[var(--color-success)]/10 p-3.5 text-xs text-[var(--color-text)]">
              <div className="flex items-center gap-2 font-semibold text-[var(--color-success)]">
                <CheckCircle2 size={15} />
                Request Logged — Reference {submittedTicket.ticketCode}
              </div>
            <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
              {deliveryNote ||
                "Your ticket has been saved. Need to send screenshots as well?"}
            </p>
            <a
              href={buildMailtoHref(submittedTicket)}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-brand)] hover:underline"
            >
              <Mail size={12} />
              Send follow-up email with attachments
            </a>
          </div>
        )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Issue Category
              </span>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as SupportCategory)
                }
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Priority Level
              </span>
              <select
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as SupportPriority)
                }
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              >
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
              Subject <span className="text-[var(--color-danger)]">*</span>
            </span>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder=""
              className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] outline-none focus:border-[var(--color-brand)]"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
              Details{" "}
              <span className="text-[var(--color-danger)]">*</span>
            </span>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tell us what happened..."
              className="w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] outline-none focus:border-[var(--color-brand)]"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Reply Email <span className="text-[var(--color-danger)]">*</span>
              </span>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Phone / WhatsApp (Optional)
              </span>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+255 ..."
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={includeDiagnostics}
              onChange={(e) => setIncludeDiagnostics(e.target.checked)}
            />
            Include browser & company workspace diagnostics to speed up resolution
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <a
              href={buildMailtoHref(null)}
              className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
            >
              <Mail size={13} />
              Email Directly
            </a>
            <Button type="submit" loading={submitting}>
              <Send size={13} />
              Submit Support Ticket
            </Button>
          </div>
        </form>

        {/* Direct Channels + Ticket History */}
        <div className="space-y-4">
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <LifeBuoy size={16} className="text-[var(--color-brand)]" />
              <h3 className="text-sm font-semibold text-[var(--color-text)]">
                Direct Support Desk
              </h3>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Mail size={13} className="shrink-0 text-[var(--color-text-muted)]" />
                  <span className="truncate text-[var(--color-text)]">
                    {SUPPORT_CONTACT.email}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyEmail()}
                  className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[var(--color-brand)] hover:underline"
                >
                  {copiedEmail ? <Check size={12} /> : <Copy size={12} />}
                  {copiedEmail ? "Copied" : "Copy"}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
                <div className="flex items-center gap-2">
                  <Phone size={13} className="text-[var(--color-text-muted)]" />
                  <span className="text-[var(--color-text)]">
                    {SUPPORT_CONTACT.phone}
                  </span>
                </div>
                <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  Support Line
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[var(--color-text-muted)]">
                <Clock size={12} />
                <span>Support hours: {SUPPORT_CONTACT.hours}</span>
              </div>
            </div>
          </div>

          {/* Ticket History */}
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)]">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] px-4 py-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Recent Tickets ({tickets.length})
              </h3>
            </div>

            {tickets.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[var(--color-text-muted)]">
                No support requests submitted for this company yet.
              </p>
            ) : (
              <div className="max-h-72 divide-y divide-[var(--color-border)] overflow-y-auto">
                {tickets.map((t) => (
                  <div key={t.id} className="px-4 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[var(--color-brand)]">
                        {t.ticketCode}
                      </span>
                      <StatusBadge status={t.status} />
                    </div>
                    <p className="mt-1 font-medium text-[var(--color-text)]">
                      {t.subject}
                    </p>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
                      <span>
                        {new Date(t.createdAt).toLocaleDateString()} • Priority:{" "}
                        {t.priority}
                        {t.emailSentAt
                          ? " • Emailed"
                          : t.emailError
                            ? " • Email failed"
                            : ""}
                      </span>
                      {t.status !== "closed" && (
                        <button
                          type="button"
                          onClick={() => void handleMarkClosed(t.id)}
                          className="text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                        >
                          Close ticket
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: SupportTicket["status"] }) {
  const tone =
    status === "resolved" || status === "closed"
      ? "bg-[var(--color-success)]/15 text-[var(--color-success)]"
      : status === "in_progress"
        ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
        : "bg-[var(--color-warning)]/15 text-[var(--color-warning)]";

  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${tone}`}
    >
      {status.replace("_", " ")}
    </span>
  );
}
