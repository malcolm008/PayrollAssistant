import { useAllowanceTypes } from "../../hooks/useAllowanceTypes";
import { useDeductionTypes } from "../../hooks/useDeductionTypes";
import { useLeaveTypes } from "../../hooks/useLeaveTypes";
import { useLoanTypes } from "../../hooks/useLoanTypes";
import type {
  AllowanceCalculationMethod,
  AllowanceType,
} from "../../types/allowance";
import type {
  DeductionCalculationMethod,
  DeductionType,
} from "../../types/deduction";
import type { LeaveCalculation, LeaveType } from "../../types/leave";
import {
  LOAN_CATEGORY_LABELS,
  LOAN_DEDUCTION_MODE_LABELS,
  type LoanCategory,
  type LoanDeductionMode,
  type LoanRepaymentMethod,
  type LoanType,
} from "../../types/loan";

import {
  NumberInput,
  Pill,
  SelectInput,
  TypeManagerModal,
} from "./typeManagerModal";

const formatDefault = (method: string, value?: number) => {
  if (value === undefined) return "—";

  return method.includes("Percentage")
    ? `${value}%`
    : value.toLocaleString();
};

interface ModalProps {
  onClose: () => void;
}

/* =========================================================
   ALLOWANCE TYPES
========================================================= */

type AllowanceDraft = Omit<AllowanceType, "id">;

const ALLOWANCE_METHODS: AllowanceCalculationMethod[] = [
  "Fixed Amount",
  "Percentage of Basic Salary",
  "Percentage of Gross Salary",
  "Manual Entry",
];

const blankAllowance: AllowanceDraft = {
  code: "",
  name: "",
  description: "",
  calculationMethod: "Fixed Amount",
  defaultValue: undefined,
  taxable: true,
  recurring: true,
  active: true,
};

export function AllowanceTypesModal({ onClose }: ModalProps) {
  const {
    allowanceTypes,
    loading,
    error,
    createAllowanceType,
    updateAllowanceType,
    deleteAllowanceType,
    toggleAllowanceType,
  } = useAllowanceTypes();

  return (
    <TypeManagerModal<AllowanceDraft>
      title="Allowance Types"
      noun="Allowance"
      codeHint="e.g. TRANSPORT"
      nameHint="e.g. Transport Allowance"
      items={allowanceTypes}
      loading={loading}
      error={error}
      blank={blankAllowance}
      stats={[
        { label: "Taxable", test: (item) => item.taxable },
        { label: "Recurring", test: (item) => item.recurring },
      ]}
      columns={[
        {
          header: "Calculation",
          render: (item) => item.calculationMethod,
        },
        {
          header: "Default",
          render: (item) =>
            formatDefault(item.calculationMethod, item.defaultValue),
        },
        {
          header: "Rules",
          render: (item) =>
            item.taxable || item.recurring ? (
              <div className="flex flex-wrap gap-1.5">
                {item.taxable && <Pill tone="brand">Taxable</Pill>}
                {item.recurring && <Pill tone="brand">Recurring</Pill>}
              </div>
            ) : (
              "—"
            ),
        },
      ]}
      renderFields={(draft, set) => {
        const isPercent = draft.calculationMethod.includes("Percentage");

        return (
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectInput<AllowanceCalculationMethod>
              label="Calculation"
              value={draft.calculationMethod}
              options={ALLOWANCE_METHODS}
              onChange={(value) => set({ calculationMethod: value })}
            />

            <NumberInput
              label={isPercent ? "Default Percentage" : "Default Amount"}
              suffix={isPercent ? "%" : undefined}
              step={isPercent ? 0.01 : 1}
              value={draft.defaultValue}
              onChange={(value) => set({ defaultValue: value })}
            />
          </div>
        );
      }}
      toggles={[
        { key: "taxable", label: "Taxable" },
        { key: "recurring", label: "Recurring" },
      ]}
      onCreate={createAllowanceType}
      onUpdate={updateAllowanceType}
      onDelete={deleteAllowanceType}
      onToggle={toggleAllowanceType}
      onClose={onClose}
    />
  );
}

/* =========================================================
   DEDUCTION TYPES
========================================================= */

type DeductionDraft = Omit<DeductionType, "id">;

const DEDUCTION_METHODS: DeductionCalculationMethod[] = [
  "Fixed Amount",
  "Percentage of Basic Salary",
  "Percentage of Gross Salary",
  "Manual Entry",
];

const blankDeduction: DeductionDraft = {
  code: "",
  name: "",
  description: "",
  calculationMethod: "Fixed Amount",
  defaultValue: undefined,
  statutory: false,
  recurring: true,
  active: true,
};

export function DeductionTypesModal({ onClose }: ModalProps) {
  const {
    deductionTypes,
    loading,
    error,
    createDeductionType,
    updateDeductionType,
    deleteDeductionType,
    toggleDeductionType,
  } = useDeductionTypes();

  return (
    <TypeManagerModal<DeductionDraft>
      title="Deduction Types"
      noun="Deduction"
      codeHint="e.g. PAYE"
      nameHint="e.g. PAYE"
      items={deductionTypes}
      loading={loading}
      error={error}
      blank={blankDeduction}
      stats={[
        { label: "Statutory", test: (item) => item.statutory },
        { label: "Recurring", test: (item) => item.recurring },
      ]}
      columns={[
        {
          header: "Calculation",
          render: (item) => item.calculationMethod,
        },
        {
          header: "Default",
          render: (item) =>
            formatDefault(item.calculationMethod, item.defaultValue),
        },
        {
          header: "Category",
          render: (item) => (
            <div className="flex flex-wrap gap-1.5">
              <Pill tone={item.statutory ? "warning" : "brand"}>
                {item.statutory ? "Statutory" : "Non-Statutory"}
              </Pill>
              {item.recurring && <Pill tone="info">Recurring</Pill>}
            </div>
          ),
        },
      ]}
      renderFields={(draft, set) => {
        const isPercent = draft.calculationMethod.includes("Percentage");

        return (
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectInput<DeductionCalculationMethod>
              label="Calculation"
              value={draft.calculationMethod}
              options={DEDUCTION_METHODS}
              onChange={(value) => set({ calculationMethod: value })}
            />

            <NumberInput
              label={isPercent ? "Default Percentage" : "Default Amount"}
              suffix={isPercent ? "%" : undefined}
              step={isPercent ? 0.01 : 1}
              value={draft.defaultValue}
              onChange={(value) => set({ defaultValue: value })}
            />
          </div>
        );
      }}
      toggles={[
        { key: "statutory", label: "Statutory" },
        { key: "recurring", label: "Recurring" },
      ]}
      onCreate={createDeductionType}
      onUpdate={updateDeductionType}
      onDelete={deleteDeductionType}
      onToggle={toggleDeductionType}
      onClose={onClose}
    />
  );
}

/* =========================================================
   LEAVE TYPES
========================================================= */

type LeaveDraft = Omit<LeaveType, "id">;

const LEAVE_PAYMENT: LeaveCalculation[] = ["Paid", "Unpaid"];

const blankLeave: LeaveDraft = {
  code: "",
  name: "",
  description: "",
  calculation: "Paid",
  defaultEntitlement: 0,
  maxConsecutiveDays: undefined,
  deductFromBalance: true,
  active: true,
};

export function LeaveTypesModal({ onClose }: ModalProps) {
  const {
    leaveTypes,
    loading,
    error,
    createLeaveType,
    updateLeaveType,
    deleteLeaveType,
    toggleLeaveType,
  } = useLeaveTypes();

  return (
    <TypeManagerModal<LeaveDraft>
      title="Leave Types"
      noun="Leave Type"
      codeHint="e.g. ANNUAL"
      nameHint="e.g. Annual Leave"
      items={leaveTypes}
      loading={loading}
      error={error}
      blank={blankLeave}
      stats={[
        { label: "Paid", test: (item) => item.calculation === "Paid" },
      ]}
      columns={[
        {
          header: "Payment",
          render: (item) => (
            <Pill tone={item.calculation === "Paid" ? "success" : "warning"}>
              {item.calculation}
            </Pill>
          ),
        },
        {
          header: "Entitlement",
          render: (item) =>
            item.defaultEntitlement > 0
              ? `${item.defaultEntitlement} days`
              : "—",
        },
        {
          header: "Balance",
          render: (item) => (item.deductFromBalance ? "Deduct" : "No"),
        },
      ]}
      renderFields={(draft, set) => (
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectInput<LeaveCalculation>
            label="Payment"
            value={draft.calculation}
            options={LEAVE_PAYMENT}
            onChange={(value) => set({ calculation: value })}
          />

          <NumberInput
            label="Entitlement"
            suffix="days"
            value={draft.defaultEntitlement}
            onChange={(value) => set({ defaultEntitlement: value ?? 0 })}
          />

          <NumberInput
            label="Max Consecutive"
            suffix="days"
            value={draft.maxConsecutiveDays}
            onChange={(value) =>
              set({ maxConsecutiveDays: value || undefined })
            }
          />
        </div>
      )}
      toggles={[
        { key: "deductFromBalance", label: "Deduct from leave balance" },
      ]}
      onCreate={createLeaveType}
      onUpdate={updateLeaveType}
      onDelete={deleteLeaveType}
      onToggle={toggleLeaveType}
      onClose={onClose}
    />
  );
}

/* =========================================================
   LOAN TYPES
========================================================= */

type LoanDraft = Omit<LoanType, "id">;

const LOAN_REPAYMENT: LoanRepaymentMethod[] = [
  "Payroll Deduction",
  "Manual",
  "Both",
];

const LOAN_CATEGORIES: LoanCategory[] = [
  "in_house",
  "government",
  "third_party",
];

const LOAN_DEDUCTION_MODES: LoanDeductionMode[] = [
  "fixed_amount",
  "percent_basic",
  "percent_gross",
];

const blankLoan: LoanDraft = {
  code: "",
  name: "",
  description: "",
  loanCategory: "in_house",
  defaultLenderName: "",
  defaultDeductionMode: "fixed_amount",
  defaultDeductionPercent: 0,
  repaymentMethod: "Payroll Deduction",
  maxAmount: undefined,
  maxInstallments: undefined,
  interestRate: 0,
  requiresApproval: true,
  active: true,
};

export function LoanTypesModal({ onClose }: ModalProps) {
  const {
    loanTypes,
    loading,
    error,
    createLoanType,
    updateLoanType,
    deleteLoanType,
    toggleLoanType,
  } = useLoanTypes();

  return (
    <TypeManagerModal<LoanDraft>
      title="Loan Types"
      noun="Loan Type"
      codeHint="e.g. HESLB or CRDB"
      nameHint="e.g. HESLB Student Loan / Staff Loan"
      items={loanTypes}
      loading={loading}
      error={error}
      blank={blankLoan}
      stats={[
        { label: "Needs approval", test: (item) => item.requiresApproval },
      ]}
      columns={[
        {
          header: "Category",
          render: (item) =>
            LOAN_CATEGORY_LABELS[item.loanCategory ?? "in_house"],
        },
        { header: "Repayment", render: (item) => item.repaymentMethod },
        {
          header: "Deduction Basis",
          render: (item) =>
            item.defaultDeductionMode === "percent_basic"
              ? `${item.defaultDeductionPercent ?? 0}% Basic`
              : item.defaultDeductionMode === "percent_gross"
                ? `${item.defaultDeductionPercent ?? 0}% Gross`
                : "Fixed Amount",
        },
        {
          header: "Approval",
          render: (item) => (
            <Pill tone={item.requiresApproval ? "warning" : "muted"}>
              {item.requiresApproval ? "Required" : "Not Required"}
            </Pill>
          ),
        },
      ]}
      renderFields={(draft, set) => (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Loan Category
              </label>
              <select
                value={draft.loanCategory ?? "in_house"}
                onChange={(e) =>
                  set({ loanCategory: e.target.value as LoanCategory })
                }
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              >
                {LOAN_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {LOAN_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Default Lender / Institution
              </label>
              <input
                type="text"
                value={draft.defaultLenderName ?? ""}
                onChange={(e) => set({ defaultLenderName: e.target.value })}
                placeholder="e.g. Company / HESLB / NMB Bank"
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <SelectInput<LoanRepaymentMethod>
              label="Repayment"
              value={draft.repaymentMethod}
              options={LOAN_REPAYMENT}
              onChange={(value) => set({ repaymentMethod: value })}
            />

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Payroll Deduction Mode
              </label>
              <select
                value={draft.defaultDeductionMode ?? "fixed_amount"}
                onChange={(e) =>
                  set({
                    defaultDeductionMode: e.target.value as LoanDeductionMode,
                  })
                }
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              >
                {LOAN_DEDUCTION_MODES.map((m) => (
                  <option key={m} value={m}>
                    {LOAN_DEDUCTION_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>

            <NumberInput
              label="Default % Rate"
              suffix="%"
              step={0.1}
              value={draft.defaultDeductionPercent}
              onChange={(value) => set({ defaultDeductionPercent: value ?? 0 })}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <NumberInput
              label="Max Amount"
              step={0.01}
              value={draft.maxAmount}
              onChange={(value) => set({ maxAmount: value })}
            />

            <NumberInput
              label="Max Installments"
              suffix="months"
              value={draft.maxInstallments}
              onChange={(value) => set({ maxInstallments: value })}
            />

            <NumberInput
              label="Interest Rate"
              suffix="%"
              step={0.01}
              value={draft.interestRate}
              onChange={(value) => set({ interestRate: value })}
            />
          </div>
        </div>
      )}
      toggles={[{ key: "requiresApproval", label: "Requires approval" }]}
      onCreate={createLoanType}
      onUpdate={updateLoanType}
      onDelete={deleteLoanType}
      onToggle={toggleLoanType}
      onClose={onClose}
    />
  );
}