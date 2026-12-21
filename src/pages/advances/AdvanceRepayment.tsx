import { useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Field, FormError, inputClass } from "../../components/ui/RecordModal";
import { useAdvances } from "../../hooks/useAdvances";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import type { AdvanceRecord, RepaymentMethod } from "../../types/advance";

interface AdvanceRepaymentProps {
  initialAdvanceId?: string;
  canManage: boolean;
  onViewDetails: (advance: AdvanceRecord) => void;
}

const formatTZS = (value: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value || 0);

export default function AdvanceRepayment({
  initialAdvanceId = "",
  canManage,
  onViewDetails,
}: AdvanceRepaymentProps) {
  const { advances, recordRepayment } = useAdvances();
  const { activePeriod } = usePayrollPeriod();

  const [selectedId, setSelectedId] = useState(initialAdvanceId);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState<RepaymentMethod>("Payroll Deduction");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const outstandingAdvances = useMemo(
    () =>
      advances.filter(
        (advance) =>
          advance.recovered < advance.amount &&
          ["Approved", "Paid", "Partially Recovered"].includes(advance.status),
      ),
    [advances],
  );

  const selectedAdvance =
    outstandingAdvances.find((advance) => advance.id === selectedId) ?? null;

  const remainingBalance = selectedAdvance
    ? Math.max(selectedAdvance.amount - selectedAdvance.recovered, 0)
    : 0;

  const handleSelectAdvance = (advance: AdvanceRecord) => {
    setSelectedId(advance.id);
    setMethod(advance.repaymentMethod);
    setAmount(
      String(
        Math.min(
          advance.installmentAmount || advance.amount - advance.recovered,
          advance.amount - advance.recovered,
        ),
      ),
    );
    setError("");
    setSuccess("");
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedAdvance || saving || !canManage) return;

    const repaymentAmount = Number(amount);
    if (!Number.isFinite(repaymentAmount) || repaymentAmount <= 0) {
      setError("Enter a repayment amount greater than zero.");
      return;
    }

    if (repaymentAmount > remainingBalance) {
      setError(
        `Amount exceeds remaining balance (${formatTZS(remainingBalance)}).`,
      );
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await recordRepayment(selectedAdvance.id, {
        payrollPeriodId: activePeriod?.id,
        date,
        amount:          repaymentAmount,
        method,
        reference:       reference.trim() || undefined,
        notes:           notes.trim() || undefined,
      });

      setAmount("");
      setReference("");
      setNotes("");
      setSelectedId("");
      setSuccess(
        `Recorded ${formatTZS(repaymentAmount)} repayment for ${selectedAdvance.employeeName}.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to record repayment.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Left: Repayment entry */}
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
      >
        <div>
          <h2 className="text-base font-semibold text-[var(--color-text)]">
            Record Repayment
          </h2>
          <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
            Apply a recovery entry against an active disbursed advance.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Advance" required>
              <select
                value={selectedId}
                onChange={(event) => {
                  const found = outstandingAdvances.find(
                    (item) => item.id === event.target.value,
                  );
                  if (found) {
                    handleSelectAdvance(found);
                  } else {
                    setSelectedId("");
                    setAmount("");
                  }
                }}
                disabled={!canManage}
                className={inputClass}
              >
                <option value="">Select an outstanding advance…</option>
                {outstandingAdvances.map((advance) => (
                  <option key={advance.id} value={advance.id}>
                    {advance.advanceCode} — {advance.employeeName} (
                    {formatTZS(advance.amount - advance.recovered)} left)
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field
            label="Amount (TZS)"
            required
            hint={
              selectedAdvance
                ? `Remaining: ${formatTZS(remainingBalance)}`
                : undefined
            }
          >
            <div className="flex gap-2">
              <Input
                type="number"
                min="1"
                max={selectedAdvance ? remainingBalance : undefined}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={!canManage || !selectedAdvance}
                placeholder="0"
              />
              {selectedAdvance && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={!canManage}
                  onClick={() => setAmount(String(remainingBalance))}
                >
                  Full
                </Button>
              )}
            </div>
          </Field>

          <Field label="Repayment date" required>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={!canManage}
            />
          </Field>

          <Field label="Method">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as RepaymentMethod)}
              disabled={!canManage}
              className={inputClass}
            >
              <option value="Payroll Deduction">Payroll Deduction</option>
              <option value="Manual">Manual</option>
              <option value="Both">Both</option>
            </select>
          </Field>

          <Field label="Reference">
            <Input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              disabled={!canManage}
              placeholder="Receipt or payroll ref"
            />
          </Field>

          <div className="sm:col-span-2">
            <Field label="Notes">
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={!canManage}
                placeholder="Optional repayment notes"
                className={`${inputClass} h-auto resize-none py-2.5`}
              />
            </Field>
          </div>
        </div>

        {selectedAdvance && (
          <div className="grid grid-cols-3 gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5 text-xs">
            <div>
              <span className="text-[var(--color-text-muted)]">Principal</span>
              <p className="mt-0.5 font-semibold tabular-nums text-[var(--color-text)]">
                {formatTZS(selectedAdvance.amount)}
              </p>
            </div>
            <div>
              <span className="text-[var(--color-text-muted)]">Recovered</span>
              <p className="mt-0.5 font-semibold tabular-nums text-[var(--color-success)]">
                {formatTZS(selectedAdvance.recovered)}
              </p>
            </div>
            <div>
              <span className="text-[var(--color-text-muted)]">Outstanding</span>
              <p className="mt-0.5 font-semibold tabular-nums text-[var(--color-text)]">
                {formatTZS(remainingBalance)}
              </p>
            </div>
          </div>
        )}

        <FormError message={error} />
        {success && (
          <p className="text-xs font-medium text-[var(--color-success)]">
            {success}
          </p>
        )}

        <div className="flex justify-end border-t border-[var(--color-border)] pt-4">
          <Button
            type="submit"
            loading={saving}
            disabled={!canManage || !selectedAdvance || !amount || saving}
          >
            <CheckCircle2 size={15} />
            Record Repayment
          </Button>
        </div>
      </form>

      {/* Right: Recoverable balances list */}
      <aside className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="border-b border-[var(--color-border)] px-5 py-4">
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            Recoverable Balances
          </h3>
          <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
            {outstandingAdvances.length} active advance
            {outstandingAdvances.length === 1 ? "" : "s"}
          </p>
        </div>

        {outstandingAdvances.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-[var(--color-text-muted)]">
            No disbursed advances awaiting repayment.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--color-border)]">
            {outstandingAdvances.map((advance) => {
              const left = advance.amount - advance.recovered;
              const isSelected = advance.id === selectedId;

              return (
                <li
                  key={advance.id}
                  className={`px-5 py-3.5 transition-colors ${
                    isSelected ? "bg-[var(--color-brand-soft)]" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--color-text)]">
                        {advance.employeeName}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                        <span className="font-mono">{advance.advanceCode}</span> ·{" "}
                        {advance.type}
                      </p>
                    </div>

                    <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--color-text)]">
                      {formatTZS(left)}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center gap-3 text-xs">
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleSelectAdvance(advance)}
                        className="font-medium text-[var(--color-brand)] hover:underline"
                      >
                        {isSelected ? "Selected" : "Select"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onViewDetails(advance)}
                      className="text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                    >
                      Details
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}
