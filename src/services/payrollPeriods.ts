import { supabase } from "../lib/supabase";
import type {
  PayrollPeriod,
  PayrollPeriodDraft,
  PayrollPeriodFrequency,
  PayrollPeriodStatus,
} from "../types/payrollPeriod";

interface PayrollPeriodRow {
  id: string;
  company_id: string;
  period_code: string;
  name: string;
  frequency: PayrollPeriodFrequency;
  start_date: string;
  end_date: string;
  payment_date: string;
  input_cutoff_date: string;
  status: PayrollPeriodStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

const COLUMNS = [
  "id",
  "company_id",
  "period_code",
  "name",
  "frequency",
  "start_date",
  "end_date",
  "payment_date",
  "input_cutoff_date",
  "status",
  "notes",
  "created_at",
  "updated_at",
].join(", ");

const mapRow = (row: PayrollPeriodRow): PayrollPeriod => ({
  id:              row.id,
  companyId:       row.company_id,
  periodCode:      row.period_code,
  name:            row.name,
  frequency:       row.frequency,
  startDate:       row.start_date,
  endDate:         row.end_date,
  paymentDate:     row.payment_date,
  inputCutoffDate: row.input_cutoff_date,
  status:          row.status,
  notes:           row.notes ?? "",
  createdAt:       row.created_at,
  updatedAt:       row.updated_at,
});

export interface PayrollPeriodsData {
  periods: PayrollPeriod[];
  activePeriodId: string | null;
}

/** Load all payroll periods for the company and which one is currently active. */
export async function fetchPayrollPeriodsData(
  companyId: string,
): Promise<PayrollPeriodsData> {
  const [periodsRes, activeRes] = await Promise.all([
    supabase
      .from("payroll_periods")
      .select(COLUMNS)
      .eq("company_id", companyId)
      .order("start_date", { ascending: false }),
    supabase
      .from("active_payroll_period")
      .select("payroll_period_id")
      .eq("company_id", companyId)
      .maybeSingle(),
  ]);

  if (periodsRes.error) throw new Error(periodsRes.error.message);
  if (activeRes.error) throw new Error(activeRes.error.message);

  const periods = ((periodsRes.data ?? []) as unknown as PayrollPeriodRow[]).map(mapRow);
  const activePeriodId =
    (activeRes.data as { payroll_period_id?: string } | null)?.payroll_period_id ?? null;

  return { periods, activePeriodId };
}

async function ensureOpenPeriod(
  companyId: string,
  draft: PayrollPeriodDraft,
  blockedMessage: (status: PayrollPeriodStatus) => string,
): Promise<PayrollPeriod> {
  const { data: existingData, error: lookupError } = await supabase
    .from("payroll_periods")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .eq("period_code", draft.periodCode)
    .maybeSingle();

  if (lookupError) throw new Error(lookupError.message);

  const existing = existingData as unknown as PayrollPeriodRow | null;

  if (existing) {
    if (existing.status !== "Open") {
      throw new Error(blockedMessage(existing.status));
    }

    // Keep open period dates/frequency aligned with current Time Settings.
    const needsSync =
      existing.frequency !== draft.frequency ||
      existing.payment_date !== draft.paymentDate ||
      existing.input_cutoff_date !== draft.inputCutoffDate;

    if (!needsSync) {
      return mapRow(existing);
    }

    return syncOpenPayrollPeriod(companyId, existing.id, {
      frequency:       draft.frequency,
      paymentDate:     draft.paymentDate,
      inputCutoffDate: draft.inputCutoffDate,
    });
  }

  const { data: inserted, error: insertError } = await supabase
    .from("payroll_periods")
    .insert({
      company_id:        companyId,
      period_code:       draft.periodCode,
      name:              draft.name,
      frequency:         draft.frequency,
      start_date:        draft.startDate,
      end_date:          draft.endDate,
      payment_date:      draft.paymentDate,
      input_cutoff_date: draft.inputCutoffDate,
      status:            "Open",
      notes:             draft.notes,
    })
    .select(COLUMNS)
    .single();

  if (insertError) throw new Error(insertError.message);
  return mapRow(inserted as unknown as PayrollPeriodRow);
}

async function setActivePointer(companyId: string, payrollPeriodId: string): Promise<void> {
  const { error } = await supabase
    .from("active_payroll_period")
    .upsert(
      {
        company_id:        companyId,
        payroll_period_id: payrollPeriodId,
        updated_at:        new Date().toISOString(),
      },
      { onConflict: "company_id" },
    );

  if (error) throw new Error(error.message);
}

/**
 * Update frequency, paymentDate, and inputCutoffDate on an Open period
 * (used when Time Settings change or when loading an Open period).
 */
export async function syncOpenPayrollPeriod(
  companyId: string,
  periodId: string,
  patch: {
    frequency: PayrollPeriodFrequency;
    paymentDate: string;
    inputCutoffDate: string;
  },
): Promise<PayrollPeriod> {
  const { data, error } = await supabase
    .from("payroll_periods")
    .update({
      frequency:         patch.frequency,
      payment_date:      patch.paymentDate,
      input_cutoff_date: patch.inputCutoffDate,
      updated_at:        new Date().toISOString(),
    })
    .eq("id", periodId)
    .eq("company_id", companyId)
    .eq("status", "Open")
    .select(COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  return mapRow(data as unknown as PayrollPeriodRow);
}

/** Create (if new) and activate a payroll period for the company. */
export async function activatePayrollPeriod(
  companyId: string,
  draft: PayrollPeriodDraft,
): Promise<PayrollPeriod> {
  const chosen = await ensureOpenPeriod(companyId, draft, (status) =>
    status === "Locked"
      ? "This payroll period is locked and cannot be activated."
      : "This payroll period is closed. Reopen it through the system administrator before selecting it.",
  );

  await setActivePointer(companyId, chosen.id);
  return chosen;
}

/**
 * Close the currently active period and roll over to the next period.
 * Checks that the target period isn't Closed/Locked before closing the current one.
 */
export async function rolloverPayrollPeriod(
  companyId: string,
  currentPeriodId: string,
  nextDraft: PayrollPeriodDraft,
): Promise<{ closedPeriod: PayrollPeriod; nextPeriod: PayrollPeriod }> {
  const nextPeriod = await ensureOpenPeriod(
    companyId,
    nextDraft,
    (status) =>
      `${nextDraft.name} already exists and is ${status.toLowerCase()}. It cannot be used for rollover.`,
  );

  const now = new Date().toISOString();
  const { data: closedData, error: closeError } = await supabase
    .from("payroll_periods")
    .update({ status: "Closed", updated_at: now })
    .eq("id", currentPeriodId)
    .eq("company_id", companyId)
    .select(COLUMNS)
    .single();

  if (closeError) throw new Error(closeError.message);

  await setActivePointer(companyId, nextPeriod.id);

  return {
    closedPeriod: mapRow(closedData as unknown as PayrollPeriodRow),
    nextPeriod,
  };
}
