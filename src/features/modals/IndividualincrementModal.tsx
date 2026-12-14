import { ChevronDown, Loader2, Percent } from "lucide-react";
import { useMemo, useState } from "react";

import {
  Field,
  ModalShell,
  fieldInputClass,
  fieldSelectClass,
} from "../../components/ui/ModalShell";
import {
  computeIncrementAmounts,
  formatIncrementCurrency,
  getTodayLocalDate,
} from "../../services/increments";
import type {
  IncrementEmployee,
  IncrementMethod,
  SalaryIncrementBatch,
  SubmitIndividualIncrementPayload,
} from "../../types/increment";
import { IncrementHistoryList } from "./IncrementHistoryList";

interface IndividualIncrementModalProps {
  employees: IncrementEmployee[];
  defaultEmployeeId?: string;
  batches: SalaryIncrementBatch[];
  loading: boolean;
  canManage: boolean;
  canApprove: boolean;
  onClose: () => void;
  onApply: (
    payload: SubmitIndividualIncrementPayload,
  ) => Promise<SalaryIncrementBatch>;
  onApproveBatch: (batch: SalaryIncrementBatch) => Promise<void>;
  onRejectBatch: (batch: SalaryIncrementBatch, reason?: string) => Promise<void>;
}

export function IndividualIncrementModal({
  employees,
  defaultEmployeeId,
  batches,
  loading,
  canManage,
  canApprove,
  onClose,
  onApply,
  onApproveBatch,
  onRejectBatch,
}: IndividualIncrementModalProps) {
  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === "Active"),
    [employees],
  );

  const [tab, setTab] = useState<"new" | "history">("new");
  const [employeeId, setEmployeeId] = useState(
    defaultEmployeeId ?? activeEmployees[0]?.id ?? "",
  );
  const [method, setMethod] = useState<IncrementMethod>("percentage");
  const [value, setValue] = useState(10);
  const [effectiveDate, setEffectiveDate] = useState(getTodayLocalDate);
  const [reason, setReason] = useState("Annual salary adjustment");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const employee = useMemo(
    () =>
      activeEmployees.find((e) => e.id === employeeId) ??
      activeEmployees[0] ??
      null,
    [activeEmployees, employeeId],
  );

  const calc = useMemo(
    () =>
      computeIncrementAmounts(employee?.basicSalary ?? 0, method, value),
    [employee, method, value],
  );

  const individualBatches = useMemo(
    () => batches.filter((b) => b.kind === "individual"),
    [batches],
  );

  const pendingCount = useMemo(
    () => individualBatches.filter((b) => b.status === "Pending").length,
    [individualBatches],
  );

  const handleSubmit = async () => {
    setError("");
    setNotice("");

    if (!employee) {
      setError("Please select an active employee.");
      return;
    }

    if (!effectiveDate) {
      setError("Please select an effective date.");
      return;
    }

    if (!Number.isFinite(value) || value <= 0) {
      setError("Increment value must be greater than zero.");
      return;
    }

    setSaving(true);
    try {
      const created = await onApply({
        employee,
        method,
        value,
        effectiveDate,
        reason,
      });

      setNotice(
        created.status === "Applied"
          ? `Increment applied to ${employee.name} (${formatIncrementCurrency(calc.newSalary)}).`
          : `Increment for ${employee.name} submitted for approval.`,
      );
      setTab("history");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to process individual increment.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title="Individual Increment"
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        {/* Tabs */}
        <div className="flex gap-6 border-b border-[var(--color-border)]">
          <button
            type="button"
            onClick={() => setTab("new")}
            className={`-mb-px border-b-2 pb-2.5 text-xs font-medium transition-colors sm:text-sm ${
              tab === "new"
                ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
                : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
            }`}
          >
            New Individual Increment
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
            History &amp; Approvals
            {pendingCount > 0 && (
              <span className="ml-2 rounded-full bg-[var(--color-warning)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-warning)]">
                {pendingCount}
              </span>
            )}
          </button>
        </div>

        {notice && (
          <div className="rounded-xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-4 py-3 text-xs text-[var(--color-success)]">
            {notice}
          </div>
        )}

        {tab === "new" ? (
          !canManage && !canApprove ? (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-5 text-xs text-[var(--color-text-secondary)]">
              You do not have permission to create salary increments. Switch to
              History &amp; Approvals to view recorded increments.
            </div>
          ) : activeEmployees.length === 0 ? (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-5 text-center text-xs text-[var(--color-text-secondary)]">
              No active employees found. Add active employees under Employees
              first.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-4">
                <Field label="Employee">
                  <div className="relative">
                    <select
                      disabled={saving}
                      value={employee?.id ?? ""}
                      onChange={(e) => {
                        setEmployeeId(e.target.value);
                        if (error) setError("");
                      }}
                      className={fieldSelectClass}
                    >
                      {activeEmployees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                          {e.employeeNumber ? ` (${e.employeeNumber})` : ""}
                          {e.department ? ` — ${e.department}` : ""}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={14}
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                  </div>
                </Field>

                <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3">
                  <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--color-text-muted)]">
                    Current Basic Salary
                  </p>
                  <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--color-text)]">
                    {formatIncrementCurrency(
                      calc.previousSalary,
                      employee?.currency || "TZS",
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <Field label="Increment Method">
                    <div className="relative">
                      <select
                        disabled={saving}
                        value={method}
                        onChange={(e) =>
                          setMethod(e.target.value as IncrementMethod)
                        }
                        className={fieldSelectClass}
                      >
                        <option value="percentage">Percentage</option>
                        <option value="fixed">Fixed Amount</option>
                      </select>
                      <ChevronDown
                        size={14}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                      />
                    </div>
                  </Field>

                  <Field
                    label={
                      method === "percentage"
                        ? "Increment Value (%)"
                        : "Increment Value (TZS)"
                    }
                  >
                    <div className="relative">
                      <input
                        type="number"
                        min={0}
                        disabled={saving}
                        step={method === "percentage" ? 0.5 : 10000}
                        value={value}
                        onChange={(e) => {
                          setValue(Number(e.target.value));
                          if (error) setError("");
                        }}
                        className={fieldInputClass}
                      />
                      {method === "percentage" && (
                        <Percent
                          size={13}
                          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                        />
                      )}
                    </div>
                  </Field>
                </div>

                <Field label="Effective Date">
                  <input
                    type="date"
                    disabled={saving}
                    value={effectiveDate}
                    onChange={(e) => {
                      setEffectiveDate(e.target.value);
                      if (error) setError("");
                    }}
                    className={fieldInputClass}
                  />
                </Field>

                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--color-brand)]/30 bg-[var(--color-brand-soft)] px-4 py-3">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--color-brand)]">
                      New Basic Salary
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--color-text)]">
                      {formatIncrementCurrency(
                        calc.newSalary,
                        employee?.currency || "TZS",
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--color-text-muted)]">
                      Monthly Increase
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--color-success)]">
                      +
                      {formatIncrementCurrency(
                        calc.increaseAmount,
                        employee?.currency || "TZS",
                      )}
                    </p>
                  </div>
                </div>

                <Field label="Reason">
                  <textarea
                    disabled={saving}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={3}
                    className="w-full resize-none rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  />
                </Field>
              </div>

              {error && (
                <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-[var(--color-border)] pt-5">
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  {canApprove
                    ? "Updates employee basic salary immediately."
                    : "Requires increment approver authorization."}
                </span>

                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={onClose}
                    className="rounded-lg border border-[var(--color-border-strong)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={saving || !employee}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-brand)] px-4 py-2 text-xs font-semibold text-[var(--color-bg)] transition-opacity hover:opacity-90 disabled:opacity-40"
                  >
                    {saving && <Loader2 size={13} className="animate-spin" />}
                    {canApprove ? "Apply Increment" : "Submit for Approval"}
                  </button>
                </div>
              </div>
            </div>
          )
        ) : (
          <>
            <IncrementHistoryList
              batches={individualBatches}
              loading={loading}
              canApprove={canApprove}
              onApprove={onApproveBatch}
              onReject={onRejectBatch}
            />
            <div className="flex justify-end border-t border-[var(--color-border)] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--color-border-strong)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
              >
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </ModalShell>
  );
}
