import { supabase } from "../lib/supabase";
import type {
  CreatePaymentVariableInput,
  PaymentCategory,
  PaymentVariable,
} from "../types/paymentVariables";

export type VariableKind = "deduction" | "bill" | "advance";

export interface PayrollVariable {
  id: string;
  kind: VariableKind;
  name: string;
  category: PaymentCategory;
  active: boolean;
}

export interface PayrollVariableInput {
  name: string;
  category: PaymentCategory;
  active?: boolean;
}

interface PaymentVariableRow {
  id: string;
  name: string;
  category: PaymentCategory;
  active: boolean;
  created_at: string;
}

interface PayrollVariableSetRow {
  id: string;
  kind: VariableKind;
  name: string;
  category: PaymentCategory;
  active: boolean;
}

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

// ── Payment Variables ────────────────────────────────────────

const PAYMENT_VAR_COLUMNS = "id, name, category, active, created_at";

const mapPaymentVariable = (
  row: PaymentVariableRow,
  index: number,
): PaymentVariable => ({
  id:        row.id,
  index:     index + 1,
  name:      row.name,
  category:  row.category,
  active:    row.active,
  createdAt: row.created_at,
});

export async function fetchPaymentVariables(
  companyId: string,
): Promise<PaymentVariable[]> {
  const { data, error } = await supabase
    .from("payment_variables")
    .select(PAYMENT_VAR_COLUMNS)
    .eq("company_id", companyId)
    .order("created_at", { ascending: true });

  raiseError(error, "This payment variable already exists.");
  return ((data ?? []) as unknown as PaymentVariableRow[]).map(mapPaymentVariable);
}

export async function createPaymentVariableRow(
  companyId: string,
  input: CreatePaymentVariableInput,
  nextIndex: number,
): Promise<PaymentVariable> {
  const name = input.name.trim();
  if (!name) throw new Error("Payment variable name is required.");

  const { data, error } = await supabase
    .from("payment_variables")
    .insert({
      company_id: companyId,
      name,
      category:   input.category,
      active:     true,
    })
    .select(PAYMENT_VAR_COLUMNS)
    .single();

  raiseError(error, "This payment variable already exists.");
  return mapPaymentVariable(data as unknown as PaymentVariableRow, nextIndex - 1);
}

export async function updatePaymentVariableRow(
  id: string,
  updates: Partial<CreatePaymentVariableInput> & { active?: boolean },
  currentIndex: number,
): Promise<PaymentVariable> {
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.name !== undefined) {
    const trimmed = updates.name.trim();
    if (!trimmed) throw new Error("Payment variable name is required.");
    patch.name = trimmed;
  }
  if (updates.category !== undefined) patch.category = updates.category;
  if (updates.active !== undefined) patch.active = updates.active;

  const { data, error } = await supabase
    .from("payment_variables")
    .update(patch)
    .eq("id", id)
    .select(PAYMENT_VAR_COLUMNS)
    .single();

  raiseError(error, "Another payment variable has this name.");
  return mapPaymentVariable(data as unknown as PaymentVariableRow, currentIndex - 1);
}

export async function deletePaymentVariableRow(id: string): Promise<void> {
  const { error } = await supabase
    .from("payment_variables")
    .delete()
    .eq("id", id);

  raiseError(error, "Failed to delete payment variable.");
}

// ── Payroll Variable Sets (Deductions, Bills, Advances) ──────

const VARIABLE_SET_COLUMNS = "id, kind, name, category, active";

const mapPayrollVariable = (row: PayrollVariableSetRow): PayrollVariable => ({
  id:       row.id,
  kind:     row.kind,
  name:     row.name,
  category: row.category,
  active:   row.active,
});

export async function fetchPayrollVariableSets(
  companyId: string,
): Promise<PayrollVariable[]> {
  const { data, error } = await supabase
    .from("payroll_variable_sets")
    .select(VARIABLE_SET_COLUMNS)
    .eq("company_id", companyId)
    .order("created_at", { ascending: true });

  raiseError(error, "Variable already exists.");
  return ((data ?? []) as unknown as PayrollVariableSetRow[]).map(mapPayrollVariable);
}

export async function createPayrollVariableRow(
  companyId: string,
  kind: VariableKind,
  input: PayrollVariableInput,
): Promise<PayrollVariable> {
  const name = input.name.trim();
  if (!name) throw new Error("Enter a name.");

  const { data, error } = await supabase
    .from("payroll_variable_sets")
    .insert({
      company_id: companyId,
      kind,
      name,
      category:   input.category,
      active:     input.active ?? true,
    })
    .select(VARIABLE_SET_COLUMNS)
    .single();

  raiseError(error, `"${name}" already exists.`);
  return mapPayrollVariable(data as unknown as PayrollVariableSetRow);
}

export async function updatePayrollVariableSetRow(
  id: string,
  input: Partial<PayrollVariableInput>,
): Promise<PayrollVariable> {
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) throw new Error("Enter a name.");
    patch.name = trimmed;
  }
  if (input.category !== undefined) patch.category = input.category;
  if (input.active !== undefined) patch.active = input.active;

  const { data, error } = await supabase
    .from("payroll_variable_sets")
    .update(patch)
    .eq("id", id)
    .select(VARIABLE_SET_COLUMNS)
    .single();

  raiseError(error, `"${input.name?.trim() ?? "Item"}" already exists.`);
  return mapPayrollVariable(data as unknown as PayrollVariableSetRow);
}

export async function deletePayrollVariableSetRow(id: string): Promise<void> {
  const { error } = await supabase
    .from("payroll_variable_sets")
    .delete()
    .eq("id", id);

  raiseError(error, "Failed to delete variable.");
}

