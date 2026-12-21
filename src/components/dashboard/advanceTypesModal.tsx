import { useAdvances } from "../../hooks/useAdvances";
import type {
  AdvanceMaxAmountMode,
  AdvanceType,
  RepaymentMethod,
} from "../../types/advanceTypes";

import { NumberInput, Pill, SelectInput, TypeManagerModal } from "./typeManagerModal";

type AdvanceDraft = Omit<AdvanceType, "id">;

const blankAdvance: AdvanceDraft = {
  code: "",
  name: "",
  description: "",
  repaymentMethod: "Payroll Deduction",
  maxAmount: undefined,
  maxAmountMode: "fixed_amount",
  maxInstallments: undefined,
  requiresApproval: true,
  active: true,
};

const REPAYMENT_METHODS: RepaymentMethod[] = [
  "Payroll Deduction",
  "Manual",
  "Both",
];

function formatAdvanceCap(item: AdvanceType): string {
  if (item.maxAmount === undefined || item.maxAmount <= 0) return "No limit";
  const mode =
    item.maxAmountMode ??
    (item.maxAmount <= 1 ? "percent_salary" : "fixed_amount");
  if (mode === "percent_salary") {
    const pct = item.maxAmount <= 1 ? item.maxAmount * 100 : item.maxAmount;
    return `${Math.round(pct * 100) / 100}% of salary`;
  }
  return item.maxAmount.toLocaleString();
}

export function AdvanceTypeModal({ onClose }: { onClose: () => void }) {
  const {
    advanceTypes,
    advanceTypesLoading,
    advanceTypesError,
    createAdvanceType,
    updateAdvanceType,
    deleteAdvanceType,
    toggleAdvanceType,
  } = useAdvances();

  return (
    <TypeManagerModal<AdvanceDraft>
      title="Advance Types"
      noun="Advance Type"
      codeHint="e.g. SALARY"
      nameHint="e.g. Salary Advance"
      items={advanceTypes}
      loading={advanceTypesLoading}
      error={advanceTypesError}
      blank={blankAdvance}
      stats={[
        { label: "Needs approval", test: (item) => item.requiresApproval },
      ]}
      columns={[
        { header: "Repayment", render: (item) => item.repaymentMethod },
        { header: "Max Limit", render: formatAdvanceCap },
        {
          header: "Installments",
          render: (item) => item.maxInstallments ?? "No limit",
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
            <SelectInput<RepaymentMethod>
              label="Repayment Method"
              value={draft.repaymentMethod}
              options={REPAYMENT_METHODS}
              onChange={(value) => set({ repaymentMethod: value })}
            />

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)]">
                Max Limit Basis
              </label>
              <select
                value={draft.maxAmountMode ?? "fixed_amount"}
                onChange={(e) =>
                  set({
                    maxAmountMode: e.target.value as AdvanceMaxAmountMode,
                  })
                }
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 py-2 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              >
                <option value="fixed_amount">Fixed Amount (TZS)</option>
                <option value="percent_salary">% of Basic Salary</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <NumberInput
              label={
                (draft.maxAmountMode ?? "fixed_amount") === "percent_salary"
                  ? "Max Salary % (e.g. 50 for 50%)"
                  : "Max Amount (TZS)"
              }
              suffix={
                (draft.maxAmountMode ?? "fixed_amount") === "percent_salary"
                  ? "%"
                  : "TZS"
              }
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
          </div>
        </div>
      )}
      toggles={[{ key: "requiresApproval", label: "Requires approval" }]}
      onCreate={createAdvanceType}
      onUpdate={updateAdvanceType}
      onDelete={deleteAdvanceType}
      onToggle={toggleAdvanceType}
      onClose={onClose}
    />
  );
}
