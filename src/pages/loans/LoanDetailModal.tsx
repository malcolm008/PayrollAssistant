import {
  CheckCircle2,
  Edit3,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useState } from "react";

import { Button } from "../../components/ui/Button";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import {
  deleteLoanRow,
  recordLoanRepaymentRow,
  updateLoanStatusRow,
  updateLoanTermsRow,
} from "../../services/loans";
import {
  LOAN_CATEGORY_LABELS,
  LOAN_DEDUCTION_MODE_LABELS,
  type LoanDeductionMode,
  type LoanRecord,
  type LoanRepaymentMethod,
  type LoanStatus,
} from "../../types/loan";

interface LoanDetailModalProps {
  loan: LoanRecord;
  companyId: string;
  userName?: string;
  canManage: boolean;
  canApprove: boolean;
  canDelete: boolean;
  onUpdated: (loan: LoanRecord) => void;
  onDeleted: (loanId: string) => void;
  onClose: () => void;
}

const formatTZS = (n: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(n || 0);

export function LoanDetailModal({
  loan,
  companyId,
  userName,
  canManage,
  canApprove,
  canDelete,
  onUpdated,
  onDeleted,
  onClose,
}: LoanDetailModalProps) {
  const { periods, activePeriod } = usePayrollPeriod();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  // Edit terms state
  const [showEditTerms, setShowEditTerms] = useState(false);
  const [editLender, setEditLender] = useState(loan.lenderName);
  const [editExtRef, setEditExtRef] = useState(loan.externalReference);
  const [editRemittance, setEditRemittance] = useState(loan.remittanceAccount);
  const [editRepayMethod, setEditRepayMethod] =
    useState<LoanRepaymentMethod>(loan.repaymentMethod);
  const [editDedMode, setEditDedMode] = useState<LoanDeductionMode>(
    loan.deductionMode,
  );
  const [editDedPercent, setEditDedPercent] = useState(
    String(loan.deductionPercent || 0),
  );
  const [editMonthlyDed, setEditMonthlyDed] = useState(
    String(loan.monthlyDeduction || 0),
  );
  const [editFirstMonth, setEditFirstMonth] = useState(
    loan.firstDeductionMonth,
  );
  const [editNotes, setEditNotes] = useState(loan.notes);

  // Manual repayment state
  const [showRepayForm, setShowRepayForm] = useState(false);
  const [repayDate, setRepayDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [repayPeriodId, setRepayPeriodId] = useState(
    () => activePeriod?.id ?? "",
  );
  const [repayAmount, setRepayAmount] = useState("");
  const [repayMethod, setRepayMethod] =
    useState<LoanRepaymentMethod>("Manual");
  const [repayRef, setRepayRef] = useState("");
  const [repayNotes, setRepayNotes] = useState("");

  const remaining = Math.max(0, loan.totalRepayable - loan.recoveredAmount);
  const progress =
    loan.totalRepayable > 0
      ? Math.min(100, Math.round((loan.recoveredAmount / loan.totalRepayable) * 100))
      : 0;

  const canEditTerms =
    canManage &&
    !["Fully Repaid", "Rejected", "Cancelled"].includes(loan.status);

  const transition = async (next: LoanStatus, reason?: string) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await updateLoanStatusRow(companyId, loan.id, next, {
        approvedBy: userName,
        rejectionReason: reason,
      });
      onUpdated({ ...updated, repayments: loan.repayments });
      setShowRejectBox(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update loan status.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTerms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditTerms || busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await updateLoanTermsRow(companyId, loan, {
        lenderName: editLender,
        externalReference: editExtRef,
        remittanceAccount: editRemittance,
        repaymentMethod: editRepayMethod,
        deductionMode: editDedMode,
        deductionPercent:
          editDedMode === "fixed_amount" ? 0 : Number(editDedPercent || 0),
        monthlyDeduction: Number(editMonthlyDed || 0),
        firstDeductionMonth: editFirstMonth,
        notes: editNotes,
      });
      onUpdated(updated);
      setShowEditTerms(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update loan terms.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const amt = Number(repayAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("Enter a valid positive repayment amount.");
      return;
    }
    if (amt > remaining + 0.01) {
      setError(
        `Repayment cannot exceed remaining balance (${formatTZS(remaining)}).`,
      );
      return;
    }

    setBusy(true);
    setError("");
    try {
      const { updatedLoan } = await recordLoanRepaymentRow(companyId, loan, {
        payrollPeriodId: repayPeriodId || undefined,
        date: repayDate,
        amount: amt,
        method: repayMethod,
        reference: repayRef.trim() || "MANUAL",
        notes: repayNotes,
      });
      onUpdated(updatedLoan);
      setShowRepayForm(false);
      setRepayAmount("");
      setRepayRef("");
      setRepayNotes("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to record repayment.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!canDelete || busy) return;
    setBusy(true);
    try {
      await deleteLoanRow(companyId, loan.id);
      onDeleted(loan.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete loan.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[var(--color-border)] px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[var(--color-brand)]">
                {loan.loanCode}
              </span>
              <span className="rounded border border-[var(--color-border-strong)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-text-secondary)]">
                {LOAN_CATEGORY_LABELS[loan.loanCategory]}
              </span>
              <span className="rounded bg-[var(--color-surface-hover)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text)]">
                {loan.status}
              </span>
            </div>
            <h2 className="mt-1 text-base font-semibold text-[var(--color-text)]">
              {loan.employeeName} ({loan.employeeNumber}) — {loan.loanTypeName}
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              {loan.department || "Unassigned"}
              {loan.jobTitle ? ` · ${loan.jobTitle}` : ""} · Lender:{" "}
              {loan.lenderName || "Company"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <X size={17} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {error && (
            <div className="rounded-md border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-3.5 py-2.5 text-xs text-[var(--color-danger)]">
              {error}
            </div>
          )}

          {/* Balance Strip */}
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 sm:grid-cols-4">
            <div>
              <span className="text-[11px] text-[var(--color-text-muted)]">
                Principal
              </span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[var(--color-text)]">
                {formatTZS(loan.principalAmount)}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--color-text-muted)]">
                Total Repayable
              </span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[var(--color-text)]">
                {formatTZS(loan.totalRepayable)}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--color-text-muted)]">
                Recovered ({progress}%)
              </span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[var(--color-success)]">
                {formatTZS(loan.recoveredAmount)}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--color-text-muted)]">
                Outstanding
              </span>
              <p className="mt-0.5 font-mono text-sm font-semibold text-[var(--color-brand)]">
                {formatTZS(remaining)}
              </p>
            </div>
          </div>

          {/* Terms Grid */}
          <div className="grid gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-4 text-xs sm:grid-cols-3">
            <div>
              <span className="text-[var(--color-text-muted)]">
                Payroll Deduction Rule
              </span>
              <p className="mt-0.5 font-medium text-[var(--color-text)]">
                {loan.deductionMode === "percent_basic"
                  ? `${loan.deductionPercent}% of Basic Salary`
                  : loan.deductionMode === "percent_gross"
                    ? `${loan.deductionPercent}% of Gross Pay`
                    : `${formatTZS(loan.monthlyDeduction)} / month (${loan.installments} mo)`}
              </p>
            </div>
            <div>
              <span className="text-[var(--color-text-muted)]">
                Repayment Channel &amp; Start
              </span>
              <p className="mt-0.5 font-medium text-[var(--color-text)]">
                {loan.repaymentMethod} · From {loan.firstDeductionMonth}
              </p>
            </div>
            <div>
              <span className="text-[var(--color-text-muted)]">
                External / Control Ref
              </span>
              <p className="mt-0.5 font-mono font-medium text-[var(--color-text)]">
                {loan.externalReference || "—"}
                {loan.remittanceAccount ? ` · ${loan.remittanceAccount}` : ""}
              </p>
            </div>
          </div>

          {(loan.purpose || loan.notes || loan.rejectionReason) && (
            <div className="space-y-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3.5 text-xs">
              {loan.purpose && (
                <p>
                  <span className="text-[var(--color-text-muted)]">Purpose: </span>
                  <span className="text-[var(--color-text)]">{loan.purpose}</span>
                </p>
              )}
              {loan.notes && (
                <p>
                  <span className="text-[var(--color-text-muted)]">Notes: </span>
                  <span className="text-[var(--color-text-secondary)]">
                    {loan.notes}
                  </span>
                </p>
              )}
              {loan.rejectionReason && (
                <p className="text-[var(--color-danger)]">
                  Rejection Reason: {loan.rejectionReason}
                </p>
              )}
            </div>
          )}

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              {loan.status === "Draft" && canManage && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void transition("Pending Approval")}
                >
                  Submit for Approval
                </Button>
              )}

              {loan.status === "Pending Approval" && canApprove && (
                <>
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => void transition("Active")}
                  >
                    <CheckCircle2 size={14} />
                    Approve &amp; Activate
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    disabled={busy}
                    onClick={() => setShowRejectBox((v) => !v)}
                  >
                    <XCircle size={14} />
                    Reject
                  </Button>
                </>
              )}

              {loan.status === "Approved" && canManage && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void transition("Active")}
                >
                  <PlayCircle size={14} />
                  Activate Payroll Deductions
                </Button>
              )}

              {["Approved", "Active", "Partially Repaid"].includes(loan.status) &&
                canManage && (
                  <>
                    {loan.status !== "Approved" && (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void transition("Paused")}
                      >
                        <PauseCircle size={14} />
                        Pause Deductions
                      </Button>
                    )}
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setShowRepayForm((v) => !v);
                        setShowEditTerms(false);
                      }}
                    >
                      <Plus size={14} />
                      Record Manual Payment
                    </Button>
                  </>
                )}

              {loan.status === "Paused" && canManage && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void transition(
                      loan.recoveredAmount > 0 ? "Partially Repaid" : "Active",
                    )
                  }
                >
                  <PlayCircle size={14} />
                  Resume Payroll Deductions
                </Button>
              )}

              {canEditTerms && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setShowEditTerms((v) => !v);
                    setShowRepayForm(false);
                  }}
                >
                  <Edit3 size={13} />
                  Edit Terms
                </Button>
              )}
            </div>

            {canDelete && (
              <Button
                type="button"
                variant="danger"
                disabled={busy}
                onClick={() => void handleDelete()}
              >
                <Trash2 size={13} />
                Delete
              </Button>
            )}
          </div>

          {showRejectBox && (
            <div className="flex flex-col gap-2 rounded-lg border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/5 p-3 sm:flex-row">
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejecting loan..."
                className="h-9 flex-1 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-danger)]"
              />
              <Button
                type="button"
                variant="danger"
                disabled={busy}
                onClick={() =>
                  void transition(
                    "Rejected",
                    rejectReason.trim() || "Rejected during review",
                  )
                }
              >
                Confirm Rejection
              </Button>
            </div>
          )}

          {showEditTerms && (
            <form
              onSubmit={handleSaveTerms}
              className="space-y-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] p-4"
            >
              <h4 className="text-xs font-semibold text-[var(--color-text)]">
                Adjust Loan Terms &amp; Payroll Deduction Rule
              </h4>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                    Lender
                  </span>
                  <input
                    type="text"
                    value={editLender}
                    onChange={(e) => setEditLender(e.target.value)}
                    className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-text)]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                    External Ref
                  </span>
                  <input
                    type="text"
                    value={editExtRef}
                    onChange={(e) => setEditExtRef(e.target.value)}
                    className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 font-mono text-xs text-[var(--color-text)]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                    Remittance / GePG Control No.
                  </span>
                  <input
                    type="text"
                    value={editRemittance}
                    onChange={(e) => setEditRemittance(e.target.value)}
                    className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 font-mono text-xs text-[var(--color-text)]"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block">
                  <span className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                    Repayment Channel
                  </span>
                  <select
                    value={editRepayMethod}
                    onChange={(e) =>
                      setEditRepayMethod(e.target.value as LoanRepaymentMethod)
                    }
                    className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-text)]"
                  >
                    <option value="Payroll Deduction">Payroll Deduction</option>
                    <option value="Manual">Manual</option>
                    <option value="Both">Both</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                    Deduction Mode
                  </span>
                  <select
                    value={editDedMode}
                    onChange={(e) =>
                      setEditDedMode(e.target.value as LoanDeductionMode)
                    }
                    className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-text)]"
                  >
                    {(
                      Object.keys(
                        LOAN_DEDUCTION_MODE_LABELS,
                      ) as LoanDeductionMode[]
                    ).map((m) => (
                      <option key={m} value={m}>
                        {LOAN_DEDUCTION_MODE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </label>

                {editDedMode === "fixed_amount" ? (
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                      Monthly Deduction (TZS)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={editMonthlyDed}
                      onChange={(e) => setEditMonthlyDed(e.target.value)}
                      className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 font-mono text-xs text-[var(--color-text)]"
                    />
                  </label>
                ) : (
                  <label className="block">
                    <span className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                      Deduction Rate (%)
                    </span>
                    <input
                      type="number"
                      min={0.1}
                      max={100}
                      step={0.1}
                      value={editDedPercent}
                      onChange={(e) => setEditDedPercent(e.target.value)}
                      className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 font-mono text-xs text-[var(--color-text)]"
                    />
                  </label>
                )}

                <label className="block">
                  <span className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                    First Deduction Month
                  </span>
                  <input
                    type="month"
                    value={editFirstMonth}
                    onChange={(e) => setEditFirstMonth(e.target.value)}
                    className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-text)]"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Notes"
                  className="h-9 flex-1 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)]"
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowEditTerms(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={busy}>
                  Save Terms
                </Button>
              </div>
            </form>
          )}

          {showRepayForm && (
            <form
              onSubmit={handleRecordPayment}
              className="space-y-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] p-4"
            >
              <h4 className="text-xs font-semibold text-[var(--color-text)]">
                Record Direct / Manual Loan Repayment
              </h4>
              <div className="grid gap-3 sm:grid-cols-4">
                <input
                  type="date"
                  value={repayDate}
                  onChange={(e) => setRepayDate(e.target.value)}
                  className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-text)]"
                />
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={repayAmount}
                  onChange={(e) => setRepayAmount(e.target.value)}
                  placeholder={`Max ${remaining}`}
                  className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 font-mono text-xs text-[var(--color-text)]"
                />
                <select
                  value={repayMethod}
                  onChange={(e) =>
                    setRepayMethod(e.target.value as LoanRepaymentMethod)
                  }
                  className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-text)]"
                >
                  <option value="Manual">Manual</option>
                  <option value="Payroll Deduction">Payroll Deduction</option>
                </select>
                <select
                  value={repayPeriodId}
                  onChange={(e) => setRepayPeriodId(e.target.value)}
                  className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-text)]"
                  title="Prevents double-deduction for this payroll period when linked"
                >
                  <option value="">No payroll period link</option>
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      Covers: {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-[180px_1fr_auto]">
                <input
                  type="text"
                  value={repayRef}
                  onChange={(e) => setRepayRef(e.target.value)}
                  placeholder="Receipt / Slip Ref"
                  className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 font-mono text-xs text-[var(--color-text)]"
                />
                <input
                  type="text"
                  value={repayNotes}
                  onChange={(e) => setRepayNotes(e.target.value)}
                  placeholder="Notes (optional)"
                  className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)]"
                />
                <Button type="submit" loading={busy}>
                  Save Payment
                </Button>
              </div>
            </form>
          )}

          {/* Repayment History */}
          <div className="rounded-lg border border-[var(--color-border)]">
            <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] px-4 py-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Repayment Ledger ({loan.repayments.length})
              </h3>
            </div>
            {loan.repayments.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[var(--color-text-muted)]">
                No repayments recorded yet. Scheduled deductions will post
                automatically when payroll runs are marked Paid.
              </p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Method</th>
                    <th className="px-4 py-2.5">Reference</th>
                    <th className="px-4 py-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {loan.repayments.map((rep) => (
                    <tr key={rep.id}>
                      <td className="px-4 py-2.5 tabular-nums text-[var(--color-text-secondary)]">
                        {rep.date}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--color-text)]">
                        {rep.method}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[var(--color-text-muted)]">
                        {rep.reference || "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-[var(--color-success)]">
                        {formatTZS(rep.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
