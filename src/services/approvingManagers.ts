import { supabase } from "../lib/supabase";
import type {
  ApprovalTaskType,
  ApprovingManagerRecord,
  CompanyApproverSummary,
} from "../types/approvingManager";
import type { RoleId } from "../types/systemUser";

interface ApprovingManagerRow {
  id: string;
  company_id: string;
  user_id: string;
  task_type: ApprovalTaskType;
  active: boolean;
  notes: string;
  assigned_by: string | null;
  created_at: string;
  updated_at: string;
}

interface CompanyApproverRpcRow {
  id: string;
  user_id: string;
  full_name: string;
  role: RoleId;
  task_type: ApprovalTaskType;
  active: boolean;
  notes: string;
}

const COLUMNS =
  "id, company_id, user_id, task_type, active, notes, assigned_by, created_at, updated_at";

function mapRow(row: ApprovingManagerRow): ApprovingManagerRecord {
  return {
    id:         row.id,
    companyId:  row.company_id,
    userId:     row.user_id,
    taskType:   row.task_type,
    active:     row.active,
    notes:      row.notes ?? "",
    assignedBy: row.assigned_by ?? undefined,
    createdAt:  row.created_at,
    updatedAt:  row.updated_at,
  };
}

/**
 * Fetch all approving manager assignments for the current company.
 */
export async function fetchApprovingManagers(
  companyId: string,
): Promise<ApprovingManagerRecord[]> {
  const { data, error } = await supabase
    .from("approving_managers")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .order("task_type")
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return ((data ?? []) as ApprovingManagerRow[]).map(mapRow);
}

/**
 * Fetch the active approval task types assigned to a specific user.
 * Returns [] if the table is not yet migrated so auth/session never breaks.
 */
export async function fetchUserApprovalTasks(
  userId: string,
  companyId: string,
): Promise<ApprovalTaskType[]> {
  try {
    const { data, error } = await supabase
      .from("approving_managers")
      .select("task_type")
      .eq("company_id", companyId)
      .eq("user_id", userId)
      .eq("active", true);

    if (error) return [];
    return ((data ?? []) as { task_type: ApprovalTaskType }[]).map(
      (row) => row.task_type,
    );
  } catch {
    return [];
  }
}

/**
 * Fetch company approver directory via safe RPC (accessible to any active company user).
 */
export async function fetchCompanyApproversDirectory(
  taskType?: ApprovalTaskType,
): Promise<CompanyApproverSummary[]> {
  const { data, error } = await supabase.rpc("list_company_approvers", {
    p_task_type: taskType ?? null,
  });

  if (error) throw new Error(error.message);
  return ((data ?? []) as CompanyApproverRpcRow[]).map((row) => ({
    id:       row.id,
    userId:   row.user_id,
    fullName: row.full_name,
    role:     row.role,
    taskType: row.task_type,
    active:   row.active,
    notes:    row.notes ?? "",
  }));
}

/**
 * Authorize or revoke a single (user, taskType) assignment.
 */
export async function upsertApprovingManager(
  companyId: string,
  input: {
    userId: string;
    taskType: ApprovalTaskType;
    active: boolean;
    notes?: string;
    assignedBy?: string;
  },
): Promise<ApprovingManagerRecord> {
  const payload: Record<string, unknown> = {
    company_id: companyId,
    user_id:    input.userId,
    task_type:  input.taskType,
    active:     input.active,
    updated_at: new Date().toISOString(),
  };

  if (input.notes !== undefined) {
    payload.notes = input.notes.trim();
  }
  if (input.assignedBy !== undefined) {
    payload.assigned_by = input.assignedBy;
  }

  const { data, error } = await supabase
    .from("approving_managers")
    .upsert(payload, { onConflict: "company_id,user_id,task_type" })
    .select(COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  return mapRow(data as ApprovingManagerRow);
}

/**
 * Remove an approving manager assignment completely.
 */
export async function deleteApprovingManager(
  companyId: string,
  id: string,
): Promise<void> {
  const { error } = await supabase
    .from("approving_managers")
    .delete()
    .eq("id", id)
    .eq("company_id", companyId);

  if (error) throw new Error(error.message);
}
