import { supabase } from "../lib/supabase";
import { logSystemNotification } from "./notificationLogger";
import type {
  JournalEntrySide,
  PayrollJournalLine,
  PersistedPayrollJournalEntry,
} from "../types/glJournal";
import type { AllocationType } from "../types/accountAllocation";

export const GL_ACCOUNTS_UPDATED_EVENT = "payroll:gl-accounts-updated";

export function emitGlAccountsUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(GL_ACCOUNTS_UPDATED_EVENT));
  }
}

interface JournalEntryRow {
  id: string;
  run_id: string;
  payroll_period_id: string;
  payroll_period_name: string;
  allocation_type: AllocationType;
  allocation_code: string;
  cost_center_id: string;
  cost_center_code: string;
  cost_center_name: string;
  gl_account_id: string;
  account_number: string;
  account_description: string;
  entry_side: JournalEntrySide;
  amount: number | string;
  narration: string;
  created_at: string;
}

const COLUMNS = [
  "id",
  "run_id",
  "payroll_period_id",
  "payroll_period_name",
  "allocation_type",
  "allocation_code",
  "cost_center_id",
  "cost_center_code",
  "cost_center_name",
  "gl_account_id",
  "account_number",
  "account_description",
  "entry_side",
  "amount",
  "narration",
  "created_at",
].join(", ");

export async function fetchPayrollJournalEntriesForRun(
  companyId: string,
  runId: string,
): Promise<PersistedPayrollJournalEntry[]> {
  if (!companyId || !runId) return [];

  const { data, error } = await supabase
    .from("payroll_journal_entries")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .eq("run_id", runId)
    .order("created_at", { ascending: true });

  if (error) {
    return [];
  }

  return ((data ?? []) as unknown as JournalEntryRow[]).map((row) => ({
    id: row.id,
    runId: row.run_id,
    payrollPeriodId: row.payroll_period_id,
    payrollPeriodName: row.payroll_period_name,
    allocationType: row.allocation_type,
    allocationCode: row.allocation_code ?? "",
    costCenterId: row.cost_center_id,
    costCenterCode: row.cost_center_code ?? "",
    costCenterName: row.cost_center_name ?? "",
    glAccountId: row.gl_account_id,
    accountNumber: row.account_number,
    accountDescription: row.account_description ?? "",
    entrySide: row.entry_side,
    amount: Number(row.amount || 0),
    narration: row.narration ?? "",
    createdAt: row.created_at,
  }));
}

export async function postPayrollRunToGL(params: {
  companyId: string;
  runId: string;
  periodName: string;
  runNumber: number;
  entries: PayrollJournalLine[];
  actorId?: string;
  actorName?: string;
}): Promise<{ journalPostedAt: string }> {
  const { error, data } = await supabase.rpc("post_payroll_run_to_gl", {
    p_run_id: params.runId,
    p_entries: params.entries,
  });

  if (error) throw new Error(error.message);

  const postedAt =
    (data as { journal_posted_at?: string } | null)?.journal_posted_at ??
    new Date().toISOString();

  emitGlAccountsUpdated();

  const totalDebit = params.entries
    .filter((e) => e.entrySide === "debit")
    .reduce((s, e) => s + e.amount, 0);

  void logSystemNotification({
    companyId: params.companyId,
    category: "payroll",
    severity: "success",
    title: `GL Journal Posted (${params.periodName} Run #${params.runNumber})`,
    message: `Posted ${params.entries.length} balanced journal line(s) totaling TZS ${Math.round(totalDebit).toLocaleString()} to General Ledger accounts.`,
    actionPath: "/payroll",
    actorId: params.actorId,
    actorName: params.actorName,
  });

  return { journalPostedAt: postedAt };
}
