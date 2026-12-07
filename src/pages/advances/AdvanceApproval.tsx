import { CheckCircle2, Eye, XCircle } from "lucide-react";
import { useState } from "react";

import { FormError } from "../../components/ui/RecordModal";
import { useAdvances } from "../../hooks/useAdvances";
import { useAuth } from "../../hooks/useAuth";
import { canApproveTask } from "../../lib/permissions";
import type { AdvanceRecord } from "../../types/advance";

interface AdvanceApprovalProps {
  onViewDetails: (advance: AdvanceRecord) => void;
}

const currencyFormatter = new Intl.NumberFormat("en-TZ", {
  style: "currency",
  currency: "TZS",
  maximumFractionDigits: 0,
});

function formatCurrency(value: number) {
  return currencyFormatter.format(value || 0);
}

export default function AdvanceApproval({
  onViewDetails,
}: AdvanceApprovalProps) {
  const { user } = useAuth();
  const canApprove = canApproveTask(user, "advance");
  const { advances, updateAdvanceStatus } = useAdvances();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [error, setError] = useState("");

  const pending = advances.filter(
    (advance) => advance.status === "Pending Approval",
  );

  const handleApprove = async (advance: AdvanceRecord) => {
    if (!canApprove || busyId) return;
    setBusyId(advance.id);
    setError("");
    try {
      await updateAdvanceStatus(advance.id, "Approved", {
        approvedBy: user?.name ?? "Approving Manager",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to approve advance.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectConfirm = async (advance: AdvanceRecord) => {
    if (!canApprove || busyId) return;
    setBusyId(advance.id);
    setError("");
    try {
      await updateAdvanceStatus(advance.id, "Rejected", {
        rejectionReason:
          rejectionReason.trim() || "Request rejected during review",
      });
      setRejectingId(null);
      setRejectionReason("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reject advance.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-[var(--color-text)]">
          Advance Approval Queue
        </h2>
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
          Review and approve or reject employee advance requests awaiting sign-off.
        </p>
      </div>

      <FormError message={error} />

      <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
        {pending.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <CheckCircle2
              size={30}
              className="mx-auto mb-3 text-[var(--color-success)]"
            />
            <p className="text-sm font-medium text-[var(--color-text)]">
              No pending approvals
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              All advance requests have been reviewed.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border)]">
            {pending.map((advance) => {
              const isBusy = busyId === advance.id;
              const isRejecting = rejectingId === advance.id;

              return (
                <div key={advance.id} className="space-y-3 p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <button
                        type="button"
                        onClick={() => onViewDetails(advance)}
                        className="font-mono text-xs font-semibold text-[var(--color-brand)] hover:underline"
                      >
                        {advance.advanceCode}
                      </button>

                      <p className="mt-1 text-sm font-semibold text-[var(--color-text)]">
                        {advance.employeeName}
                      </p>

                      <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                        {advance.department ? `${advance.department} · ` : ""}
                        {advance.type} · {advance.installments} installment(s)
                      </p>
                    </div>

                    <div>
                      <p className="text-sm font-semibold tabular-nums text-[var(--color-text)]">
                        {formatCurrency(advance.amount)}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                        Requested {advance.requestDate}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onViewDetails(advance)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                      >
                        <Eye size={14} />
                        Review
                      </button>

                      {canApprove && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApprove(advance)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-success)] px-3 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                          >
                            <CheckCircle2 size={14} />
                            Approve
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingId(isRejecting ? null : advance.id);
                              setRejectionReason("");
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-danger)] px-3 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                          >
                            <XCircle size={14} />
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isRejecting && (
                    <div className="flex flex-col gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 sm:flex-row sm:items-center">
                      <input
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        placeholder="Reason for rejection (optional)"
                        className="h-9 flex-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRejectConfirm(advance)}
                          className="h-9 rounded-md bg-[var(--color-danger)] px-3 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                        >
                          Confirm Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectingId(null);
                            setRejectionReason("");
                          }}
                          className="h-9 rounded-md border border-[var(--color-border)] px-3 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
