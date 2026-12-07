import { supabase } from "../lib/supabase";
import type {
  CreatePaymentPicklistInput,
  CreatePaymentVariableInput,
  OtherTemporaryTreatment,
  PaymentCategory,
  PaymentPicklistItem,
  PaymentVariable,
  PaymentVariableCategory,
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

interface PaymentPicklistRow {
  id: string;
  name: string;
  description: string;
  active: boolean;
  created_at: string;
}

interface PaymentVariableRow {
  id: string;
  picklist_item_id: string | null;
  name: string;
  category: PaymentVariableCategory;
  treatment: OtherTemporaryTreatment | null;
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

// ── Generalized Payment Variable Picklist ────────────────────

const PICKLIST_COLUMNS = "id, name, description, active, created_at";

const mapPicklistItem = (row: PaymentPicklistRow): PaymentPicklistItem => ({
  id:          row.id,
  name:        row.name,
  description: row.description ?? "",
  active:      row.active,
  createdAt:   row.created_at,
});

export async function fetchPaymentPicklist(
  companyId: string,
): Promise<PaymentPicklistItem[]> {
  const { data, error } = await supabase
    .from("payment_variable_picklist")
    .select(PICKLIST_COLUMNS)
    .eq("company_id", companyId)
    .order("name", { ascending: true });

  raiseError(error, "Picklist item already exists.");
  return ((data ?? []) as unknown as PaymentPicklistRow[]).map(mapPicklistItem);
}

export async function createPaymentPicklistItemRow(
  companyId: string,
  input: CreatePaymentPicklistInput,
): Promise<PaymentPicklistItem> {
  const name = input.name.trim();
  if (!name) throw new Error("Picklist item name is required.");

  const { data, error } = await supabase
    .from("payment_variable_picklist")
    .insert({
      company_id:  companyId,
      name,
      description: (input.description ?? "").trim(),
      active:      input.active ?? true,
    })
    .select(PICKLIST_COLUMNS)
    .single();

  raiseError(error, `"${name}" is already in the picklist.`);
  return mapPicklistItem(data as unknown as PaymentPicklistRow);
}

export async function updatePaymentPicklistItemRow(
  id: string,
  updates: Partial<CreatePaymentPicklistInput>,
): Promise<PaymentPicklistItem> {
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.name !== undefined) {
    const trimmed = updates.name.trim();
    if (!trimmed) throw new Error("Picklist item name is required.");
    patch.name = trimmed;
  }
  if (updates.description !== undefined) {
    patch.description = updates.description.trim();
  }
  if (updates.active !== undefined) {
    patch.active = updates.active;
  }

  const { data, error } = await supabase
    .from("payment_variable_picklist")
    .update(patch)
    .eq("id", id)
    .select(PICKLIST_COLUMNS)
    .single();

  raiseError(error, "Another picklist item already uses this name.");
  return mapPicklistItem(data as unknown as PaymentPicklistRow);
}

export async function deletePaymentPicklistItemRow(id: string): Promise<void> {
  const { error } = await supabase
    .from("payment_variable_picklist")
    .delete()
    .eq("id", id);

  raiseError(error, "Failed to delete picklist item.");
}

// ── Classified Payment Variables ─────────────────────────────

const PAYMENT_VAR_COLUMNS =
  "id, picklist_item_id, name, category, treatment, active, created_at";

const mapPaymentVariable = (
  row: PaymentVariableRow,
  index: number,
): PaymentVariable => ({
  id:             row.id,
  index:          index + 1,
  picklistItemId: row.picklist_item_id ?? null,
  name:           row.name,
  category:       row.category,
  treatment:      row.treatment ?? null,
  active:         row.active,
  createdAt:      row.created_at,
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
  return ((data ?? []) as unknown as PaymentVariableRow[]).map(
    mapPaymentVariable,
  );
}

export async function createPaymentVariableRow(
  companyId: string,
  input: CreatePaymentVariableInput,
  nextIndex: number,
): Promise<PaymentVariable> {
  const name = input.name.trim();
  if (!name) throw new Error("Payment variable name is required.");

  const treatment =
    input.category === "Other Temporary"
      ? (input.treatment ?? "taxable_no_pension")
      : null;

  const { data, error } = await supabase
    .from("payment_variables")
    .insert({
      company_id:       companyId,
      picklist_item_id: input.picklistItemId ?? null,
      name,
      category:         input.category,
      treatment,
      active:           true,
    })
    .select(PAYMENT_VAR_COLUMNS)
    .single();

  raiseError(error, "This payment variable is already classified.");
  return mapPaymentVariable(
    data as unknown as PaymentVariableRow,
    nextIndex - 1,
  );
}

export async function updatePaymentVariableRow(
  id: string,
  updates: Partial<CreatePaymentVariableInput> & { active?: boolean },
  currentIndex: number,
): Promise<PaymentVariable> {
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (updates.picklistItemId !== undefined) {
    patch.picklist_item_id = updates.picklistItemId;
  }
  if (updates.name !== undefined) {
    const trimmed = updates.name.trim();
    if (!trimmed) throw new Error("Payment variable name is required.");
    patch.name = trimmed;
  }
  if (updates.category !== undefined) {
    patch.category = updates.category;
    patch.treatment =
      updates.category === "Other Temporary"
        ? (updates.treatment ?? "taxable_no_pension")
        : null;
  } else if (updates.treatment !== undefined) {
    patch.treatment = updates.treatment;
  }
  if (updates.active !== undefined) patch.active = updates.active;

  const { data, error } = await supabase
    .from("payment_variables")
    .update(patch)
    .eq("id", id)
    .select(PAYMENT_VAR_COLUMNS)
    .single();

  raiseError(error, "This payment variable is already classified.");
  return mapPaymentVariable(
    data as unknown as PaymentVariableRow,
    currentIndex - 1,
  );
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
  return ((data ?? []) as unknown as PayrollVariableSetRow[]).map(
    mapPayrollVariable,
  );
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
