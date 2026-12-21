import { Info, Loader2, ShieldAlert, X } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "../../components/ui/Button";
import { useEmployees } from "../../hooks/useEmployees";
import { useLoanTypes } from "../../hooks/useLoanTypes";
import { createLoanRow, type CreateLoanPayload } from "../../services/loans";
import {
  LOAN_CATEGORY_LABELS,
  LOAN_DEDUCTION_MODE_LABELS,
  type LoanCategory,
  type LoanDeductionMode,
  type LoanRecord,
  type LoanRepaymentMethod,
} from "../../types/loan";

interface LoanFormModalProps {
  companyId: string;
  userId?: string;
  userName?: string;
  payrollPeriodId?: string;
  defaultMonth: string;
  canApprove: boolean;
  onCreated: (loan: LoanRecord) => void;
  onClose: () => void;
}

const REPAYMENT_METHODS: LoanRepaymentMethod[] = [
  "Payroll Deduction",
  "Manual",
  "Both",
];

const formatTZS = (n: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(n || 0);

export function LoanFormModal({
  companyId,
  userId,
  userName,
  payrollPeriodId,
  defaultMonth,
  canApprove,
  onCreated,
  onClose,
}: LoanFormModalProps) {
  const { employees } = useEmployees();
  const { loanTypes } = useLoanTypes();

  const activeEmployees = useMemo(
    () =>
      employees
        .filter((e) => e.status === "Active")
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name) || a.surname.localeCompare(b.surname),
        ),
    [employees],
  );

  const activeLoanTypes = useMemo(
    () => loanTypes.filter((t) => t.active),
    [loanTypes],
  );

  const [selectedEmpId, setSelectedEmpId] = useState("");
  const [manualEmpNumber, setManualEmpNumber] = useState("");
  const [manualEmpName, setManualEmpName] = useState("");
  const [manualDepartment, setManualDepartment] = useState("");
  const [manualJobTitle, setManualJobTitle] = useState("");
  const [manualBasicSalary, setManualBasicSalary] = useState("");

  const [selectedLoanTypeId, setSelectedLoanTypeId] = useState(
    () => activeLoanTypes[0]?.id ?? "",
  );
  const [overridePolicy, setOverridePolicy] = useState(false);

  const initialType = activeLoanTypes[0] ?? null;

  const [loanCategory, setLoanCategory] = useState<LoanCategory>(
    initialType?.loanCategory ?? "in_house",
  );
  const [loanTypeName, setLoanTypeName] = useState(
    initialType?.name ?? "Staff Loan",
  );
  const [lenderName, setLenderName] = useState(
    initialType?.defaultLenderName?.trim() || "Company",
  );
  const [externalReference, setExternalReference] = useState("");
  const [remittanceAccount, setRemittanceAccount] = useState("");

  const [principalAmount, setPrincipalAmount] = useState("");
  const [interestRate, setInterestRate] = useState(
    initialType?.interestRate !== undefined
      ? String(initialType.interestRate)
      : "0",
  );
  const [customTotalRepayable, setCustomTotalRepayable] = useState("");

  const [repaymentMethod, setRepaymentMethod] = useState<LoanRepaymentMethod>(
    initialType?.repaymentMethod ?? "Payroll Deduction",
  );
  const [deductionMode, setDeductionMode] = useState<LoanDeductionMode>(
    initialType?.defaultDeductionMode ?? "fixed_amount",
  );
  const [deductionPercent, setDeductionPercent] = useState(
    initialType?.defaultDeductionPercent
      ? String(initialType.defaultDeductionPercent)
      : "15",
  );
  const [installments, setInstallments] = useState(
    initialType?.maxInstallments ? String(initialType.maxInstallments) : "12",
  );
  const [customMonthlyDeduction, setCustomMonthlyDeduction] = useState("");
  const [firstDeductionMonth, setFirstDeductionMonth] = useState(defaultMonth);
  const [applicationDate, setApplicationDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [purpose, setPurpose] = useState("");
  const [notes, setNotes] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isManualEmployee = selectedEmpId === "__manual__";
  const selectedEmployee = useMemo(
    () =>
      !isManualEmployee
        ? activeEmployees.find((e) => e.id === selectedEmpId) ?? null
        : null,
    [activeEmployees, isManualEmployee, selectedEmpId],
  );

  const selectedLoanType = useMemo(
    () => activeLoanTypes.find((t) => t.id === selectedLoanTypeId) ?? null,
    [activeLoanTypes, selectedLoanTypeId],
  );

  const effectiveBasicSalary = isManualEmployee
    ? Number(manualBasicSalary || 0)
    : Number(selectedEmployee?.salary || 0);

  const principalNum = Math.max(0, Number(principalAmount || 0));
  const rateNum = Math.max(0, Number(interestRate || 0));
  const installmentsNum = Math.max(1, Math.round(Number(installments || 1)));

  const computedTotalRepayable = useMemo(() => {
    if (customTotalRepayable.trim()) {
      const parsed = Number(customTotalRepayable);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    if (principalNum <= 0) return 0;
    const interest = principalNum * (rateNum / 100) * (installmentsNum / 12);
    return Math.round((principalNum + interest) * 100) / 100;
  }, [customTotalRepayable, installmentsNum, principalNum, rateNum]);

  const computedMonthlyAmount = useMemo(() => {
    if (deductionMode === "percent_basic" || deductionMode === "percent_gross") {
      const pct = Math.max(0, Number(deductionPercent || 0));
      return Math.round(effectiveBasicSalary * (pct / 100));
    }
    if (customMonthlyDeduction.trim()) {
      const parsed = Number(customMonthlyDeduction);
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
    if (computedTotalRepayable <= 0) return 0;
    return Math.ceil(computedTotalRepayable / installmentsNum);
  }, [
    computedTotalRepayable,
    customMonthlyDeduction,
    deductionMode,
    deductionPercent,
    effectiveBasicSalary,
    installmentsNum,
  ]);

  const policyLockedFields = Boolean(selectedLoanType) && !overridePolicy;
  const requiresApproval = selectedLoanType
    ? selectedLoanType.requiresApproval
    : true;

  const availableRepaymentMethods: LoanRepaymentMethod[] =
    selectedLoanType && !overridePolicy
      ? selectedLoanType.repaymentMethod === "Both"
        ? REPAYMENT_METHODS
        : [selectedLoanType.repaymentMethod]
      : REPAYMENT_METHODS;

  const applyLoanType = (typeId: string) => {
    setSelectedLoanTypeId(typeId);
    setError("");
    const found = activeLoanTypes.find((t) => t.id === typeId);
    if (!found) return;
    setLoanCategory(found.loanCategory ?? "in_house");
    setLoanTypeName(found.name);
    setLenderName(
      found.defaultLenderName?.trim() ||
        (found.loanCategory === "government"
          ? "Government Institution"
          : found.loanCategory === "third_party"
            ? "Partner Bank / Lender"
            : "Company"),
    );
    setRepaymentMethod(found.repaymentMethod);
    setDeductionMode(found.defaultDeductionMode ?? "fixed_amount");
    if (found.defaultDeductionPercent !== undefined) {
      setDeductionPercent(String(found.defaultDeductionPercent));
    }
    setInterestRate(
      found.interestRate !== undefined ? String(found.interestRate) : "0",
    );
    if (found.maxInstallments) {
      setInstallments(String(found.maxInstallments));
    }
  };

  const applyPreset = (preset: "company" | "heslb" | "bank") => {
    setSelectedLoanTypeId("");
    setError("");
    if (preset === "company") {
      setLoanCategory("in_house");
      setLoanTypeName("Staff Personal Loan");
      setLenderName("Company");
      setDeductionMode("fixed_amount");
      setInterestRate("0");
      setRepaymentMethod("Payroll Deduction");
    } else if (preset === "heslb") {
      setLoanCategory("government");
      setLoanTypeName("HESLB Higher Education Loan");
      setLenderName("HESLB Tanzania");
      setDeductionMode("percent_basic");
      setDeductionPercent("15");
      setInterestRate("0");
      setRepaymentMethod("Payroll Deduction");
    } else {
      setLoanCategory("third_party");
      setLoanTypeName("Commercial Bank Salary Loan");
      setLenderName("CRDB / NMB Bank");
      setDeductionMode("fixed_amount");
      setRepaymentMethod("Payroll Deduction");
    }
  };

  const handleSubmit = async (
    initialStatus: "Draft" | "Pending Approval" | "Active",
  ) => {
    if (saving) return;
    setError("");

    const employeeName = isManualEmployee
      ? manualEmpName.trim()
      : selectedEmployee
        ? `${selectedEmployee.name} ${selectedEmployee.surname}`.trim()
        : "";
    const employeeNumber = isManualEmployee
      ? manualEmpNumber.trim()
      : selectedEmployee?.employeeNumber ?? "";
    const department = isManualEmployee
      ? manualDepartment.trim()
      : selectedEmployee?.department ?? "";
    const jobTitle = isManualEmployee
      ? manualJobTitle.trim()
      : selectedEmployee?.jobTitle ?? "";

    if (!employeeName) {
      setError("Select an active employee or enter employee details manually.");
      return;
    }
    if (!loanTypeName.trim()) {
      setError("Please enter a loan facility name.");
      return;
    }
    if (principalNum <= 0 || computedTotalRepayable <= 0) {
      setError("Principal and total repayable amount must be greater than 0.");
      return;
    }

    if (selectedLoanType && !overridePolicy) {
      if (
        selectedLoanType.maxAmount !== undefined &&
        selectedLoanType.maxAmount > 0 &&
        principalNum > selectedLoanType.maxAmount
      ) {
        setError(
          `${selectedLoanType.name} allows up to ${formatTZS(selectedLoanType.maxAmount)}. Enable policy override for exceptions.`,
        );
        return;
      }

      if (
        selectedLoanType.maxInstallments !== undefined &&
        installmentsNum > selectedLoanType.maxInstallments
      ) {
        setError(
          `${selectedLoanType.name} allows at most ${selectedLoanType.maxInstallments} installment(s). Enable policy override for exceptions.`,
        );
        return;
      }

      if (
        selectedLoanType.repaymentMethod !== "Both" &&
        repaymentMethod !== selectedLoanType.repaymentMethod
      ) {
        setError(
          `${selectedLoanType.name} requires "${selectedLoanType.repaymentMethod}" repayment unless policy override is enabled.`,
        );
        return;
      }
    }

    if (
      deductionMode !== "fixed_amount" &&
      (Number(deductionPercent) <= 0 || Number(deductionPercent) > 100)
    ) {
      setError("Deduction percentage must be between 0 and 100.");
      return;
    }

    const auditNote = overridePolicy
      ? `[Policy Override] ${notes.trim()}`.trim()
      : notes.trim();

    const payload: CreateLoanPayload = {
      employeeId: selectedEmployee?.id,
      payrollPeriodId,
      loanTypeId: selectedLoanTypeId || undefined,
      employeeNumber,
      employeeName,
      department,
      jobTitle,
      basicSalary: effectiveBasicSalary,
      loanCategory,
      loanTypeName: loanTypeName.trim(),
      lenderName: lenderName.trim() || "Company",
      externalReference: externalReference.trim(),
      remittanceAccount: remittanceAccount.trim(),
      principalAmount: principalNum,
      interestRate: rateNum,
      totalRepayable: computedTotalRepayable,
      repaymentMethod,
      deductionMode,
      deductionPercent:
        deductionMode === "fixed_amount" ? 0 : Number(deductionPercent || 0),
      installments: installmentsNum,
      monthlyDeduction: computedMonthlyAmount,
      firstDeductionMonth,
      applicationDate,
      purpose,
      notes: auditNote,
    };

    setSaving(true);
    try {
      const created = await createLoanRow(
        companyId,
        payload,
        initialStatus,
        userId,
        userName,
      );
      onCreated(created);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save loan record.",
      );
    } finally {
      setSaving(false);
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
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--color-text)]">
              Record Employee Loan
            </h2>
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

          {/* Quick Classification Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Quick Templates:
              </span>
              <button
                type="button"
                onClick={() => applyPreset("company")}
                className="rounded border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-text)] hover:border-[var(--color-brand)]"
              >
                Staff Loan
              </button>
              <button
                type="button"
                onClick={() => applyPreset("heslb")}
                className="rounded border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-text)] hover:border-[var(--color-brand)]"
              >
                HESLB
              </button>
              <button
                type="button"
                onClick={() => applyPreset("bank")}
                className="rounded border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-text)] hover:border-[var(--color-brand)]"
              >
                Third-Party
              </button>
            </div>

            {selectedLoanType && (
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--color-text-secondary)]">
                <input
                  type="checkbox"
                  checked={overridePolicy}
                  onChange={(e) => setOverridePolicy(e.target.checked)}
                  className="accent-[var(--color-brand)]"
                />
                Override type rules
              </label>
            )}
          </div>

          {overridePolicy && selectedLoanType && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 px-3 py-2 text-xs text-[var(--color-warning)]">
              <ShieldAlert size={14} className="shrink-0" />
              Policy override enabled — limits and defaults for{" "}
              {selectedLoanType.name} can be adjusted manually.
            </div>
          )}

          {/* Employee & Configured Loan Type */}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Employee <span className="text-[var(--color-danger)]">*</span>
              </span>
              <select
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              >
                <option value="">Select active employee...</option>
                {activeEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employeeNumber} — {emp.name} {emp.surname} (
                    {emp.department || "No dept"})
                  </option>
                ))}
                <option value="__manual__">Enter employee details manually</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Configured Loan Type
              </span>
              <select
                value={selectedLoanTypeId}
                onChange={(e) => applyLoanType(e.target.value)}
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              >
                <option value="">Custom / Manual Classification</option>
                {activeLoanTypes.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.code} — {lt.name} (
                    {LOAN_CATEGORY_LABELS[lt.loanCategory ?? "in_house"]})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {isManualEmployee && (
            <div className="grid gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3 sm:grid-cols-3">
              <input
                type="text"
                value={manualEmpName}
                onChange={(e) => setManualEmpName(e.target.value)}
                placeholder="Employee full name *"
                className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
              <input
                type="text"
                value={manualEmpNumber}
                onChange={(e) => setManualEmpNumber(e.target.value)}
                placeholder="Employee number"
                className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 font-mono text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
              <input
                type="number"
                min={0}
                value={manualBasicSalary}
                onChange={(e) => setManualBasicSalary(e.target.value)}
                placeholder="Basic salary (TZS)"
                className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 font-mono text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
              <input
                type="text"
                value={manualDepartment}
                onChange={(e) => setManualDepartment(e.target.value)}
                placeholder="Department (optional)"
                className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
              <input
                type="text"
                value={manualJobTitle}
                onChange={(e) => setManualJobTitle(e.target.value)}
                placeholder="Job title (optional)"
                className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)] sm:col-span-2"
              />
            </div>
          )}

          {selectedEmployee && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2 text-xs text-[var(--color-text-secondary)]">
              <span>
                {selectedEmployee.department || "Unassigned"} ·{" "}
                {selectedEmployee.jobTitle || "Staff"}
              </span>
              <span className="font-mono font-semibold text-[var(--color-text)]">
                Basic Salary: {formatTZS(effectiveBasicSalary)}
              </span>
            </div>
          )}

          {selectedLoanType && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-[var(--color-brand)]/25 bg-[var(--color-brand-soft)] px-3.5 py-2 text-[11px] text-[var(--color-text-secondary)]">
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--color-brand)]">
                <Info size={13} />
                {selectedLoanType.name} Rules:
              </span>
              <span>
                Max:{" "}
                {selectedLoanType.maxAmount !== undefined
                  ? formatTZS(selectedLoanType.maxAmount)
                  : "No limit"}
              </span>
              <span>
                Installments:{" "}
                {selectedLoanType.maxInstallments
                  ? `≤ ${selectedLoanType.maxInstallments} mo`
                  : "No limit"}
              </span>
              <span>Interest: {selectedLoanType.interestRate ?? 0}%</span>
              <span>Repayment: {selectedLoanType.repaymentMethod}</span>
              <span>
                Approval:{" "}
                {selectedLoanType.requiresApproval
                  ? "Required"
                  : "Not Required (Auto-Active)"}
              </span>
            </div>
          )}

          {/* Category, Lender & External References */}
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Loan Category
              </span>
              <select
                value={loanCategory}
                disabled={policyLockedFields}
                onChange={(e) =>
                  setLoanCategory(e.target.value as LoanCategory)
                }
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)] disabled:opacity-65"
              >
                {(Object.keys(LOAN_CATEGORY_LABELS) as LoanCategory[]).map(
                  (c) => (
                    <option key={c} value={c}>
                      {LOAN_CATEGORY_LABELS[c]}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Loan Identifier <span className="text-[var(--color-danger)]">*</span>
              </span>
              <input
                type="text"
                value={loanTypeName}
                onChange={(e) => setLoanTypeName(e.target.value)}
                placeholder="e.g. HESLB / CRDB Salary Loan"
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Credit Institution
              </span>
              <input
                type="text"
                value={lenderName}
                onChange={(e) => setLenderName(e.target.value)}
                placeholder="e.g. Company / HESLB / NMB Bank"
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                {loanCategory === "government"
                  ? "HESLB Form IV Index / Gov Reference"
                  : loanCategory === "third_party"
                    ? "Bank Loan Account / Check-off Ref"
                    : "Internal Reference (Optional)"}
              </span>
              <input
                type="text"
                value={externalReference}
                onChange={(e) => setExternalReference(e.target.value)}
                placeholder={
                  loanCategory === "government"
                    ? "e.g. S0101.0045.2016"
                    : "e.g. 0150029183400"
                }
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3 font-mono text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Payment Channel (Optional)
              </span>
              <input
                type="text"
                value={remittanceAccount}
                onChange={(e) => setRemittanceAccount(e.target.value)}
                placeholder="GePG Control No. or Bank Routing"
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3 font-mono text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
            </label>
          </div>

          {/* Financial & Payroll Deduction Terms */}
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                  Principal Balance <span className="text-[var(--color-danger)]">*</span>
                  {selectedLoanType?.maxAmount !== undefined &&
                    !overridePolicy && (
                      <span className="ml-1 text-[10px] text-[var(--color-text-muted)]">
                        (Max {formatTZS(selectedLoanType.maxAmount)})
                      </span>
                    )}
                </span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={principalAmount}
                  onChange={(e) => setPrincipalAmount(e.target.value)}
                  placeholder="e.g. 3500000"
                  className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 font-mono text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                  Annual Interest Rate (%)
                </span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  disabled={policyLockedFields}
                  value={interestRate}
                  onChange={(e) => setInterestRate(e.target.value)}
                  className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 font-mono text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)] disabled:opacity-65"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                  Total Repayable
                </span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={customTotalRepayable}
                  onChange={(e) => setCustomTotalRepayable(e.target.value)}
                  placeholder={
                    computedTotalRepayable > 0
                      ? String(computedTotalRepayable)
                      : "Auto-calculated"
                  }
                  className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 font-mono text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                  Payroll Deduction Rule
                </span>
                <select
                  value={deductionMode}
                  disabled={policyLockedFields}
                  onChange={(e) =>
                    setDeductionMode(e.target.value as LoanDeductionMode)
                  }
                  className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)] disabled:opacity-65"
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

              {deductionMode === "fixed_amount" ? (
                <>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                      Installments (Months)
                      {selectedLoanType?.maxInstallments && !overridePolicy && (
                        <span className="ml-1 text-[10px] text-[var(--color-text-muted)]">
                          (Max {selectedLoanType.maxInstallments})
                        </span>
                      )}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={
                        !overridePolicy
                          ? selectedLoanType?.maxInstallments
                          : undefined
                      }
                      value={installments}
                      onChange={(e) => setInstallments(e.target.value)}
                      className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 font-mono text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                      Monthly Deduction (Override)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={customMonthlyDeduction}
                      onChange={(e) =>
                        setCustomMonthlyDeduction(e.target.value)
                      }
                      placeholder={
                        computedMonthlyAmount > 0
                          ? String(computedMonthlyAmount)
                          : "Auto"
                      }
                      className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 font-mono text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                    />
                  </label>
                </>
              ) : (
                <>
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                      Percentage Rate (%)
                    </span>
                    <input
                      type="number"
                      min={0.1}
                      max={100}
                      step={0.1}
                      disabled={policyLockedFields}
                      value={deductionPercent}
                      onChange={(e) => setDeductionPercent(e.target.value)}
                      className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 font-mono text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)] disabled:opacity-65"
                    />
                  </label>

                  <div className="flex flex-col justify-end pb-1">
                    <span className="text-[11px] text-[var(--color-text-muted)]">
                      {deductionMode === "percent_gross"
                        ? "Est. Monthly (based on Basic; Gross evaluated at payroll)"
                        : "Est. Current Monthly Deduction"}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[var(--color-brand)]">
                      {formatTZS(computedMonthlyAmount)} / month
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                  Repayment Channel
                </span>
                <select
                  value={repaymentMethod}
                  disabled={
                    Boolean(selectedLoanType) &&
                    !overridePolicy &&
                    selectedLoanType?.repaymentMethod !== "Both"
                  }
                  onChange={(e) =>
                    setRepaymentMethod(e.target.value as LoanRepaymentMethod)
                  }
                  className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)] disabled:opacity-65"
                >
                  {availableRepaymentMethods.map((method) => (
                    <option key={method} value={method}>
                      {method === "Manual"
                        ? "Manual Direct Payment"
                        : method === "Both"
                          ? "Both (Payroll & Manual)"
                          : method}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                  First Deduction Month
                </span>
                <input
                  type="month"
                  value={firstDeductionMonth}
                  onChange={(e) => setFirstDeductionMonth(e.target.value)}
                  className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                  Application Date
                </span>
                <input
                  type="date"
                  value={applicationDate}
                  onChange={(e) => setApplicationDate(e.target.value)}
                  className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                />
              </label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Purpose
              </span>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g. Personal loan"
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Internal Payroll Notes
              </span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional HR/Finance remarks"
                className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] px-6 py-4">
          <div className="text-xs text-[var(--color-text-muted)]">
            Total Repayable:{" "}
            <span className="font-mono font-semibold text-[var(--color-text)]">
              {formatTZS(computedTotalRepayable)}
            </span>{" "}
            · Deduction:{" "}
            <span className="font-mono font-semibold text-[var(--color-brand)]">
              {deductionMode === "fixed_amount"
                ? `${formatTZS(computedMonthlyAmount)}/mo`
                : `${deductionPercent}% (${formatTZS(computedMonthlyAmount)}/mo)`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => void handleSubmit("Draft")}
            >
              Save Draft
            </Button>

            {requiresApproval ? (
              <>
                <Button
                  type="button"
                  variant={canApprove ? "outline" : "primary"}
                  disabled={saving}
                  onClick={() => void handleSubmit("Pending Approval")}
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  Submit for Approval
                </Button>
                {canApprove && (
                  <Button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSubmit("Active")}
                  >
                    {saving && <Loader2 size={14} className="animate-spin" />}
                    Approve &amp; Activate
                  </Button>
                )}
              </>
            ) : (
              <Button
                type="button"
                disabled={saving}
                onClick={() => void handleSubmit("Active")}
              >
                {saving && <Loader2 size={14} className="animate-spin" />}
                Register &amp; Activate Loan
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
