import { supabase } from "../lib/supabase";
import { recordAdvanceRepaymentRow } from "./advances";
import { fetchLoans, recordLoanRepaymentRow } from "./loans";
import { emitGlAccountsUpdated } from "./glJournal";
import { logSystemNotification } from "./notificationLogger";
import type { AdvanceRecord } from "../types/advance";
import type { LoanRecord } from "../types/loan";
import {
  DEFAULT_STATUTORY_SETTINGS,
  type CalculatedPayrollBreakdown,
  type CalculatedPayrollEmployee,
  type CompanyStatutorySettings,
  type PayrollRunRecord,
  type PayrollRunStatus,
  type PayrollTotalsSummary,
  type PensionBasis,
} from "../types/payrollCalculation";
import type { PayrollRegistrationStatus } from "../types/payrollRegistration";

interface StatutorySettingsRow {
  nssf_employee_percent: number | string;
  nssf_employer_percent: number | string;
  psssf_employee_percent: number | string;
  psssf_employer_percent: number | string;
  zssf_employee_percent: number | string;
  zssf_employer_percent: number | string;
  other_employee_percent: number | string;
  other_employer_percent: number | string;
  pension_basis: PensionBasis;
  wcf_employer_percent: number | string;
  sdl_employer_percent: number | string;
  trade_union_percent: number | string;
  trade_union_fixed: number | string;
  pf_deductible_from_tax: boolean;
  include_advance_ledger: boolean;
  include_loan_ledger?: boolean;
  protect_net_pay?: boolean;
}

interface PayrollRunRow {
  id: string;
  company_id: string;
  payroll_period_id: string;
  payroll_period_name: string;
  run_number: number;
  status: PayrollRunStatus;
  tax_source: "period" | "general" | "default";
  employee_count: number;
  total_basic_salary: number | string;
  total_allowances: number | string;
  total_overtime: number | string;
  total_gross_pay: number | string;
  total_paye: number | string;
  total_pension_employee: number | string;
  total_pf_employee: number | string;
  total_other_deductions: number | string;
  total_deductions: number | string;
  total_net_pay: number | string;
  total_employer_pension: number | string;
  total_employer_pf: number | string;
  total_employer_wcf: number | string;
  total_employer_sdl: number | string;
  total_employer_cost: number | string;
  broadcast_message: string;
  notes: string;
  processed_by_name: string;
  processed_at: string;
  approved_by_name: string | null;
  approved_at: string | null;
  paid_at: string | null;
  journal_posted?: boolean;
  journal_posted_at?: string | null;
}

interface PayrollRunItemRow {
  run_id: string;
  employee_id: string;
  employee_number: string;
  employee_name: string;
  department: string;
  job_title: string;
  currency: string;
  payment_status: "Active" | "On Hold" | "Suspended";
  basic_salary: number | string;
  allowances_total: number | string;
  overtime_amount: number | string;
  gross_pay: number | string;
  taxable_gross: number | string;
  pensionable_pay: number | string;
  chargeable_income: number | string;
  paye: number | string;
  pension_scheme: string;
  pension_employee: number | string;
  pension_employer: number | string;
  pf_employee: number | string;
  pf_employer: number | string;
  trade_union_dues: number | string;
  deductions_input: number | string;
  bills_input: number | string;
  advances_input: number | string;
  advance_ledger: number | string;
  loan_ledger?: number | string;
  total_deductions: number | string;
  net_pay: number | string;
  wcf_employer: number | string;
  sdl_employer: number | string;
  total_employer_cost: number | string;
  breakdown: CalculatedPayrollBreakdown | null;
}

const STATUTORY_COLUMNS = [
  "nssf_employee_percent",
  "nssf_employer_percent",
  "psssf_employee_percent",
  "psssf_employer_percent",
  "zssf_employee_percent",
  "zssf_employer_percent",
  "other_employee_percent",
  "other_employer_percent",
  "pension_basis",
  "wcf_employer_percent",
  "sdl_employer_percent",
  "trade_union_percent",
  "trade_union_fixed",
  "pf_deductible_from_tax",
  "include_advance_ledger",
  "include_loan_ledger",
  "protect_net_pay",
].join(", ");

const RUN_COLUMNS = [
  "id",
  "company_id",
  "payroll_period_id",
  "payroll_period_name",
  "run_number",
  "status",
  "tax_source",
  "employee_count",
  "total_basic_salary",
  "total_allowances",
  "total_overtime",
  "total_gross_pay",
  "total_paye",
  "total_pension_employee",
  "total_pf_employee",
  "total_other_deductions",
  "total_deductions",
  "total_net_pay",
  "total_employer_pension",
  "total_employer_pf",
  "total_employer_wcf",
  "total_employer_sdl",
  "total_employer_cost",
  "broadcast_message",
  "notes",
  "processed_by_name",
  "processed_at",
  "approved_by_name",
  "approved_at",
  "paid_at",
  "journal_posted",
  "journal_posted_at",
].join(", ");

const ITEM_COLUMNS = [
  "run_id",
  "employee_id",
  "employee_number",
  "employee_name",
  "department",
  "job_title",
  "currency",
  "payment_status",
  "basic_salary",
  "allowances_total",
  "overtime_amount",
  "gross_pay",
  "taxable_gross",
  "pensionable_pay",
  "chargeable_income",
  "paye",
  "pension_scheme",
  "pension_employee",
  "pension_employer",
  "pf_employee",
  "pf_employer",
  "trade_union_dues",
  "deductions_input",
  "bills_input",
  "advances_input",
  "advance_ledger",
  "loan_ledger",
  "total_deductions",
  "net_pay",
  "wcf_employer",
  "sdl_employer",
  "total_employer_cost",
  "breakdown",
].join(", ");

function mapStatutoryRow(row: StatutorySettingsRow): CompanyStatutorySettings {
  return {
    nssfEmployeePercent:  Number(row.nssf_employee_percent ?? 10),
    nssfEmployerPercent:  Number(row.nssf_employer_percent ?? 10),
    psssfEmployeePercent: Number(row.psssf_employee_percent ?? 5),
    psssfEmployerPercent: Number(row.psssf_employer_percent ?? 15),
    zssfEmployeePercent:  Number(row.zssf_employee_percent ?? 7),
    zssfEmployerPercent:  Number(row.zssf_employer_percent ?? 13),
    otherEmployeePercent: Number(row.other_employee_percent ?? 10),
    otherEmployerPercent: Number(row.other_employer_percent ?? 10),
    pensionBasis:         row.pension_basis ?? "pensionable_earnings",
    wcfEmployerPercent:   Number(row.wcf_employer_percent ?? 0.5),
    sdlEmployerPercent:   Number(row.sdl_employer_percent ?? 3.5),
    tradeUnionPercent:    Number(row.trade_union_percent ?? 0),
    tradeUnionFixed:      Number(row.trade_union_fixed ?? 0),
    pfDeductibleFromTax:  Boolean(row.pf_deductible_from_tax),
    includeAdvanceLedger: Boolean(row.include_advance_ledger),
    includeLoanLedger:    row.include_loan_ledger ?? true,
    protectNetPay:        row.protect_net_pay ?? true,
  };
}

function emptyBreakdown(): CalculatedPayrollBreakdown {
  return {
    permanentEarnings: [],
    temporaryEarnings: [],
    otherTemporaryEarnings: [],
    deductionItems: [],
    billItems: [],
    advanceInputItems: [],
    advanceLedgerItems: [],
    loanLedgerItems: [],
    attendance: {
      daysBasis: "fixed",
      basisDays: 26,
      standardHoursPerDay: 8,
      hourlyRate: 0,
      daysWorked: 0,
      daysAbsent: 0,
      daysLate: 0,
      leaveDays: 0,
      regularHours: 0,
      normalOvertimeHours: 0,
      holidayOvertimeHours: 0,
      billableNormalOvertimeHours: 0,
      billableHolidayOvertimeHours: 0,
      normalOvertimePay: 0,
      holidayOvertimePay: 0,
    },
    tax: {
      taxableGross: 0,
      pensionTaxRelief: 0,
      pfTaxRelief: 0,
      chargeableIncome: 0,
      bandPercent: 0,
      taxSource: "default",
    },
    increment: {
      hasPendingIncrement: false,
    },
    banking: {},
  };
}

function mapRunItem(
  row: PayrollRunItemRow,
  runStatus: PayrollRunStatus,
): CalculatedPayrollEmployee {
  const breakdown = row.breakdown ?? emptyBreakdown();
  const permTotal = breakdown.permanentEarnings.reduce(
    (s, i) => s + Number(i.amount || 0),
    0,
  );
  const tempTotal = breakdown.temporaryEarnings.reduce(
    (s, i) => s + Number(i.amount || 0),
    0,
  );
  const otherTaxable = breakdown.otherTemporaryEarnings
    .filter((i) => i.treatment === "taxable_no_pension")
    .reduce((s, i) => s + Number(i.amount || 0), 0);
  const otherPension = breakdown.otherTemporaryEarnings
    .filter((i) => i.treatment === "pension_non_taxable")
    .reduce((s, i) => s + Number(i.amount || 0), 0);
  const otherExempt = breakdown.otherTemporaryEarnings
    .filter((i) => i.treatment === "non_taxable_no_pension")
    .reduce((s, i) => s + Number(i.amount || 0), 0);

  const regStatus: PayrollRegistrationStatus =
    runStatus === "Paid"
      ? "Paid"
      : runStatus === "Voided"
        ? "Registered"
        : "Processed";

  const netPay = Number(row.net_pay || 0);
  const loanLedger =
    row.loan_ledger !== undefined && row.loan_ledger !== null
      ? Number(row.loan_ledger)
      : (breakdown.loanLedgerItems ?? []).reduce(
          (s, i) => s + Number(i.amount || 0),
          0,
        );

  return {
    employeeId:               row.employee_id,
    employeeNumber:           row.employee_number ?? "",
    employeeName:             row.employee_name,
    department:               row.department ?? "",
    jobTitle:                 row.job_title ?? "",
    costCode:                 "",
    currency:                 row.currency || "TZS",
    paymentStatus:            row.payment_status ?? "Active",
    registrationStatus:       regStatus,
    sdlExemption:             Number(row.sdl_employer || 0) === 0,

    basicSalary:              Number(row.basic_salary || 0),
    permanentTotal:           permTotal,
    temporaryTotal:           tempTotal,
    otherTaxableNoPension:    otherTaxable,
    otherPensionNonTaxable:   otherPension,
    otherNonTaxableNoPension: otherExempt,
    allowancesTotal:          Number(row.allowances_total || 0),
    overtimeAmount:           Number(row.overtime_amount || 0),
    grossPay:                 Number(row.gross_pay || 0),

    taxableGross:             Number(row.taxable_gross || 0),
    pensionablePay:           Number(row.pensionable_pay || 0),
    chargeableIncome:         Number(row.chargeable_income || 0),

    paye:                     Number(row.paye || 0),
    pensionScheme:            row.pension_scheme ?? "",
    pensionEmployee:          Number(row.pension_employee || 0),
    pfEmployee:               Number(row.pf_employee || 0),
    tradeUnionDues:           Number(row.trade_union_dues || 0),
    deductionsInput:          Number(row.deductions_input || 0),
    billsInput:               Number(row.bills_input || 0),
    advancesInput:            Number(row.advances_input || 0),
    advanceLedger:            Number(row.advance_ledger || 0),
    loanLedger,
    totalDeductions:          Number(row.total_deductions || 0),
    netPay,

    pensionEmployer:          Number(row.pension_employer || 0),
    pfEmployer:               Number(row.pf_employer || 0),
    wcfEmployer:              Number(row.wcf_employer || 0),
    sdlEmployer:              Number(row.sdl_employer || 0),
    totalEmployerCost:        Number(row.total_employer_cost || 0),

    hasMissingProfile:        false,
    hasNegativeNet:           netPay < 0,
    breakdown,
  };
}

function mapRunRow(
  row: PayrollRunRow,
  items: CalculatedPayrollEmployee[],
): PayrollRunRecord {
  return {
    id:                row.id,
    companyId:         row.company_id,
    payrollPeriodId:   row.payroll_period_id,
    payrollPeriodName: row.payroll_period_name,
    runNumber:         Number(row.run_number || 1),
    status:            row.status,
    taxSource:         row.tax_source ?? "default",
    totals: {
      employeeCount:         Number(row.employee_count || items.length),
      totalBasicSalary:      Number(row.total_basic_salary || 0),
      totalAllowances:       Number(row.total_allowances || 0),
      totalOvertime:         Number(row.total_overtime || 0),
      totalGrossPay:         Number(row.total_gross_pay || 0),
      totalPaye:             Number(row.total_paye || 0),
      totalPensionEmployee:  Number(row.total_pension_employee || 0),
      totalPfEmployee:       Number(row.total_pf_employee || 0),
      totalOtherDeductions:  Number(row.total_other_deductions || 0),
      totalDeductions:       Number(row.total_deductions || 0),
      totalNetPay:           Number(row.total_net_pay || 0),
      totalEmployerPension:  Number(row.total_employer_pension || 0),
      totalEmployerPf:       Number(row.total_employer_pf || 0),
      totalEmployerWcf:      Number(row.total_employer_wcf || 0),
      totalEmployerSdl:      Number(row.total_employer_sdl || 0),
      totalEmployerCost:     Number(row.total_employer_cost || 0),
      onHoldCount:           items.filter((i) => i.paymentStatus !== "Active").length,
      negativeNetCount:      items.filter((i) => i.hasNegativeNet).length,
      pendingIncrementCount: items.filter((i) => i.breakdown.increment.hasPendingIncrement).length,
    },
    broadcastMessage: row.broadcast_message ?? "",
    notes:            row.notes ?? "",
    processedByName:  row.processed_by_name ?? "",
    processedAt:      row.processed_at,
    approvedByName:   row.approved_by_name ?? undefined,
    approvedAt:       row.approved_at ?? undefined,
    paidAt:           row.paid_at ?? undefined,
    journalPosted:    Boolean(row.journal_posted),
    journalPostedAt:  row.journal_posted_at ?? undefined,
    items,
  };
}

export async function fetchCompanyStatutorySettings(
  companyId: string,
): Promise<CompanyStatutorySettings> {
  const { data, error } = await supabase
    .from("company_statutory_settings")
    .select(STATUTORY_COLUMNS)
    .eq("company_id", companyId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return DEFAULT_STATUTORY_SETTINGS;
  return mapStatutoryRow(data as unknown as StatutorySettingsRow);
}

export async function upsertCompanyStatutorySettings(
  companyId: string,
  settings: CompanyStatutorySettings,
  updatedBy?: string,
): Promise<CompanyStatutorySettings> {
  const { data, error } = await supabase
    .from("company_statutory_settings")
    .upsert(
      {
        company_id:             companyId,
        nssf_employee_percent:  settings.nssfEmployeePercent,
        nssf_employer_percent:  settings.nssfEmployerPercent,
        psssf_employee_percent: settings.psssfEmployeePercent,
        psssf_employer_percent: settings.psssfEmployerPercent,
        zssf_employee_percent:  settings.zssfEmployeePercent,
        zssf_employer_percent:  settings.zssfEmployerPercent,
        other_employee_percent: settings.otherEmployeePercent,
        other_employer_percent: settings.otherEmployerPercent,
        pension_basis:          settings.pensionBasis,
        wcf_employer_percent:   settings.wcfEmployerPercent,
        sdl_employer_percent:   settings.sdlEmployerPercent,
        trade_union_percent:    settings.tradeUnionPercent,
        trade_union_fixed:      settings.tradeUnionFixed,
        pf_deductible_from_tax: settings.pfDeductibleFromTax,
        include_advance_ledger: settings.includeAdvanceLedger,
        include_loan_ledger:    settings.includeLoanLedger,
        protect_net_pay:        settings.protectNetPay,
        updated_by:             updatedBy ?? null,
        updated_at:             new Date().toISOString(),
      },
      { onConflict: "company_id" },
    )
    .select(STATUTORY_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  return mapStatutoryRow(data as unknown as StatutorySettingsRow);
}

export async function fetchPayrollRuns(
  companyId: string,
): Promise<PayrollRunRecord[]> {
  const { data: runsData, error: runsError } = await supabase
    .from("payroll_runs")
    .select(RUN_COLUMNS)
    .eq("company_id", companyId)
    .order("processed_at", { ascending: false });

  if (runsError) throw new Error(runsError.message);
  const runRows = (runsData ?? []) as unknown as PayrollRunRow[];
  if (runRows.length === 0) return [];

  const runIds = runRows.map((r) => r.id);
  const { data: itemsData, error: itemsError } = await supabase
    .from("payroll_run_items")
    .select(ITEM_COLUMNS)
    .eq("company_id", companyId)
    .in("run_id", runIds)
    .order("employee_name", { ascending: true });

  if (itemsError) throw new Error(itemsError.message);

  const runStatusMap = new Map(runRows.map((r) => [r.id, r.status]));
  const byRun = new Map<string, CalculatedPayrollEmployee[]>();
  for (const row of (itemsData ?? []) as unknown as PayrollRunItemRow[]) {
    const status = runStatusMap.get(row.run_id) ?? "Processed";
    const list = byRun.get(row.run_id) ?? [];
    list.push(mapRunItem(row, status));
    byRun.set(row.run_id, list);
  }

  return runRows.map((row) => mapRunRow(row, byRun.get(row.id) ?? []));
}

export async function saveProcessedPayrollRun(params: {
  companyId: string;
  payrollPeriodId: string;
  payrollPeriodName: string;
  taxSource: "period" | "general" | "default";
  totals: PayrollTotalsSummary;
  items: CalculatedPayrollEmployee[];
  broadcastMessage: string;
  notes?: string;
  processedBy?: string;
  processedByName?: string;
  previousRunsCountForPeriod: number;
}): Promise<PayrollRunRecord> {
  if (params.items.length === 0) {
    throw new Error("Cannot process payroll with zero registered employees.");
  }

  const runPayload = {
    company_id:             params.companyId,
    payroll_period_id:      params.payrollPeriodId,
    payroll_period_name:    params.payrollPeriodName,
    run_number:             params.previousRunsCountForPeriod + 1,
    status:                 "Processed" as const,
    tax_source:             params.taxSource,
    employee_count:         params.totals.employeeCount,
    total_basic_salary:     params.totals.totalBasicSalary,
    total_allowances:       params.totals.totalAllowances,
    total_overtime:         params.totals.totalOvertime,
    total_gross_pay:        params.totals.totalGrossPay,
    total_paye:             params.totals.totalPaye,
    total_pension_employee: params.totals.totalPensionEmployee,
    total_pf_employee:      params.totals.totalPfEmployee,
    total_other_deductions: params.totals.totalOtherDeductions,
    total_deductions:       params.totals.totalDeductions,
    total_net_pay:          params.totals.totalNetPay,
    total_employer_pension: params.totals.totalEmployerPension,
    total_employer_pf:      params.totals.totalEmployerPf,
    total_employer_wcf:     params.totals.totalEmployerWcf,
    total_employer_sdl:     params.totals.totalEmployerSdl,
    total_employer_cost:    params.totals.totalEmployerCost,
    broadcast_message:      params.broadcastMessage.trim(),
    notes:                  (params.notes ?? "").trim(),
    processed_by:           params.processedBy ?? null,
    processed_by_name:      (params.processedByName ?? "").trim(),
    processed_at:           new Date().toISOString(),
  };

  const { data: runData, error: runError } = await supabase
    .from("payroll_runs")
    .insert(runPayload)
    .select(RUN_COLUMNS)
    .single();

  if (runError) throw new Error(runError.message);
  const runRow = runData as unknown as PayrollRunRow;

  const itemRows = params.items.map((item) => ({
    company_id:          params.companyId,
    run_id:              runRow.id,
    payroll_period_id:   params.payrollPeriodId,
    employee_id:         item.employeeId,
    employee_number:     item.employeeNumber,
    employee_name:       item.employeeName,
    department:          item.department,
    job_title:           item.jobTitle,
    currency:            item.currency,
    payment_status:      item.paymentStatus,
    basic_salary:        item.basicSalary,
    allowances_total:    item.allowancesTotal,
    overtime_amount:     item.overtimeAmount,
    gross_pay:           item.grossPay,
    taxable_gross:       item.taxableGross,
    pensionable_pay:     item.pensionablePay,
    chargeable_income:   item.chargeableIncome,
    paye:                item.paye,
    pension_scheme:      item.pensionScheme,
    pension_employee:    item.pensionEmployee,
    pension_employer:    item.pensionEmployer,
    pf_employee:         item.pfEmployee,
    pf_employer:         item.pfEmployer,
    trade_union_dues:    item.tradeUnionDues,
    deductions_input:    item.deductionsInput,
    bills_input:         item.billsInput,
    advances_input:      item.advancesInput,
    advance_ledger:      item.advanceLedger,
    loan_ledger:         item.loanLedger ?? 0,
    total_deductions:    item.totalDeductions,
    net_pay:             item.netPay,
    wcf_employer:        item.wcfEmployer,
    sdl_employer:        item.sdlEmployer,
    total_employer_cost: item.totalEmployerCost,
    breakdown:           item.breakdown,
  }));

  const { error: itemsError } = await supabase
    .from("payroll_run_items")
    .insert(itemRows);

  if (itemsError) {
    await supabase
      .from("payroll_runs")
      .delete()
      .eq("id", runRow.id)
      .eq("company_id", params.companyId);
    throw new Error(itemsError.message);
  }

  const run = mapRunRow(runRow, params.items);
  void logSystemNotification({
    companyId: params.companyId,
    category: "payroll",
    severity: "action",
    title: `Payroll Run #${run.runNumber} Processed`,
    message: `${params.payrollPeriodName} processed for ${params.totals.employeeCount} employee(s) — Net TZS ${Math.round(params.totals.totalNetPay).toLocaleString()}. Awaiting approval.`,
    actionPath: "/payroll",
    actorId: params.processedBy,
    actorName: params.processedByName,
  });
  return run;
}

export async function transitionPayrollRun(params: {
  companyId: string;
  run: PayrollRunRecord;
  nextStatus: "Approved" | "Paid" | "Voided";
  reviewerName?: string;
  advances?: AdvanceRecord[];
  loans?: LoanRecord[];
  onPaidAdvanceRepaymentRecorded?: () => Promise<void>;
  onPaidLoanRepaymentRecorded?: () => Promise<void>;
}): Promise<PayrollRunRecord> {
  const { data, error } = await supabase.rpc("transition_payroll_run_status", {
    p_run_id:        params.run.id,
    p_status:        params.nextStatus,
    p_reviewer_name: (params.reviewerName ?? "").trim() || null,
  });

  if (error) throw new Error(error.message);

  // Record scheduled advance ledger repayments once when payroll run is marked Paid
  if (params.nextStatus === "Paid" && params.advances?.length) {
    const advMap = new Map(params.advances.map((a) => [a.id, a]));
    const today = new Date().toISOString().slice(0, 10);
    let recordedAny = false;

    for (const item of params.run.items) {
      for (const line of item.breakdown.advanceLedgerItems) {
        const adv = advMap.get(line.id);
        if (!adv) continue;
        if (
          adv.repayments.some(
            (r) => r.payrollPeriodId === params.run.payrollPeriodId,
          )
        ) {
          continue;
        }
        const remaining = Math.max(adv.amount - adv.recovered, 0);
        const amount = Math.min(line.amount, remaining);
        if (amount <= 0) continue;

        await recordAdvanceRepaymentRow(params.companyId, adv, {
          payrollPeriodId: params.run.payrollPeriodId,
          date:            today,
          amount,
          method:          "Payroll Deduction",
          reference:       `RUN-${params.run.runNumber}`,
          notes:           `Auto-recovered in ${params.run.payrollPeriodName}`,
        });
        recordedAny = true;
      }
    }

    if (recordedAny && params.onPaidAdvanceRepaymentRecorded) {
      await params.onPaidAdvanceRepaymentRecorded();
    }
  }

  // Record scheduled loan repayments once when payroll run is marked Paid
  if (params.nextStatus === "Paid") {
    const hasLoanLines = params.run.items.some(
      (i) => (i.breakdown.loanLedgerItems ?? []).length > 0,
    );
    if (hasLoanLines) {
      const loanList =
        params.loans ?? (await fetchLoans(params.companyId).catch(() => []));
      const loanMap = new Map(loanList.map((l) => [l.id, l]));
      const today = new Date().toISOString().slice(0, 10);
      let recordedLoanAny = false;

      for (const item of params.run.items) {
        for (const line of item.breakdown.loanLedgerItems ?? []) {
          const loan = loanMap.get(line.id);
          if (!loan) continue;
          if (
            loan.repayments.some(
              (r) => r.payrollPeriodId === params.run.payrollPeriodId,
            )
          ) {
            continue;
          }
          const remaining = Math.max(loan.totalRepayable - loan.recoveredAmount, 0);
          const amount = Math.min(line.amount, remaining);
          if (amount <= 0) continue;

          await recordLoanRepaymentRow(params.companyId, loan, {
            payrollPeriodId: params.run.payrollPeriodId,
            date: today,
            amount,
            method: "Payroll Deduction",
            reference: `RUN-${params.run.runNumber}`,
            notes: `Auto-recovered in ${params.run.payrollPeriodName}`,
          });
          recordedLoanAny = true;
        }
      }

      if (recordedLoanAny && params.onPaidLoanRepaymentRecorded) {
        await params.onPaidLoanRepaymentRecorded();
      }
    }
  }

  // Refresh reversed advance, loan & GL ledgers in UI if run was Voided
  if (params.nextStatus === "Voided") {
    if (params.run.journalPosted) {
      emitGlAccountsUpdated();
    }
    if (params.run.status === "Paid") {
      if (params.onPaidAdvanceRepaymentRecorded) {
        await params.onPaidAdvanceRepaymentRecorded();
      }
      if (params.onPaidLoanRepaymentRecorded) {
        await params.onPaidLoanRepaymentRecorded();
      }
    }
  }

  const updated = mapRunRow(data as unknown as PayrollRunRow, params.run.items);
  void logSystemNotification({
    companyId: params.companyId,
    category: "payroll",
    severity:
      params.nextStatus === "Paid" || params.nextStatus === "Approved"
        ? "success"
        : "warning",
    title: `Payroll Run #${params.run.runNumber} ${params.nextStatus}`,
    message: `${params.run.payrollPeriodName} status changed to ${params.nextStatus} (${params.run.totals.employeeCount} staff).`,
    actionPath: "/payroll",
    actorName: params.reviewerName,
  });
  return updated;
}
