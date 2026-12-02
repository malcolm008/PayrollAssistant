import { useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, FileText, Info } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Field, FormError, inputClass } from "../../components/ui/RecordModal";
import { useAdvances } from "../../hooks/useAdvances";
import { useEmployees } from "../../hooks/useEmployees";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import type { RepaymentMethod } from "../../types/advance";

interface AdvanceFormProps {
  onCancel: () => void;
  onCreated: () => void;
}

const REPAYMENT_METHODS: RepaymentMethod[] = [
  "Payroll Deduction",
  "Manual",
  "Both",
];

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
    configuredTypes[0]?.id ?? "",
  );
  const [amount, setAmount] = useState("");
  const [installments, setInstallments] = useState("1");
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

  const activeType = useMemo(
    () =>
      configuredTypes.find((item) => item.id === selectedTypeId) ??
      configuredTypes[0] ??
      null,
    [configuredTypes, selectedTypeId],
  );

  const selectedEmployee = useMemo(
    () =>
      employeeId !== "manual"
        ? activeEmployees.find((item) => item.id === employeeId) ?? null
        : null,
    [activeEmployees, employeeId],
  );

  const handleTypeChange = (typeId: string) => {
    setSelectedTypeId(typeId);
    setError("");
    const found = configuredTypes.find((item) => item.id === typeId);
    if (found) {
      setRepaymentMethod(found.repaymentMethod);
      if (
        found.maxInstallments &&
        Number(installments) > found.maxInstallments
      ) {
        setInstallments(String(found.maxInstallments));
      }
    }
  };

  const numericAmount = Number(amount) || 0;
  const numericInstallments = Math.max(1, Math.round(Number(installments) || 1));
  const installmentAmount =
    numericAmount > 0 ? Math.round(numericAmount / numericInstallments) : 0;

  const requiresApproval = activeType ? activeType.requiresApproval : true;

  const submit = async (mode: "draft" | "register") => {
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
    const basicSalary = selectedEmployee
      ? Number(selectedEmployee.salary || 0)
      : Number(manualSalary || 0);

    if (!employeeName) {
      setError("Select an employee or enter the employee name.");
      return;
    }

    if (!activeType) {
      setError(
        "No active advance types are configured. Add one under Payroll Configuration → Advance Types first.",
      );
      return;
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Enter an advance amount greater than zero.");
      return;
    }

    if (
      activeType.maxAmount !== undefined &&
      activeType.maxAmount > 1 &&
      numericAmount > activeType.maxAmount
    ) {
      setError(
        `${activeType.name} has a maximum limit of ${formatTZS(activeType.maxAmount)}.`,
      );
      return;
    }

    if (
      activeType.maxInstallments !== undefined &&
      numericInstallments > activeType.maxInstallments
    ) {
      setError(
        `${activeType.name} allows at most ${activeType.maxInstallments} installment(s).`,
      );
      return;
    }

    if (!firstDeductionMonth) {
      setError("Choose the first deduction month.");
      return;
    }

    const initialStatus =
      mode === "draft"
        ? "Draft"
        : requiresApproval
          ? "Pending Approval"
          : "Approved";

    setSaving(true);

    try {
      await createAdvance(
        {
          payrollPeriodId:     activePeriod?.id,
          advanceTypeId:       activeType.id,
          employeeNumber,
          employeeName,
          department,
          position,
          basicSalary,
          type:                activeType.name,
          amount:              numericAmount,
          repaymentMethod,
          installments:        numericInstallments,
          installmentAmount,
          firstDeductionMonth,
          requestDate,
          reason:              reason.trim() || `${activeType.name} request`,
          notes:               notes.trim() || undefined,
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
          <p className="text-xs text-[var(--color-text-secondary)]">
            Record a new employee advance using configured advance type rules.
          </p>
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
                    {emp.employeeNumber} — {emp.name} {emp.surname} ({emp.department})
                  </option>
                ))}
                <option value="manual">Enter employee details manually</option>
              </select>
            </Field>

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
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Advance Details
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Advance type" required>
                <select
                  value={activeType?.id ?? ""}
                  onChange={(e) => handleTypeChange(e.target.value)}
                  disabled={advanceTypesLoading || configuredTypes.length === 0}
                  className={inputClass}
                >
                  {advanceTypesLoading ? (
                    <option value="">Loading advance types…</option>
                  ) : configuredTypes.length === 0 ? (
                    <option value="">No active advance types configured</option>
                  ) : (
                    configuredTypes.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name} ({type.code})
                      </option>
                    ))
                  )}
                </select>
              </Field>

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

              <Field label="Amount (TZS)" required>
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
                  activeType?.maxInstallments
                    ? `Max ${activeType.maxInstallments} month(s) for ${activeType.name}`
                    : undefined
                }
              >
                <Input
                  type="number"
                  min="1"
                  max={activeType?.maxInstallments}
                  value={installments}
                  onChange={(e) => setInstallments(e.target.value)}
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
              onClick={() => submit("draft")}
              disabled={saving || configuredTypes.length === 0}
            >
              <FileText size={15} />
              Save as Draft
            </Button>

            <Button
              type="button"
              onClick={() => submit("register")}
              loading={saving}
              disabled={saving || configuredTypes.length === 0}
            >
              <CheckCircle2 size={15} />
              {requiresApproval ? "Register (Requires Approval)" : "Register Advance"}
            </Button>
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
                  {requiresApproval ? "Pending Approval" : "Approved"}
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
                <li>• Default method: {activeType.repaymentMethod}</li>
                <li>
                  • Max installments:{" "}
                  {activeType.maxInstallments
                    ? `${activeType.maxInstallments} months`
                    : "No limit"}
                </li>
                <li>
                  • Max amount:{" "}
                  {activeType.maxAmount !== undefined
                    ? activeType.maxAmount <= 1
                      ? `${Math.round(activeType.maxAmount * 100)}% of salary`
                      : formatTZS(activeType.maxAmount)
                    : "No limit"}
                </li>
                <li>
                  • Approval:{" "}
                  {activeType.requiresApproval ? "Required" : "Not required"}
                </li>
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
