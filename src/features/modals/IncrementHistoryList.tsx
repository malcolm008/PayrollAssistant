import { CheckCircle2, ChevronDown, ChevronRight, Loader2, XCircle } from "lucide-react";
import { useState } from "react";

import { formatIncrementCurrency } from "../../services/increments";
import type { SalaryIncrementBatch } from "../../types/increment";

interface IncrementHistoryListProps {
  batches: SalaryIncrementBatch[];
  loading: boolean;
  canApprove: boolean;
  onApprove: (batch: SalaryIncrementBatch) => Promise<void>;
  onReject: (batch: SalaryIncrementBatch, reason?: string) => Promise<void>;
}

export function IncrementHistoryList({
  batches,
  loading,
  canApprove,
  onApprove,
  onReject,
}: IncrementHistoryListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionError, setActionError] = useState("");

  if (loading) {
    return (
      <div className="flex items-center justify-center py-14">
        <Loader2
          size={22}
          className="animate-spin text-[var(--color-text-muted)]"
        />
      </div>
    );
  }

  if (batches.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-12 text-center text-xs text-[var(--color-text-muted)]">
        No salary increments recorded yet.
      </div>
    );
  }

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setActionError("");
    try {
      await fn();
      setRejectingId(null);
      setRejectionReason("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update increment batch.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      {actionError && (
        <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
          {actionError}
        </div>
      )}

      <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)]">
        {batches.map((batch) => {
          const isExpanded = expandedId === batch.id;
          const isBusy = busyId === batch.id;
          const isRejecting = rejectingId === batch.id;

          return (
            <div key={batch.id} className="space-y-3 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : batch.id)
                      }
                      className="inline-flex items-center gap-1 text-left text-xs font-semibold text-[var(--color-text)] hover:text-[var(--color-brand)]"
                    >
                      {isExpanded ? (
                        <ChevronDown size={14} />
                      ) : (
                        <ChevronRight size={14} />
                      )}
                      {batch.method === "percentage"
                        ? `+${batch.value}%`
                        : `+${formatIncrementCurrency(batch.value)}`}{" "}
                      · {batch.affectedCount} employee
                      {batch.affectedCount === 1 ? "" : "s"}
                    </button>

                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        batch.status === "Applied"
                          ? "bg-[var(--color-success)]/10 text-[var(--color-success)]"
                          : batch.status === "Rejected"
                            ? "bg-[var(--color-danger)]/10 text-[var(--color-danger)]"
                            : "bg-[var(--color-warning)]/15 text-[var(--color-warning)]"
                      }`}
                    >
                      {batch.status}
                    </span>
                  </div>

                  <p className="text-[11px] text-[var(--color-text-secondary)]">
                    Effective {batch.effectiveDate}
                    {batch.kind === "global"
                      ? batch.applyTo === "department" && batch.department
                        ? ` · Dept: ${batch.department}`
                        : ` · ${batch.employeeStatus === "All" ? "All employees" : "Active employees"}`
                      : ""}
                    {" · "}Increase: +{formatIncrementCurrency(batch.totalIncrease)}
                  </p>

                  {batch.reason && (
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {batch.reason}
                    </p>
                  )}

                  <p className="text-[10px] text-[var(--color-text-muted)]">
                    Submitted by {batch.submittedByName || "User"}
                    {batch.approvedByName
                      ? ` · ${batch.status} by ${batch.approvedByName}`
                      : ""}
                    {batch.rejectionReason ? ` · ${batch.rejectionReason}` : ""}
                  </p>
                </div>

                {batch.status === "Pending" && canApprove && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runAction(batch.id, () => onApprove(batch))
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-success)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <CheckCircle2 size={13} />
                      Approve &amp; Apply
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setRejectingId(isRejecting ? null : batch.id);
                        setRejectionReason("");
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-danger)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <XCircle size={13} />
                      Reject
                    </button>
                  </div>
                )}
              </div>

              {isRejecting && (
                <div className="flex flex-col gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 sm:flex-row sm:items-center">
                  <input
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Reason for rejection (optional)"
                    className="h-8 flex-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runAction(batch.id, () =>
                          onReject(batch, rejectionReason),
                        )
                      }
                      className="h-8 rounded-md bg-[var(--color-danger)] px-3 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                    >
                      Confirm Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectingId(null);
                        setRejectionReason("");
                      }}
                      className="h-8 rounded-md border border-[var(--color-border)] px-3 text-xs text-[var(--color-text-secondary)]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {isExpanded && batch.items.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                        <th className="px-3 py-2">Employee</th>
                        <th className="px-3 py-2">Previous</th>
                        <th className="px-3 py-2">Increase</th>
                        <th className="px-3 py-2">New Salary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {batch.items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 font-medium text-[var(--color-text)]">
                            {item.employeeName}
                            {item.department ? (
                              <span className="ml-1.5 text-[10px] font-normal text-[var(--color-text-muted)]">
                                · {item.department}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 tabular-nums text-[var(--color-text-secondary)]">
                            {formatIncrementCurrency(item.previousSalary)}
                          </td>
                          <td className="px-3 py-2 tabular-nums text-[var(--color-success)]">
                            +{formatIncrementCurrency(item.increaseAmount)}
                          </td>
                          <td className="px-3 py-2 font-semibold tabular-nums text-[var(--color-text)]">
                            {formatIncrementCurrency(item.newSalary)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
