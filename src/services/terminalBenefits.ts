import { supabase } from "../lib/supabase";

export interface TerminalBenefit {
  id: string;
  picklistItemId: string | null;
  name: string;
  description: string;
  active: boolean;
}

export type TerminalBenefitInput = {
  picklistItemId?: string | null;
  name: string;
  description: string;
  active: boolean;
};

interface TerminalBenefitRow {
  id: string;
  picklist_item_id: string | null;
  name: string;
  description: string;
  active: boolean;
}

const COLUMNS = "id, picklist_item_id, name, description, active";

const mapRow = (row: TerminalBenefitRow): TerminalBenefit => ({
  id:             row.id,
  picklistItemId: row.picklist_item_id ?? null,
  name:           row.name,
  description:    row.description ?? "",
  active:         row.active,
});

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
    .select(COLUMNS)
    .eq("company_id", companyId)
    .order("created_at", { ascending: true });

  raiseError(error, "Terminal benefit already exists.");
  return ((data ?? []) as unknown as TerminalBenefitRow[]).map(mapRow);
}

export async function createTerminalBenefitRow(
  companyId: string,
  input: TerminalBenefitInput,
): Promise<TerminalBenefit> {
  const name = input.name.trim();
  if (!name) throw new Error("Enter a name.");

  const { data, error } = await supabase
    .from("terminal_benefits")
    .insert({
      company_id:       companyId,
      picklist_item_id: input.picklistItemId ?? null,
      name,
      description:      input.description.trim(),
      active:           input.active,
    })
    .select(COLUMNS)
    .single();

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
  if (input.active !== undefined) patch.active = input.active;

  const { data, error } = await supabase
    .from("terminal_benefits")
    .update(patch)
    .eq("id", id)
    .eq("company_id", companyId)
    .select(COLUMNS)
    .single();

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

  raiseError(error, "Failed to delete terminal benefit.");
}
