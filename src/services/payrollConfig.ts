import { supabase } from "../lib/supabase";
import type { AllowanceCalculationMethod, AllowanceType } from "../types/allowance";
import type { DeductionCalculationMethod, DeductionType } from "../types/deduction";
import type { LeaveCalculation, LeaveType } from "../types/leave";
import type { LoanCategory, LoanDeductionMode, LoanRepaymentMethod, LoanType } from "../types/loan";
import type { AdvanceMaxAmountMode, AdvanceType, RepaymentMethod } from "../types/advanceTypes";

type ConfigTable =
  | "allowance_types"
  | "deduction_types"
  | "leave_types"
  | "loan_types"
  | "advance_types";

function raiseError(
  error: { message: string; code?: string } | null,
  duplicateMessage: string,
): never | void {
  if (!error) return;
  if (error.code === "23505") {
    throw new Error(duplicateMessage);
  }
  throw new Error(error.message);
}

const optNum = (value: number | string | null | undefined): number | undefined =>
  value === null || value === undefined ? undefined : Number(value);

/**
 * Shared CRUD factory for company-scoped configuration type tables.
 */
function createTypeService<
  Row,
  Model extends { id: string },
  Draft,
>(config: {
  table: ConfigTable;
  columns: string;
  duplicateMessage: string;
  toModel: (row: Row) => Model;
  toPayload: (data: Partial<Draft>) => Record<string, unknown>;
}) {
  const { table, columns, duplicateMessage, toModel, toPayload } = config;

  return {
    async list(companyId: string): Promise<Model[]> {
      const { data, error } = await supabase
        .from(table)
        .select(columns)
        .eq("company_id", companyId)
        .order("code");

      raiseError(error, duplicateMessage);
      return ((data ?? []) as unknown as Row[]).map(toModel);
    },

    async create(companyId: string, input: Draft): Promise<Model> {
      const payload = {
        company_id: companyId,
        ...toPayload(input),
      };

      const { data, error } = await supabase
        .from(table)
        .insert(payload)
        .select(columns)
        .single();

      raiseError(error, duplicateMessage);
      return toModel(data as unknown as Row);
    },

    async update(id: string, updates: Partial<Draft>): Promise<Model> {
      const { data, error } = await supabase
        .from(table)
        .update(toPayload(updates))
        .eq("id", id)
        .select(columns)
        .single();

      raiseError(error, duplicateMessage);
      return toModel(data as unknown as Row);
    },

    async remove(id: string): Promise<void> {
      const { error } = await supabase.from(table).delete().eq("id", id);
      raiseError(error, duplicateMessage);
    },
  };
}

function basePatch(data: Partial<{ code: string; name: string; description: string; active: boolean }>) {
  const patch: Record<string, unknown> = {};
  if (data.code !== undefined) patch.code = data.code.trim().toUpperCase();
  if (data.name !== undefined) patch.name = data.name.trim();
  if (data.description !== undefined) patch.description = data.description.trim();
  if (data.active !== undefined) patch.active = data.active;
  return patch;
}

// ── Allowance Types ──────────────────────────────────────────

interface AllowanceRow {
  id: string;
  code: string;
  name: string;
  description: string;
  calculation_method: AllowanceCalculationMethod;
  default_value: number | string | null;
  taxable: boolean;
  recurring: boolean;
  active: boolean;
}

export const allowanceTypeService = createTypeService<
  AllowanceRow,
  AllowanceType,
  Omit<AllowanceType, "id">
>({
  table: "allowance_types",
  columns: "id, code, name, description, calculation_method, default_value, taxable, recurring, active",
  duplicateMessage: "An allowance type with this code already exists.",
  toModel: (row) => ({
    id:                row.id,
    code:              row.code,
    name:              row.name,
    description:       row.description ?? "",
    calculationMethod: row.calculation_method,
    defaultValue:      optNum(row.default_value),
    taxable:           row.taxable,
    recurring:         row.recurring,
    active:            row.active,
  }),
  toPayload: (data) => {
    const patch = basePatch(data);
    if (data.calculationMethod !== undefined) patch.calculation_method = data.calculationMethod;
    if ("defaultValue" in data) patch.default_value = data.defaultValue ?? null;
    if (data.taxable !== undefined) patch.taxable = data.taxable;
    if (data.recurring !== undefined) patch.recurring = data.recurring;
    return patch;
  },
});

// ── Deduction Types ──────────────────────────────────────────

interface DeductionRow {
  id: string;
  code: string;
  name: string;
  description: string;
  calculation_method: DeductionCalculationMethod;
  default_value: number | string | null;
  statutory: boolean;
  recurring: boolean;
  active: boolean;
}

export const deductionTypeService = createTypeService<
  DeductionRow,
  DeductionType,
  Omit<DeductionType, "id">
>({
  table: "deduction_types",
  columns: "id, code, name, description, calculation_method, default_value, statutory, recurring, active",
  duplicateMessage: "A deduction type with this code already exists.",
  toModel: (row) => ({
    id:                row.id,
    code:              row.code,
    name:              row.name,
    description:       row.description ?? "",
    calculationMethod: row.calculation_method,
    defaultValue:      optNum(row.default_value),
    statutory:         row.statutory,
    recurring:         row.recurring,
    active:            row.active,
  }),
  toPayload: (data) => {
    const patch = basePatch(data);
    if (data.calculationMethod !== undefined) patch.calculation_method = data.calculationMethod;
    if ("defaultValue" in data) patch.default_value = data.defaultValue ?? null;
    if (data.statutory !== undefined) patch.statutory = data.statutory;
    if (data.recurring !== undefined) patch.recurring = data.recurring;
    return patch;
  },
});

// ── Leave Types ──────────────────────────────────────────────

interface LeaveRow {
  id: string;
  code: string;
  name: string;
  description: string;
  calculation: LeaveCalculation;
  default_entitlement: number;
  max_consecutive_days: number | null;
  deduct_from_balance: boolean;
  active: boolean;
}

export const leaveTypeService = createTypeService<
  LeaveRow,
  LeaveType,
  Omit<LeaveType, "id">
>({
  table: "leave_types",
  columns: "id, code, name, description, calculation, default_entitlement, max_consecutive_days, deduct_from_balance, active",
  duplicateMessage: "A leave type with this code already exists.",
  toModel: (row) => ({
    id:                 row.id,
    code:               row.code,
    name:               row.name,
    description:        row.description ?? "",
    calculation:        row.calculation,
    defaultEntitlement: Number(row.default_entitlement ?? 0),
    maxConsecutiveDays: optNum(row.max_consecutive_days),
    deductFromBalance:  row.deduct_from_balance,
    active:             row.active,
  }),
  toPayload: (data) => {
    const patch = basePatch(data);
    if (data.calculation !== undefined) patch.calculation = data.calculation;
    if (data.defaultEntitlement !== undefined) patch.default_entitlement = data.defaultEntitlement;
    if ("maxConsecutiveDays" in data) patch.max_consecutive_days = data.maxConsecutiveDays ?? null;
    if (data.deductFromBalance !== undefined) patch.deduct_from_balance = data.deductFromBalance;
    return patch;
  },
});

// ── Loan Types ───────────────────────────────────────────────

interface LoanRow {
  id: string;
  code: string;
  name: string;
  description: string;
  loan_category?: LoanCategory;
  default_lender_name?: string;
  default_deduction_mode?: LoanDeductionMode;
  default_deduction_percent?: number | string | null;
  repayment_method: LoanRepaymentMethod;
  max_amount: number | string | null;
  max_installments: number | null;
  interest_rate: number | string | null;
  requires_approval: boolean;
  active: boolean;
}

export const loanTypeService = createTypeService<
  LoanRow,
  LoanType,
  Omit<LoanType, "id">
>({
  table: "loan_types",
  columns: "id, code, name, description, loan_category, default_lender_name, default_deduction_mode, default_deduction_percent, repayment_method, max_amount, max_installments, interest_rate, requires_approval, active",
  duplicateMessage: "A loan type with this code already exists.",
  toModel: (row) => ({
    id:                      row.id,
    code:                    row.code,
    name:                    row.name,
    description:             row.description ?? "",
    loanCategory:            row.loan_category ?? "in_house",
    defaultLenderName:       row.default_lender_name ?? "",
    defaultDeductionMode:    row.default_deduction_mode ?? "fixed_amount",
    defaultDeductionPercent: optNum(row.default_deduction_percent) ?? 0,
    repaymentMethod:         row.repayment_method,
    maxAmount:               optNum(row.max_amount),
    maxInstallments:         optNum(row.max_installments),
    interestRate:            optNum(row.interest_rate) ?? 0,
    requiresApproval:        row.requires_approval,
    active:                  row.active,
  }),
  toPayload: (data) => {
    const patch = basePatch(data);
    if (data.loanCategory !== undefined) patch.loan_category = data.loanCategory;
    if (data.defaultLenderName !== undefined) patch.default_lender_name = data.defaultLenderName;
    if (data.defaultDeductionMode !== undefined) patch.default_deduction_mode = data.defaultDeductionMode;
    if (data.defaultDeductionPercent !== undefined) patch.default_deduction_percent = data.defaultDeductionPercent ?? 0;
    if (data.repaymentMethod !== undefined) patch.repayment_method = data.repaymentMethod;
    if ("maxAmount" in data) patch.max_amount = data.maxAmount ?? null;
    if ("maxInstallments" in data) patch.max_installments = data.maxInstallments ?? null;
    if (data.interestRate !== undefined) patch.interest_rate = data.interestRate ?? 0;
    if (data.requiresApproval !== undefined) patch.requires_approval = data.requiresApproval;
    return patch;
  },
});

// ── Advance Types ────────────────────────────────────────────

interface AdvanceRow {
  id: string;
  code: string;
  name: string;
  description: string;
  repayment_method: RepaymentMethod;
  max_amount: number | string | null;
  max_amount_mode?: AdvanceMaxAmountMode;
  max_installments: number | null;
  requires_approval: boolean;
  active: boolean;
}

export const advanceTypeService = createTypeService<
  AdvanceRow,
  AdvanceType,
  Omit<AdvanceType, "id">
>({
  table: "advance_types",
  columns: "id, code, name, description, repayment_method, max_amount, max_amount_mode, max_installments, requires_approval, active",
  duplicateMessage: "An advance type with this code already exists.",
  toModel: (row) => {
    const rawMax = optNum(row.max_amount);
    return {
      id:               row.id,
      code:             row.code,
      name:             row.name,
      description:      row.description ?? "",
      repaymentMethod:  row.repayment_method,
      maxAmount:        rawMax,
      maxAmountMode:    row.max_amount_mode ?? (rawMax !== undefined && rawMax <= 1 ? "percent_salary" : "fixed_amount"),
      maxInstallments:  optNum(row.max_installments),
      requiresApproval: row.requires_approval,
      active:           row.active,
    };
  },
  toPayload: (data) => {
    const patch = basePatch(data);
    if (data.repaymentMethod !== undefined) patch.repayment_method = data.repaymentMethod;
    if ("maxAmount" in data) patch.max_amount = data.maxAmount ?? null;
    if (data.maxAmountMode !== undefined) patch.max_amount_mode = data.maxAmountMode;
    if ("maxInstallments" in data) patch.max_installments = data.maxInstallments ?? null;
    if (data.requiresApproval !== undefined) patch.requires_approval = data.requiresApproval;
    return patch;
  },
});
