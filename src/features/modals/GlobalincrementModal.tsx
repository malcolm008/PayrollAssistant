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
  SubmitGlobalIncrementPayload,
} from "../../types/increment";
import { IncrementHistoryList } from "./IncrementHistoryList";

export type { IncrementEmployee };

interface GlobalIncrementModalProps {
  employees: IncrementEmployee[];
  batches: SalaryIncrementBatch[];
  loading: boolean;
  canManage: boolean;
  canApprove: boolean;
  onClose: () => void;
  onApply: (payload: SubmitGlobalIncrementPayload) => Promise<SalaryIncrementBatch>;
  onApproveBatch: (batch: SalaryIncrementBatch) => Promise<void>;
  onRejectBatch: (batch: SalaryIncrementBatch, reason?: string) => Promise<void>;
}

export function GlobalIncrementModal({
  employees,
  batches,
  loading,
  canManage,
  canApprove,
  onClose,
  onApply,
  onApproveBatch,
  onRejectBatch,
}: GlobalIncrementModalProps) {
  const [tab, setTab] = useState<"new" | "history">("new");
  const [effectiveDate, setEffectiveDate] = useState(getTodayLocalDate);
  const [method, setMethod] = useState<IncrementMethod>("percentage");
  const [value, setValue] = useState(5);
  const [applyTo, setApplyTo] = useState<"all" | "department">("all");
  const [department, setDepartment] = useState("All Departments");
  const [employeeStatus, setEmployeeStatus] = useState<"Active" | "All">(
    "Active",
  );
  const [reason, setReason] = useState("Annual salary increment");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const departments = useMemo(
    () => [
      "All Departments",
      ...Array.from(
        new Set(employees.map((e) => e.department).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b)),
    ],
    [employees],
  );

  const affected = useMemo(() => {
    return employees.filter((employee) => {
      const matchesStatus =
        employeeStatus === "All" || employee.status === "Active";

      const matchesDepartment =
        applyTo === "all" ||
        department === "All Departments" ||
        employee.department === department;

      return matchesStatus && matchesDepartment;
    });
  }, [employees, applyTo, department, employeeStatus]);

  const previewTotals = useMemo(() => {
    let currentPayroll = 0;
    let estimatedIncrease = 0;
    let newPayroll = 0;

    for (const emp of affected) {
      const calc = computeIncrementAmounts(emp.basicSalary, method, value);
      currentPayroll += calc.previousSalary;
      estimatedIncrease += calc.increaseAmount;
      newPayroll += calc.newSalary;
    }

    return { currentPayroll, estimatedIncrease, newPayroll };
  }, [affected, method, value]);

  const globalBatches = useMemo(
    () => batches.filter((b) => b.kind === "global"),
    [batches],
  );

  const pendingCount = useMemo(
    () => globalBatches.filter((b) => b.status === "Pending").length,
    [globalBatches],
  );

  const handleSubmit = async () => {
    setError("");
    setNotice("");

    if (!effectiveDate) {
      setError("Please select an effective date.");
      return;
    }

    if (!Number.isFinite(value) || value <= 0) {
      setError("Increment value must be greater than zero.");
      return;
    }

    if (affected.length === 0) {
      setError("No employees match the selected filters.");
      return;
    }

    setSaving(true);
    try {
      const created = await onApply({
        effectiveDate,
        method,
        value,
        applyTo,
        department,
        employeeStatus,
        reason,
        affectedEmployees: affected,
      });

      setNotice(
        created.status === "Applied"
          ? `Global increment applied to ${created.affectedCount} employee(s).`
          : `Global increment submitted for approval (${created.affectedCount} employee(s)).`,
      );
      setTab("history");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to process global increment.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Global Increment" onClose={onClose} maxWidth="max-w-2xl">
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
            New Global Increment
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
          ) : (
            <div className="space-y-6">
              <div>
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-[var(--color-text-muted)]">
                  Increment Information
                </p>

                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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

                    <Field label="Employee Status">
                      <div className="relative">
                        <select
                          disabled={saving}
                          value={employeeStatus}
                          onChange={(e) =>
                            setEmployeeStatus(
                              e.target.value as "Active" | "All",
                            )
                          }
                          className={fieldSelectClass}
                        >
                          <option value="Active">Active Employees</option>
                          <option value="All">All Employees</option>
                        </select>
                        <ChevronDown
                          size={14}
                          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                        />
                      </div>
                    </Field>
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

                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Apply To">
                      <div className="relative">
                        <select
                          disabled={saving}
                          value={applyTo}
                          onChange={(e) =>
                            setApplyTo(e.target.value as "all" | "department")
                          }
                          className={fieldSelectClass}
                        >
                          <option value="all">All Employees</option>
                          <option value="department">By Department</option>
                        </select>
                        <ChevronDown
                          size={14}
                          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                        />
                      </div>
                    </Field>

                    <Field label="Department">
                      <div className="relative">
                        <select
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          disabled={saving || applyTo === "all"}
                          className={`${fieldSelectClass} disabled:opacity-50`}
                        >
                          {departments.map((item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          size={14}
                          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                        />
                      </div>
                    </Field>
                  </div>

                  <Field label="Reason / Notes">
                    <input
                      type="text"
                      disabled={saving}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g. Annual cost-of-living salary review"
                      className={fieldInputClass}
                    />
                  </Field>
                </div>
              </div>

              <div className="border-t border-[var(--color-border)] pt-5">
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-[var(--color-text-muted)]">
                  Preview
                </p>

                <div className="rounded-xl border border-[var(--color-brand)]/30 bg-[var(--color-brand-soft)] p-4">
                  <p className="text-sm font-semibold text-[var(--color-text)]">
                    {affected.length} employee{affected.length === 1 ? "" : "s"}{" "}
                    affected
                  </p>

                  <div className="mt-3 grid grid-cols-3 gap-4">
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--color-text-muted)]">
                        Current Payroll
                      </p>
                      <p className="mt-1 text-xs font-semibold tabular-nums text-[var(--color-text)]">
                        {formatIncrementCurrency(previewTotals.currentPayroll)}
                      </p>
                    </div>

                    <div>
                      <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--color-text-muted)]">
                        Est. Increase
                      </p>
                      <p className="mt-1 text-xs font-semibold tabular-nums text-[var(--color-success)]">
                        +{formatIncrementCurrency(previewTotals.estimatedIncrease)}
                      </p>
                    </div>

                    <div>
                      <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--color-text-muted)]">
                        New Payroll
                      </p>
                      <p className="mt-1 text-xs font-semibold tabular-nums text-[var(--color-text)]">
                        {formatIncrementCurrency(previewTotals.newPayroll)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-[var(--color-border)] pt-5">
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  {canApprove
                    ? "Updates employee basic salaries immediately."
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
                    disabled={saving || affected.length === 0}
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
              batches={globalBatches}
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
