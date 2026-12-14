import {
  CheckCircle2,
  Loader2,
  MessageSquareText,
  Send,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { useAuth } from "../../hooks/useAuth";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import { hasModuleAccess, isSystemAdmin } from "../../lib/permissions";
import {
  createPayslipBroadcast,
  fetchPayslipBroadcasts,
} from "../../services/payslipBroadcast";
import type {
  BroadcastRecord,
  PayslipBroadcastModalProps,
} from "../../types/payslipBroadcast";

export function PayslipBroadcastModal({
  employees,
  onClose,
}: PayslipBroadcastModalProps) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? "";
  const canSend =
    isSystemAdmin(user) || hasModuleAccess(user, "payroll", 3);

  const { periods, activePeriod } = usePayrollPeriod();

  const [tab, setTab] = useState<"compose" | "history">("compose");
  const [selectedPeriodId, setSelectedPeriodId] = useState(
    activePeriod?.id ?? periods[0]?.id ?? "",
  );
  const [message, setMessage] = useState("");
  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sentRecord, setSentRecord] = useState<BroadcastRecord | null>(null);

  const loadingHistory = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchPayslipBroadcasts(companyId);
        if (!cancelled) {
          setBroadcasts(rows);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load broadcast history.",
          );
        }
      } finally {
        if (!cancelled) setLoadedCompanyId(companyId);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const resolvedPeriod = useMemo(
    () =>
      periods.find((p) => p.id === selectedPeriodId) ??
      activePeriod ??
      periods[0] ??
      null,
    [periods, selectedPeriodId, activePeriod],
  );

  const activeEmployees = useMemo(
    () =>
      employees.filter(
        (employee) => employee.status.toLowerCase() === "active",
      ),
    [employees],
  );

  async function handleBroadcast() {
    if (!canSend || sending) return;
    setError("");

    const trimmedMessage = message.trim();
    if (!trimmedMessage) {
      setError("Please enter a broadcast message.");
      return;
    }

    if (!resolvedPeriod) {
      setError(
        "No payroll period configured. Set up a payroll period first.",
      );
      return;
    }

    if (!companyId) {
      setError("No active company selected.");
      return;
    }

    setSending(true);
    try {
      const record = await createPayslipBroadcast({
        companyId,
        payrollPeriodId: resolvedPeriod.id,
        payrollPeriodName: resolvedPeriod.name,
        message: trimmedMessage,
        recipientCount: activeEmployees.length,
        sentByName: user?.name,
      });

      setBroadcasts((current) => [record, ...current]);
      setSentRecord(record);
      setMessage("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to send payslip broadcast.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] shadow-2xl">
        {/* HEADER */}
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brand-soft)]">
              <MessageSquareText
                size={19}
                className="text-[var(--color-brand)]"
              />
            </div>

            <div>
              <h2 className="text-base font-semibold text-[var(--color-text)]">
                Payslip Broadcast Message
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Payslip Broadcast Message"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <X size={18} />
          </button>
        </div>

        {/* TABS */}
        {!sentRecord && (
          <div className="flex gap-6 border-b border-[var(--color-border)] px-6 pt-3">
            <button
              type="button"
              onClick={() => setTab("compose")}
              className={`-mb-px border-b-2 pb-2.5 text-xs font-medium transition-colors sm:text-sm ${
                tab === "compose"
                  ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Compose Broadcast
            </button>

            <button
              type="button"
              onClick={() => setTab("history")}
              className={`-mb-px border-b-2 pb-2.5 text-xs font-medium transition-colors sm:text-sm ${
                tab === "history"
                  ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Sent History
              {broadcasts.length > 0 && (
                <span className="ml-2 rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
                  {broadcasts.length}
                </span>
              )}
            </button>
          </div>
        )}

        {sentRecord ? (
          /* SUCCESS */
          <div className="p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-success)]/10">
              <CheckCircle2
                size={28}
                className="text-[var(--color-success)]"
              />
            </div>

            <h3 className="mt-5 text-lg font-semibold text-[var(--color-text)]">
              Broadcast Sent
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--color-text-secondary)]">
              The payslip message for{" "}
              <span className="font-medium text-[var(--color-text)]">
                {sentRecord.payrollPeriod}
              </span>{" "}
              has been recorded for{" "}
              <span className="font-medium text-[var(--color-text)]">
                {sentRecord.recipientCount}
              </span>{" "}
              active employee{sentRecord.recipientCount === 1 ? "" : "s"}.
            </p>

            <div className="mt-7 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSentRecord(null);
                  setTab("history");
                }}
                className="rounded-xl border border-[var(--color-border)] px-5 py-2.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
              >
                View History
              </button>

              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[var(--color-brand)] px-6 py-2.5 text-xs font-semibold text-black transition hover:bg-[var(--color-brand-hover)]"
              >
                Done
              </button>
            </div>
          </div>
        ) : tab === "compose" ? (
          !canSend ? (
            <div className="space-y-4 p-6">
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-xs text-[var(--color-text-secondary)]">
                Only Payroll Officers or System Administrators can send payslip
                broadcast messages. You can inspect previous messages under Sent
                History.
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[var(--color-border)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)]"
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-6 p-6">
                {/* PAYROLL PERIOD */}
                <label className="block space-y-2">
                  <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                    Payroll Period
                  </span>

                  <select
                    disabled={sending || periods.length === 0}
                    value={resolvedPeriod?.id ?? ""}
                    onChange={(event) => {
                      setSelectedPeriodId(event.target.value);
                      if (error) setError("");
                    }}
                    className="h-10 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  >
                    {periods.length === 0 ? (
                      <option value="">No payroll periods configured</option>
                    ) : (
                      periods.map((period) => (
                        <option key={period.id} value={period.id}>
                          {period.name} ({period.status})
                        </option>
                      ))
                    )}
                  </select>
                </label>

                {/* MESSAGE */}
                <label className="block space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                      Broadcast Message
                    </span>

                    <span className="text-[10px] text-[var(--color-text-muted)]">
                      {message.length}/500
                    </span>
                  </div>

                  <textarea
                    disabled={sending}
                    value={message}
                    onChange={(event) => {
                      if (event.target.value.length <= 500) {
                        setMessage(event.target.value);
                      }
                      if (error) setError("");
                    }}
                    rows={5}
                    placeholder="Enter message to include on employee payslips for this period..."
                    className="w-full resize-none rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-sm text-[var(--color-text)] outline-none transition placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand)] focus:ring-1 focus:ring-[var(--color-brand)]"
                  />
                </label>

                {/* RECIPIENT SUMMARY */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                    <div className="flex items-center gap-2">
                      <Users size={16} className="text-[var(--color-brand)]" />

                      <span className="text-xs text-[var(--color-text-secondary)]">
                        Active Recipients
                      </span>
                    </div>

                    <p className="mt-2 text-xl font-semibold tabular-nums text-[var(--color-text)]">
                      {activeEmployees.length}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                    <div className="flex items-center gap-2">
                      <MessageSquareText
                        size={16}
                        className="text-[var(--color-info)]"
                      />

                      <span className="text-xs text-[var(--color-text-secondary)]">
                        Period
                      </span>
                    </div>

                    <p className="mt-2 text-sm font-semibold text-[var(--color-text)]">
                      {resolvedPeriod?.name ?? "Not set"}
                    </p>
                  </div>
                </div>

                {/* PREVIEW */}
                {message.trim() && (
                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                    <div className="mb-3 flex items-center gap-2">
                      <MessageSquareText
                        size={15}
                        className="text-[var(--color-brand)]"
                      />

                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Message Preview
                      </span>
                    </div>

                    <p className="text-sm leading-6 text-[var(--color-text-secondary)]">
                      {message}
                    </p>
                  </div>
                )}

                {error && (
                  <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
                    {error}
                  </div>
                )}
              </div>

              {/* FOOTER */}
              <div className="flex items-center justify-between border-t border-[var(--color-border)] px-6 py-4">
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  Broadcast message will appear for active employee payslips.
                </span>

                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={onClose}
                    className="rounded-xl border border-[var(--color-border)] px-4 py-2.5 text-xs font-medium text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    disabled={sending || !resolvedPeriod}
                    onClick={handleBroadcast}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-brand)] px-5 py-2.5 text-xs font-semibold text-black transition hover:bg-[var(--color-brand-hover)] disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Send size={14} />
                    )}
                    Broadcast Message
                  </button>
                </div>
              </div>
            </>
          )
        ) : (
          <div className="space-y-4 p-6">
            {loadingHistory ? (
              <div className="flex items-center justify-center py-14">
                <Loader2
                  size={22}
                  className="animate-spin text-[var(--color-text-muted)]"
                />
              </div>
            ) : broadcasts.length === 0 ? (
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-12 text-center text-xs text-[var(--color-text-muted)]">
                No payslip broadcast messages recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                {broadcasts.map((item) => (
                  <div key={item.id} className="space-y-1.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--color-text)]">
                        {item.payrollPeriod}
                      </span>
                      <span className="rounded-full bg-[var(--color-success)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-success)]">
                        {item.recipientCount} recipient
                        {item.recipientCount === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p className="text-xs leading-5 text-[var(--color-text-secondary)]">
                      {item.message}
                    </p>
                    <p className="text-[10px] text-[var(--color-text-muted)]">
                      Sent by {item.sentByName || "User"} ·{" "}
                      {new Date(item.sentAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end border-t border-[var(--color-border)] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[var(--color-border)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
