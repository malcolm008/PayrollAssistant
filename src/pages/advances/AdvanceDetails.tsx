import { CheckCircle2, XCircle } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { ModalShell } from "../../components/ui/RecordModal";
import type { AdvanceRecord } from "../../types/advance";

interface AdvanceDetailsProps {
  advance: AdvanceRecord;
  canManage: boolean;
  canApprove?: boolean;
  onClose: () => void;
  onRecordRepayment: () => void;
  onApprove?: () => void;
  onReject?: () => void;
}

const formatTZS = (value: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value || 0);

function formatDate(date: string) {
  if (!date) return "—";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function AdvanceDetails({
  advance,
  canManage,
  canApprove = false,
  onClose,
  onRecordRepayment,
  onApprove,
  onReject,
}: AdvanceDetailsProps) {
  const outstanding = Math.max(advance.amount - advance.recovered, 0);
  const recoveryPercentage =
    advance.amount > 0
      ? Math.min((advance.recovered / advance.amount) * 100, 100)
      : 0;

  const canRepay =
    canManage &&
    outstanding > 0 &&
    ["Approved", "Paid", "Partially Recovered"].includes(advance.status);

  return (
    <ModalShell
      title={`${advance.advanceCode} — ${advance.employeeName}`}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-6">
        {/* Financial summary strip */}
        <div className="grid grid-cols-3 divide-x divide-[var(--color-border)] rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)]">
          <div className="p-4">
            <p className="text-xs text-[var(--color-text-muted)]">Original</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-[var(--color-text)]">
              {formatTZS(advance.amount)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[var(--color-text-muted)]">Recovered</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-[var(--color-success)]">
              {formatTZS(advance.recovered)}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-[var(--color-text-muted)]">Outstanding</p>
            <p className="mt-1 text-base font-semibold tabular-nums text-[var(--color-text)]">
              {formatTZS(outstanding)}
            </p>
          </div>
        </div>

        {/* Progress */}
        <div>
          <div className="mb-1.5 flex justify-between text-xs">
            <span className="text-[var(--color-text-secondary)]">
              Recovery progress
            </span>
            <span className="font-medium tabular-nums text-[var(--color-text)]">
              {Math.round(recoveryPercentage)}%
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--color-surface-hover)]">
            <div
              className="h-full rounded-full bg-[var(--color-brand)] transition-all"
              style={{ width: `${recoveryPercentage}%` }}
            />
          </div>
        </div>

        {/* Details grid */}
        <dl className="grid gap-x-6 gap-y-4 border-t border-[var(--color-border)] pt-5 text-xs sm:grid-cols-3">
          <Info label="Employee number" value={advance.employeeNumber || "—"} />
          <Info label="Department" value={advance.department || "—"} />
          <Info label="Position" value={advance.position || "—"} />
          <Info label="Advance type" value={advance.type} />
          <Info label="Repayment method" value={advance.repaymentMethod} />
          <Info
            label="Installments"
            value={`${advance.installments} × ${formatTZS(advance.installmentAmount)}`}
          />
          <Info label="Request date" value={formatDate(advance.requestDate)} />
          <Info
            label="First deduction"
            value={advance.firstDeductionMonth || "—"}
          />
          <Info label="Status" value={advance.status} />
          {advance.approvedBy && (
            <Info label="Approved by" value={advance.approvedBy} />
          )}
        </dl>

        {canApprove && advance.status === "Pending Approval" && (onApprove || onReject) && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)] pt-4">
            {onReject && (
              <Button type="button" variant="secondary" onClick={onReject}>
                <XCircle size={14} />
                Reject
              </Button>
            )}
            {onApprove && (
              <Button type="button" onClick={onApprove}>
                <CheckCircle2 size={14} />
                Approve Advance
              </Button>
            )}
          </div>
        )}

        {(advance.reason || advance.notes || advance.rejectionReason) && (
          <div className="space-y-3 border-t border-[var(--color-border)] pt-5 text-xs">
            {advance.reason && (
              <div>
                <p className="text-[var(--color-text-muted)]">Reason</p>
                <p className="mt-1 text-sm text-[var(--color-text)]">
                  {advance.reason}
                </p>
              </div>
            )}
            {advance.notes && (
              <div>
                <p className="text-[var(--color-text-muted)]">Notes</p>
                <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                  {advance.notes}
                </p>
              </div>
            )}
            {advance.rejectionReason && (
              <div>
                <p className="text-[var(--color-danger)]">Rejection reason</p>
                <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                  {advance.rejectionReason}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Repayment history */}
        <div className="border-t border-[var(--color-border)] pt-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--color-text)]">
              Repayment History ({advance.repayments.length})
            </h3>
            {canRepay && (
              <Button type="button" onClick={onRecordRepayment}>
                <CheckCircle2 size={14} />
                Record Repayment
              </Button>
            )}
          </div>

          {advance.repayments.length === 0 ? (
            <p className="py-4 text-xs text-[var(--color-text-muted)]">
              No repayments recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border)] rounded-lg border border-[var(--color-border)]">
              {advance.repayments.map((rep) => (
                <li
                  key={rep.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                >
                  <div>
                    <p className="font-medium text-[var(--color-text)]">
                      {formatDate(rep.date)} · {rep.method}
                    </p>
                    {(rep.reference || rep.notes) && (
                      <p className="mt-0.5 text-[var(--color-text-muted)]">
                        {[rep.reference, rep.notes].filter(Boolean).join(" — ")}
                      </p>
                    )}
                  </div>
                  <span className="font-semibold tabular-nums text-[var(--color-success)]">
                    {formatTZS(rep.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[var(--color-text-muted)]">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-[var(--color-text)]">
        {value}
      </dd>
    </div>
  );
}
