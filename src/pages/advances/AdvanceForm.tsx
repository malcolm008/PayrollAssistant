import { useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, FileText, Info, ShieldAlert } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Field, FormError, inputClass } from "../../components/ui/RecordModal";
import { useAdvances } from "../../hooks/useAdvances";
import { useAuth } from "../../hooks/useAuth";
import { useEmployees } from "../../hooks/useEmployees";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import { canApproveTask } from "../../lib/permissions";
import type { RepaymentMethod } from "../../types/advance";
import { resolveAdvanceMaxLimit } from "../../types/advanceTypes";

interface AdvanceFormProps {
  onCancel: () => void;
  onCreated: () => void;
}

const REPAYMENT_METHODS: RepaymentMethod[] = [
  "Payroll Deduction",
  "Manual",
  "Both",
];

const CUSTOM_TYPE_ID = "__custom__";

const formatTZS = (value: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value || 0);

export default function AdvanceForm({
  onCancel,
  onCreated,
}: AdvanceFormProps) {
  const { user } = useAuth();
  const canApproveAdvance = canApproveTask(user, "advance");
  const {
    advanceTypes,
    advanceTypesLoading,
    createAdvance,
  } = useAdvances();
  const { employees } = useEmployees();
  const { activePeriod } = usePayrollPeriod();

  const configuredTypes = useMemo(
    () => advanceTypes.filter((item) => item.active),
    [advanceTypes],
  );

  const activeEmployees = useMemo(
    () => employees.filter((item) => item.status === "Active"),
    [employees],
  );

  const defaultMonth = activePeriod
    ? activePeriod.startDate.slice(0, 7)
    : new Date().toISOString().slice(0, 7);

  const [employeeId, setEmployeeId] = useState(
    activeEmployees.length > 0 ? activeEmployees[0].id : "manual",
  );
  const [manualNumber, setManualNumber] = useState("");
  const [manualName, setManualName] = useState("");
  const [manualDepartment, setManualDepartment] = useState("");
  const [manualPosition, setManualPosition] = useState("");
  const [manualSalary, setManualSalary] = useState("");

  const [selectedTypeId, setSelectedTypeId] = useState(
    configuredTypes[0]?.id ?? CUSTOM_TYPE_ID,
  );
  const [customTypeName, setCustomTypeName] = useState("");
  const [overridePolicy, setOverridePolicy] = useState(false);

  const [amount, setAmount] = useState("");
  const [installments, setInstallments] = useState("1");
  const [customInstallmentAmount, setCustomInstallmentAmount] = useState("");
  const [repaymentMethod, setRepaymentMethod] = useState<RepaymentMethod>(
    configuredTypes[0]?.repaymentMethod ?? "Payroll Deduction",
  );
  const [firstDeductionMonth, setFirstDeductionMonth] = useState(defaultMonth);
  const [requestDate, setRequestDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isCustomType = selectedTypeId === CUSTOM_TYPE_ID;

  const activeType = useMemo(() => {
    if (isCustomType) return null;
    return (
      configuredTypes.find((item) => item.id === selectedTypeId) ??
      configuredTypes[0] ??
      null
    );
  }, [configuredTypes, isCustomType, selectedTypeId]);

  const selectedEmployee = useMemo(
    () =>
      employeeId !== "manual"
        ? activeEmployees.find((item) => item.id === employeeId) ?? null
        : null,
    [activeEmployees, employeeId],
  );

  const effectiveSalary = selectedEmployee
    ? Number(selectedEmployee.salary || 0)
    : Number(manualSalary || 0);

  const maxCapInfo = useMemo(() => {
    if (!activeType) return { limitTzs: null, isPercent: false, percentValue: null };
    return resolveAdvanceMaxLimit(activeType, effectiveSalary);
  }, [activeType, effectiveSalary]);

  const handleTypeChange = (typeId: string) => {
    setSelectedTypeId(typeId);
    setError("");
    if (typeId === CUSTOM_TYPE_ID) return;

    const found = configuredTypes.find((item) => item.id === typeId);
    if (found) {
      setRepaymentMethod(found.repaymentMethod);
      if (
        found.maxInstallments &&
        Number(installments) > found.maxInstallments &&
        !overridePolicy
      ) {
        setInstallments(String(found.maxInstallments));
      }
    }
  };

  const numericAmount = Number(amount) || 0;
  const numericInstallments = Math.max(1, Math.round(Number(installments) || 1));
  const installmentAmount = useMemo(() => {
    if (customInstallmentAmount.trim()) {
      const parsed = Number(customInstallmentAmount);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return numericAmount > 0
      ? Math.round(numericAmount / numericInstallments)
      : 0;
  }, [customInstallmentAmount, numericAmount, numericInstallments]);

  const requiresApproval = activeType ? activeType.requiresApproval : true;
  const policyLockedRepayment =
    Boolean(activeType) &&
    !overridePolicy &&
    activeType?.repaymentMethod !== "Both";

  const availableRepaymentMethods: RepaymentMethod[] =
    activeType && !overridePolicy
      ? activeType.repaymentMethod === "Both"
        ? REPAYMENT_METHODS
        : [activeType.repaymentMethod]
      : REPAYMENT_METHODS;

  const submit = async (
    mode: "draft" | "register" | "approve_now",
  ) => {
    if (saving) return;
    setError("");

    const employeeName = selectedEmployee
      ? `${selectedEmployee.name} ${selectedEmployee.surname}`.trim()
      : manualName.trim();
    const employeeNumber = selectedEmployee
      ? selectedEmployee.employeeNumber
      : manualNumber.trim();
    const department = selectedEmployee
      ? selectedEmployee.department
      : manualDepartment.trim();
    const position = selectedEmployee
      ? selectedEmployee.jobTitle
      : manualPosition.trim();

    const typeLabel = activeType
      ? activeType.name
      : customTypeName.trim();

    if (!employeeName) {
      setError("Select an employee or enter the employee name.");
      return;
    }

    if (!typeLabel) {
      setError("Select an active advance type or enter a custom advance name.");
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Enter an advance amount greater than zero.");
      return;
    }

    if (activeType && !overridePolicy) {
      if (
        maxCapInfo.limitTzs !== null &&
        maxCapInfo.limitTzs > 0 &&
        numericAmount > maxCapInfo.limitTzs
      ) {
        const capDesc = maxCapInfo.isPercent
          ? `${maxCapInfo.percentValue}% of salary (${formatTZS(maxCapInfo.limitTzs)})`
          : formatTZS(maxCapInfo.limitTzs);
        setError(
          `${activeType.name} limit is ${capDesc}. Enable policy override to bypass.`,
        );
        return;
      }

      if (
        activeType.maxInstallments !== undefined &&
        numericInstallments > activeType.maxInstallments
      ) {
        setError(
          `${activeType.name} allows at most ${activeType.maxInstallments} installment(s). Enable policy override to bypass.`,
        );
        return;
      }

      if (
        activeType.repaymentMethod !== "Both" &&
        repaymentMethod !== activeType.repaymentMethod
      ) {
        setError(
          `${activeType.name} requires "${activeType.repaymentMethod}" repayment unless policy override is enabled.`,
        );
        return;
      }
    }

    if (!firstDeductionMonth) {
      setError("Choose the first deduction month.");
      return;
    }

    const initialStatus: "Draft" | "Pending Approval" | "Paid" =
      mode === "draft"
        ? "Draft"
        : mode === "approve_now" || !requiresApproval
          ? "Paid"
          : "Pending Approval";

    const auditNote = overridePolicy
      ? `[Policy Override] ${notes.trim()}`.trim()
      : notes.trim();

    setSaving(true);

    try {
      await createAdvance(
        {
          payrollPeriodId:     activePeriod?.id,
          advanceTypeId:       activeType?.id,
          employeeNumber,
          employeeName,
          department,
          position,
          basicSalary:         effectiveSalary,
          type:                typeLabel,
          amount:              numericAmount,
          repaymentMethod,
          installments:        numericInstallments,
          installmentAmount,
          firstDeductionMonth,
          requestDate,
          reason:              reason.trim() || `${typeLabel} request`,
          notes:               auditNote || undefined,
        },
        initialStatus === "Pending Approval",
        initialStatus,
      );

      onCreated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to register advance.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          aria-label="Back to advance register"
        >
          <ArrowLeft size={16} />
        </button>

        <div>
          <h2 className="text-lg font-semibold text-[var(--color-text)]">
            Register Advance
          </h2>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Left: Form */}
        <div className="space-y-6 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          {/* Employee */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Employee
            </h3>

            <Field label="Select employee" required>
              <select
                value={employeeId}
                onChange={(event) => setEmployeeId(event.target.value)}
                className={inputClass}
              >
                {activeEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employeeNumber} — {emp.name} {emp.surname} (
                    {emp.department || "No dept"})
                  </option>
                ))}
                <option value="manual">Enter employee details manually</option>
              </select>
            </Field>

            {selectedEmployee && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 text-xs text-[var(--color-text-secondary)]">
                <span>
                  {selectedEmployee.department || "Unassigned"} ·{" "}
                  {selectedEmployee.jobTitle || "Staff"}
                </span>
                <span className="font-mono font-semibold text-[var(--color-text)]">
                  Basic Salary: {formatTZS(effectiveSalary)}
                </span>
              </div>
            )}

            {employeeId === "manual" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Employee name" required>
                  <Input
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="e.g. Amina Hassan"
                  />
                </Field>
                <Field label="Employee number">
                  <Input
                    value={manualNumber}
                    onChange={(e) => setManualNumber(e.target.value)}
                    placeholder="e.g. EMP-001"
                  />
                </Field>
                <Field label="Department">
                  <Input
                    value={manualDepartment}
                    onChange={(e) => setManualDepartment(e.target.value)}
                    placeholder="e.g. Finance"
                  />
                </Field>
                <Field label="Basic salary (TZS)">
                  <Input
                    type="number"
                    min="0"
                    value={manualSalary}
                    onChange={(e) => setManualSalary(e.target.value)}
                    placeholder="0"
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Position">
                    <Input
                      value={manualPosition}
                      onChange={(e) => setManualPosition(e.target.value)}
                      placeholder="e.g. Accountant"
                    />
                  </Field>
                </div>
              </div>
            )}
          </div>

          <hr className="border-[var(--color-border)]" />

          {/* Advance Type & Terms */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Advance Details &amp; Policy
              </h3>

              {activeType && (
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={overridePolicy}
                    onChange={(e) => setOverridePolicy(e.target.checked)}
                    className="accent-[var(--color-brand)]"
                  />
                  Override type limits
                </label>
              )}
            </div>

            {overridePolicy && (
              <div className="flex items-center gap-2 rounded-lg border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 px-3 py-2 text-xs text-[var(--color-warning)]">
                <ShieldAlert size={14} className="shrink-0" />
                Manual policy override enabled — limits and repayment method
                constraints from {activeType?.name} are unlocked.
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Advance type" required>
                <select
                  value={isCustomType ? CUSTOM_TYPE_ID : activeType?.id ?? CUSTOM_TYPE_ID}
                  onChange={(e) => handleTypeChange(e.target.value)}
                  disabled={advanceTypesLoading}
                  className={inputClass}
                >
                  {advanceTypesLoading && (
                    <option value="">Loading advance types…</option>
                  )}
                  {configuredTypes.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.name} ({type.code})
                    </option>
                  ))}
                  <option value={CUSTOM_TYPE_ID}>
                    Custom / Manual Advance Type
                  </option>
                </select>
              </Field>

              {isCustomType ? (
                <Field label="Custom advance type name" required>
                  <Input
                    value={customTypeName}
                    onChange={(e) => setCustomTypeName(e.target.value)}
                    placeholder="e.g. Medical Emergency Advance"
                  />
                </Field>
              ) : (
                <Field
                  label="Repayment method"
                  required
                  hint={
                    policyLockedRepayment
                      ? `Fixed by ${activeType?.name} policy`
                      : undefined
                  }
                >
                  <select
                    value={repaymentMethod}
                    disabled={policyLockedRepayment}
                    onChange={(e) =>
                      setRepaymentMethod(e.target.value as RepaymentMethod)
                    }
                    className={inputClass}
                  >
                    {availableRepaymentMethods.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              {isCustomType && (
                <Field label="Repayment method" required>
                  <select
                    value={repaymentMethod}
                    onChange={(e) =>
                      setRepaymentMethod(e.target.value as RepaymentMethod)
                    }
                    className={inputClass}
                  >
                    {REPAYMENT_METHODS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              <Field
                label="Amount (TZS)"
                required
                hint={
                  maxCapInfo.limitTzs !== null && !overridePolicy
                    ? `Policy cap: ${formatTZS(maxCapInfo.limitTzs)}`
                    : undefined
                }
              >
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                />
              </Field>

              <Field
                label="Installments (months)"
                hint={
                  activeType?.maxInstallments && !overridePolicy
                    ? `Max ${activeType.maxInstallments} month(s)`
                    : undefined
                }
              >
                <Input
                  type="number"
                  min="1"
                  max={!overridePolicy ? activeType?.maxInstallments : undefined}
                  value={installments}
                  onChange={(e) => setInstallments(e.target.value)}
                />
              </Field>

              <Field
                label="Monthly installment override (optional)"
                hint="Leave blank to divide evenly"
              >
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={customInstallmentAmount}
                  onChange={(e) => setCustomInstallmentAmount(e.target.value)}
                  placeholder={
                    numericAmount > 0
                      ? String(Math.round(numericAmount / numericInstallments))
                      : "Auto"
                  }
                />
              </Field>

              <Field label="First deduction month" required>
                <Input
                  type="month"
                  value={firstDeductionMonth}
                  onChange={(e) => setFirstDeductionMonth(e.target.value)}
                />
              </Field>

              <Field label="Request date" required>
                <Input
                  type="date"
                  value={requestDate}
                  onChange={(e) => setRequestDate(e.target.value)}
                />
              </Field>
            </div>

            <Field label="Reason">
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Brief reason for advance request"
              />
            </Field>

            <Field label="Notes">
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional internal notes"
                className={`${inputClass} h-auto resize-none py-2.5`}
              />
            </Field>
          </div>

          <FormError message={error} />

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)] pt-5">
            <Button
              type="button"
              variant="ghost"
              onClick={onCancel}
              disabled={saving}
            >
              Cancel
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={() => void submit("draft")}
              disabled={saving}
            >
              <FileText size={15} />
              Save Draft
            </Button>

            <Button
              type="button"
              variant={requiresApproval && canApproveAdvance ? "outline" : "primary"}
              onClick={() => void submit("register")}
              loading={saving}
              disabled={saving}
            >
              <CheckCircle2 size={15} />
              {requiresApproval
                ? "Submit for Approval"
                : "Register & Activate"}
            </Button>

            {requiresApproval && canApproveAdvance && (
              <Button
                type="button"
                onClick={() => void submit("approve_now")}
                loading={saving}
                disabled={saving}
              >
                <CheckCircle2 size={15} />
                Approve &amp; Activate Now
              </Button>
            )}
          </div>
        </div>

        {/* Right: Summary & Configured Type Rules */}
        <aside className="space-y-4">
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
            <h3 className="text-sm font-semibold text-[var(--color-text)]">
              Summary
            </h3>

            <dl className="mt-4 divide-y divide-[var(--color-border)] text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--color-text-muted)]">Payroll period</dt>
                <dd className="font-medium text-[var(--color-text)]">
                  {activePeriod?.name ?? "Not set"}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--color-text-muted)]">Advance amount</dt>
                <dd className="font-semibold tabular-nums text-[var(--color-text)]">
                  {formatTZS(numericAmount)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--color-text-muted)]">Monthly deduction</dt>
                <dd className="font-semibold tabular-nums text-[var(--color-brand)]">
                  {formatTZS(installmentAmount)} / mo
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--color-text-muted)]">On register</dt>
                <dd className="font-medium text-[var(--color-text)]">
                  {requiresApproval ? "Pending Approval" : "Paid (Active)"}
                </dd>
              </div>
            </dl>
          </div>

          {activeType && (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text)]">
                <Info size={14} className="text-[var(--color-brand)]" />
                {activeType.name} Policy
              </div>

              {activeType.description && (
                <p className="mt-2 text-xs leading-5 text-[var(--color-text-secondary)]">
                  {activeType.description}
                </p>
              )}

              <ul className="mt-3 space-y-1.5 text-xs text-[var(--color-text-muted)]">
                <li>• Repayment rule: {activeType.repaymentMethod}</li>
                <li>
                  • Max installments:{" "}
                  {activeType.maxInstallments
                    ? `${activeType.maxInstallments} month(s)`
                    : "No limit"}
                </li>
                <li>
                  • Max amount:{" "}
                  {maxCapInfo.limitTzs !== null
                    ? maxCapInfo.isPercent
                      ? `${maxCapInfo.percentValue}% of salary (${formatTZS(maxCapInfo.limitTzs)})`
                      : formatTZS(maxCapInfo.limitTzs)
                    : "No limit"}
                </li>
                <li>
                  • Approval:{" "}
                  {activeType.requiresApproval
                    ? "Required before payroll deduction"
                    : "Not required (auto-active)"}
                </li>
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
