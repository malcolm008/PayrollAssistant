import { supabase } from "../lib/supabase";
import type { TerminalBenefitCalculationMethod } from "../types/termination";

export interface TerminalBenefit {
  id: string;
  picklistItemId: string | null;
  name: string;
  description: string;
  calculationMethod: TerminalBenefitCalculationMethod;
  defaultValue: number;
  taxable: boolean;
  pensionable: boolean;
  active: boolean;
}

export type TerminalBenefitInput = {
  picklistItemId?: string | null;
  name: string;
  description: string;
  calculationMethod?: TerminalBenefitCalculationMethod;
  defaultValue?: number;
  taxable?: boolean;
  pensionable?: boolean;
  active: boolean;
};

interface TerminalBenefitRow {
  id: string;
  picklist_item_id: string | null;
  name: string;
  description: string;
  calculation_method?: TerminalBenefitCalculationMethod;
  default_value?: number | string | null;
  taxable?: boolean | null;
  pensionable?: boolean | null;
  active: boolean;
}

const LEGACY_COLUMNS = "id, picklist_item_id, name, description, active";
const EXTENDED_COLUMNS =
  "id, picklist_item_id, name, description, calculation_method, default_value, taxable, pensionable, active";

const mapRow = (row: TerminalBenefitRow): TerminalBenefit => ({
  id:                row.id,
  picklistItemId:    row.picklist_item_id ?? null,
  name:              row.name,
  description:       row.description ?? "",
  calculationMethod: row.calculation_method ?? "manual",
  defaultValue:      Number(row.default_value ?? 0),
  taxable:           row.taxable ?? true,
  pensionable:       row.pensionable ?? false,
  active:            row.active,
});

function isMissingRuleColumnError(error: { message?: string } | null): boolean {
  const msg = (error?.message ?? "").toLowerCase();
  return (
    msg.includes("calculation_method") ||
    msg.includes("default_value") ||
    msg.includes("taxable") ||
    msg.includes("pensionable")
  );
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

export async function fetchTerminalBenefits(
  companyId: string,
): Promise<TerminalBenefit[]> {
  const { data, error } = await supabase
    .from("terminal_benefits")
    .select(EXTENDED_COLUMNS)
    .eq("company_id", companyId)
    .order("created_at", { ascending: true });

  if (error && isMissingRuleColumnError(error)) {
    const legacy = await supabase
      .from("terminal_benefits")
      .select(LEGACY_COLUMNS)
      .eq("company_id", companyId)
      .order("created_at", { ascending: true });

    raiseError(legacy.error, "Terminal benefit already exists.");
    return ((legacy.data ?? []) as unknown as TerminalBenefitRow[]).map(mapRow);
  }

  raiseError(error, "Terminal benefit already exists.");
  return ((data ?? []) as unknown as TerminalBenefitRow[]).map(mapRow);
}

export async function createTerminalBenefitRow(
  companyId: string,
  input: TerminalBenefitInput,
): Promise<TerminalBenefit> {
  const name = input.name.trim();
  if (!name) throw new Error("Enter a name.");

  const calcMethod = input.calculationMethod ?? "manual";
  const defaultVal = Number(input.defaultValue ?? 0);
  const taxable = input.taxable ?? true;
  const pensionable = input.pensionable ?? false;

  const { data, error } = await supabase
    .from("terminal_benefits")
    .insert({
      company_id:         companyId,
      picklist_item_id:   input.picklistItemId ?? null,
      name,
      description:        input.description.trim(),
      calculation_method: calcMethod,
      default_value:      defaultVal,
      taxable,
      pensionable,
      active:             input.active,
    })
    .select(EXTENDED_COLUMNS)
    .single();

  if (error && isMissingRuleColumnError(error)) {
    const legacy = await supabase
      .from("terminal_benefits")
      .insert({
        company_id:       companyId,
        picklist_item_id: input.picklistItemId ?? null,
        name,
        description:      input.description.trim(),
        active:           input.active,
      })
      .select(LEGACY_COLUMNS)
      .single();

    raiseError(legacy.error, `"${name}" already exists.`);
    return mapRow({
      ...(legacy.data as unknown as TerminalBenefitRow),
      calculation_method: calcMethod,
      default_value:      defaultVal,
      taxable,
      pensionable,
    });
  }

  raiseError(error, `"${name}" already exists.`);
  return mapRow(data as unknown as TerminalBenefitRow);
}

export async function updateTerminalBenefitRow(
  companyId: string,
  id: string,
  input: Partial<TerminalBenefitInput>,
): Promise<TerminalBenefit> {
  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.picklistItemId !== undefined) {
    patch.picklist_item_id = input.picklistItemId;
  }
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) throw new Error("Enter a name.");
    patch.name = name;
  }
  if (input.description !== undefined) patch.description = input.description.trim();
  if (input.calculationMethod !== undefined) patch.calculation_method = input.calculationMethod;
  if (input.defaultValue !== undefined) patch.default_value = Number(input.defaultValue || 0);
  if (input.taxable !== undefined) patch.taxable = input.taxable;
  if (input.pensionable !== undefined) patch.pensionable = input.pensionable;
  if (input.active !== undefined) patch.active = input.active;

  const { data, error } = await supabase
    .from("terminal_benefits")
    .update(patch)
    .eq("id", id)
    .eq("company_id", companyId)
    .select(EXTENDED_COLUMNS)
    .single();

  if (error && isMissingRuleColumnError(error)) {
    const legacyPatch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.picklist_item_id !== undefined) legacyPatch.picklist_item_id = patch.picklist_item_id;
    if (patch.name !== undefined) legacyPatch.name = patch.name;
    if (patch.description !== undefined) legacyPatch.description = patch.description;
    if (patch.active !== undefined) legacyPatch.active = patch.active;

    const legacy = await supabase
      .from("terminal_benefits")
      .update(legacyPatch)
      .eq("id", id)
      .eq("company_id", companyId)
      .select(LEGACY_COLUMNS)
      .single();

    raiseError(legacy.error, `"${input.name?.trim() ?? "Item"}" already exists.`);
    return mapRow({
      ...(legacy.data as unknown as TerminalBenefitRow),
      calculation_method: input.calculationMethod ?? "manual",
      default_value:      input.defaultValue ?? 0,
      taxable:            input.taxable ?? true,
      pensionable:        input.pensionable ?? false,
    });
  }

  raiseError(error, `"${input.name?.trim() ?? "Item"}" already exists.`);
  return mapRow(data as unknown as TerminalBenefitRow);
}

export async function deleteTerminalBenefitRow(
  companyId: string,
  id: string,
): Promise<void> {
  const { error } = await supabase
    .from("terminal_benefits")
    .delete()
    .eq("id", id)
    .eq("company_id", companyId);

  raiseError(error, "Unable to delete terminal benefit.");
}
