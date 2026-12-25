import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  Check,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  FileText,
  History,
  ListChecks,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { useAccountAllocations } from "../../hooks/useAccountAllocation";
import { useAdvances } from "../../hooks/useAdvances";
import { useAuth } from "../../hooks/useAuth";
import { useCompany } from "../../hooks/useCompany";
import { useCompanyBankAccounts } from "../../hooks/useCompanyBankAccount";
import { useCostCenters } from "../../hooks/useCostCenters";
import { useEmployees } from "../../hooks/useEmployees";
import { useGLAccounts } from "../../hooks/useGLAccounts";
import { usePaymentMethods } from "../../hooks/usePaymentMethod";
import { usePaymentVaribles } from "../../hooks/usePaymentVariables";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import { usePayrollVariableSets } from "../../hooks/usePayrollVariableSets";
import { useTimeSettings } from "../../hooks/useTimeSettings";
import { buildPayrollAccountingSnapshot } from "../../lib/glJournalBuilder";
import { calculatePeriodPayroll, formatMoney } from "../../lib/payrollCalculator";
import { canApproveTask, hasModuleAccess, isSystemAdmin } from "../../lib/permissions";
import { postPayrollRunToGL } from "../../services/glJournal";
import { fetchAdvances } from "../../services/advances";
import { fetchIncomeTaxBands, resolveTaxBandsForPeriod } from "../../services/incomeTax";
import { fetchSalaryIncrementBatches } from "../../services/increments";
import { fetchLeaveWorkspaceData } from "../../services/leave";
import { fetchLoans } from "../../services/loans";
import { fetchPayslipBroadcasts } from "../../services/payslipBroadcast";
import { fetchPayrollInputsSnapshot } from "../../services/payrollInput";
import { fetchPayrollRegistrations } from "../../services/payrollRegistrations";
import {
  fetchCompanyStatutorySettings,
  fetchPayrollRuns,
  saveProcessedPayrollRun,
  transitionPayrollRun,
  upsertCompanyStatutorySettings,
} from "../../services/payrollRuns";
import { fetchPensionReceipts } from "../../services/pensionReceipts";
import type { AdvanceRecord } from "../../types/advance";
import type { SalaryIncrementBatch } from "../../types/increment";
import type { CalendarDay } from "../../types/leave";
import type { LoanRecord } from "../../types/loan";
import {
  DEFAULT_STATUTORY_SETTINGS,
  type CalculatedPayrollEmployee,
  type CompanyStatutorySettings,
  type PayrollRunRecord,
  type PayrollRunStatus,
} from "../../types/payrollCalculation";
import type {
  EmployeePayrollProfile,
  EmployeePeriodPayrollInput,
} from "../../types/payrollInput";
import type { PayrollRegistrationRecord } from "../../types/payrollRegistration";
import type { BroadcastRecord } from "../../types/payslipBroadcast";
import type { PensionReceipt } from "../../types/pension";
import type { IncomeTaxBandRecord } from "../../types/taxBand";
import { PayrollBreakdownModal } from "./PayrollBreakdownModal";
import { StatutorySettingsModal } from "./StatutorySettingsModal";

export type PayrollWorkspaceTab =
  | "register"
  | "payslips"
  | "accounting"
  | "history";

interface PayrollPageProps {
  initialTab?: PayrollWorkspaceTab;
}

function escapeCsv(value: string | number): string {
  const s = String(value ?? "");
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function PayrollPage({ initialTab = "register" }: PayrollPageProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const companyId = user?.companyId ?? "";
  const canManagePayroll =
    isSystemAdmin(user) || hasModuleAccess(user, "payroll", 3);
  const canApprovePayroll = canApproveTask(user, "payroll");
  const canPostGL =
    isSystemAdmin(user) ||
    user?.role === "accountant" ||
    canApprovePayroll;

  const { company } = useCompany();
  const { employees } = useEmployees();
  const { periods, activePeriod } = usePayrollPeriod();
  const { settings: timeSettings } = useTimeSettings();
  const { paymentVariables } = usePaymentVaribles();
  const { variablesOf } = usePayrollVariableSets();
  const { paymentMethods } = usePaymentMethods();
  const { accounts: bankAccounts } = useCompanyBankAccounts();
  const { advances: contextAdvances } = useAdvances();
  const { costCenters } = useCostCenters();
  const { accounts: glAccounts } = useGLAccounts();
  const { allocations } = useAccountAllocations();

  const [selectedPeriodId, setSelectedPeriodId] = useState<string | null>(null);
  const effectivePeriodId =
    selectedPeriodId ?? activePeriod?.id ?? periods[0]?.id ?? null;
  const effectivePeriod = useMemo(
    () => periods.find((p) => p.id === effectivePeriodId) ?? null,
    [periods, effectivePeriodId],
  );

  const [workspace, setWorkspace] = useState<PayrollWorkspaceTab>(initialTab);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");

  // Loaded Supabase datasets
  const [registrations, setRegistrations] = useState<
    PayrollRegistrationRecord[]
  >([]);
  const [profiles, setProfiles] = useState<EmployeePayrollProfile[]>([]);
  const [periodInputs, setPeriodInputs] = useState<
    EmployeePeriodPayrollInput[]
  >([]);
  const [fallbackInputs, setFallbackInputs] = useState<
    EmployeePeriodPayrollInput[]
  >([]);
  const [taxBands, setTaxBands] = useState<IncomeTaxBandRecord[]>([]);
  const [statutory, setStatutory] = useState<CompanyStatutorySettings>(
    DEFAULT_STATUTORY_SETTINGS,
  );
  const [leaveCalendar, setLeaveCalendar] = useState<
    Record<string, CalendarDay[]>
  >({});
  const [incrementBatches, setIncrementBatches] = useState<
    SalaryIncrementBatch[]
  >([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>([]);
  const [pensionReceipts, setPensionReceipts] = useState<PensionReceipt[]>([]);
  const [runs, setRuns] = useState<PayrollRunRecord[]>([]);
  const [freshAdvances, setFreshAdvances] = useState<AdvanceRecord[] | null>(
    null,
  );
  const [loans, setLoans] = useState<LoanRecord[]>([]);

  const [loadedKey, setLoadedKey] = useState<string>("");
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const snapshotKey =
    companyId && effectivePeriodId
      ? `${companyId}:${effectivePeriodId}:${refreshTick}`
      : "";
  const loading = Boolean(snapshotKey) && loadedKey !== snapshotKey;

  // Modals
  const [showStatutoryModal, setShowStatutoryModal] = useState(false);
  const [showProcessConfirm, setShowProcessConfirm] = useState(false);
  const [processingRun, setProcessingRun] = useState(false);
  const [busyRunId, setBusyRunId] = useState<string | null>(null);
  const [inspectTarget, setInspectTarget] = useState<{
    item: CalculatedPayrollEmployee;
    mode: "breakdown" | "payslip";
  } | null>(null);

  useEffect(() => {
    if (!companyId || !effectivePeriodId) return;
    let cancelled = false;
    const currentKey = `${companyId}:${effectivePeriodId}:${refreshTick}`;

    async function load() {
      try {
        const [
          regRows,
          periodSnap,
          fallbackSnap,
          bandRows,
          statSettings,
          leaveData,
          incBatches,
          broadcastRows,
          receiptRows,
          runRows,
          loanRows,
        ] = await Promise.all([
          fetchPayrollRegistrations(companyId, effectivePeriodId!),
          fetchPayrollInputsSnapshot(companyId, effectivePeriodId!),
          fetchPayrollInputsSnapshot(companyId, null),
          fetchIncomeTaxBands(companyId),
          fetchCompanyStatutorySettings(companyId),
          fetchLeaveWorkspaceData(companyId),
          fetchSalaryIncrementBatches(companyId),
          fetchPayslipBroadcasts(companyId),
          fetchPensionReceipts(companyId),
          fetchPayrollRuns(companyId),
          fetchLoans(companyId).catch(() => []),
        ]);

        if (!cancelled) {
          setRegistrations(regRows);
          setProfiles(periodSnap.profiles);
          setPeriodInputs(periodSnap.periodInputs);
          setFallbackInputs(fallbackSnap.periodInputs);
          setTaxBands(bandRows);
          setStatutory(statSettings);
          setLeaveCalendar(leaveData.calendar);
          setIncrementBatches(incBatches);
          setBroadcasts(broadcastRows);
          setPensionReceipts(receiptRows);
          setRuns(runRows);
          setLoans(loanRows);
          setLoadError("");
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to load payroll calculation data.",
          );
        }
      } finally {
        if (!cancelled) setLoadedKey(currentKey);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId, effectivePeriodId, refreshTick]);

  const deductionVariables = useMemo(
    () => [
      ...variablesOf("deduction"),
      ...variablesOf("bill"),
      ...variablesOf("advance"),
    ],
    [variablesOf],
  );

  const resolvedTax = useMemo(
    () => resolveTaxBandsForPeriod(taxBands, effectivePeriodId),
    [taxBands, effectivePeriodId],
  );

  const advances = freshAdvances ?? contextAdvances;

  const calculated = useMemo(() => {
    if (!effectivePeriod) {
      return calculatePeriodPayroll({
        period: {
          id: "",
          companyId: "",
          periodCode: "",
          name: "Not set",
          frequency: "Monthly",
          startDate: new Date().toISOString().slice(0, 10),
          endDate: new Date().toISOString().slice(0, 10),
          paymentDate: "",
          inputCutoffDate: "",
          status: "Open",
          notes: "",
          createdAt: "",
          updatedAt: "",
        },
        registrations: [],
        employees: [],
        profiles: [],
        periodInputs: [],
        fallbackInputs: [],
        paymentVariables: [],
        deductionVariables: [],
        taxBands: resolvedTax.bands,
        taxSource: resolvedTax.source,
        timeSettings,
        leaveCalendar: {},
        statutory,
        advances: [],
        incrementBatches: [],
        paymentMethods: [],
        bankAccounts: [],
      });
    }

    return calculatePeriodPayroll({
      period: effectivePeriod,
      registrations,
      employees,
      profiles,
      periodInputs,
      fallbackInputs,
      paymentVariables,
      deductionVariables,
      taxBands: resolvedTax.bands,
      taxSource: resolvedTax.source,
      timeSettings,
      leaveCalendar,
      statutory,
      advances,
      loans,
      incrementBatches,
      paymentMethods,
      bankAccounts,
    });
  }, [
    effectivePeriod,
    registrations,
    employees,
    profiles,
    periodInputs,
    fallbackInputs,
    paymentVariables,
    deductionVariables,
    resolvedTax,
    timeSettings,
    leaveCalendar,
    statutory,
    advances,
    loans,
    incrementBatches,
    paymentMethods,
    bankAccounts,
  ]);

  const periodBroadcast = useMemo(
    () =>
      broadcasts.find(
        (b) =>
          b.payrollPeriodId === effectivePeriodId ||
          b.payrollPeriod === effectivePeriod?.name,
      ) ?? null,
    [broadcasts, effectivePeriodId, effectivePeriod],
  );

  const periodPensionReceipt = useMemo(
    () =>
      pensionReceipts.find((r) => r.payrollPeriodId === effectivePeriodId) ??
      null,
    [pensionReceipts, effectivePeriodId],
  );

  const periodRuns = useMemo(
    () => runs.filter((r) => r.payrollPeriodId === effectivePeriodId),
    [runs, effectivePeriodId],
  );

  const latestActiveRunForPeriod = useMemo(
    () => periodRuns.find((r) => r.status !== "Voided") ?? null,
    [periodRuns],
  );

  const departments = useMemo(
    () => [
      "All",
      ...Array.from(
        new Set(calculated.items.map((i) => i.department).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b)),
    ],
    [calculated.items],
  );

  const filterList = useCallback(
    (list: CalculatedPayrollEmployee[]) => {
      const q = search.trim().toLowerCase();
      return list.filter((item) => {
        if (departmentFilter !== "All" && item.department !== departmentFilter) {
          return false;
        }
        if (!q) return true;
        return (
          item.employeeName.toLowerCase().includes(q) ||
          item.employeeNumber.toLowerCase().includes(q) ||
          item.department.toLowerCase().includes(q) ||
          item.jobTitle.toLowerCase().includes(q)
        );
      });
    },
    [search, departmentFilter],
  );

  const filteredRegisterItems = useMemo(
    () => filterList(calculated.items),
    [filterList, calculated.items],
  );

  const payslipItems = useMemo(
    () =>
      latestActiveRunForPeriod
        ? latestActiveRunForPeriod.items
        : calculated.items,
    [latestActiveRunForPeriod, calculated.items],
  );

  const filteredPayslipItems = useMemo(
    () => filterList(payslipItems),
    [filterList, payslipItems],
  );

  const accountingSnapshot = useMemo(
    () =>
      buildPayrollAccountingSnapshot({
        items: payslipItems,
        employees,
        costCenters,
        glAccounts,
        allocations,
        periodName: effectivePeriod?.name,
      }),
    [payslipItems, employees, costCenters, glAccounts, allocations, effectivePeriod?.name],
  );

  const [postingGlRunId, setPostingGlRunId] = useState<string | null>(null);

  const handlePostRunToGl = async (run: PayrollRunRecord) => {
    if (!companyId || postingGlRunId || !canPostGL) return;
    const runAccounting = buildPayrollAccountingSnapshot({
      items: run.items,
      employees,
      costCenters,
      glAccounts,
      allocations,
      periodName: run.payrollPeriodName,
    });
    if (runAccounting.journalLines.length === 0) {
      setActionError(
        "No balanced GL journal lines could be built. Configure Cost Centers, GL Accounts, and Account Allocations first.",
      );
      return;
    }

    setPostingGlRunId(run.id);
    setActionError("");
    setActionNotice("");
    try {
      const { journalPostedAt } = await postPayrollRunToGL({
        companyId,
        runId: run.id,
        periodName: run.payrollPeriodName,
        runNumber: run.runNumber,
        entries: runAccounting.journalLines,
        actorId: user?.id,
        actorName: user?.name,
      });
      setRuns((curr) =>
        curr.map((r) =>
          r.id === run.id
            ? { ...r, journalPosted: true, journalPostedAt }
            : r,
        ),
      );
      setActionNotice(
        `Posted GL Journal Voucher for ${run.payrollPeriodName} Run #${run.runNumber}. GL Account balances updated.`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to post journal to GL.",
      );
    } finally {
      setPostingGlRunId(null);
    }
  };

  const handleExportJournalCsv = () => {
    if (accountingSnapshot.journalLines.length === 0) return;
    const headers = [
      "Period",
      "Cost Center Code",
      "Cost Center Name",
      "Allocation Code",
      "Category",
      "Entry Side",
      "GL Account Number",
      "GL Account Description",
      "Debit",
      "Credit",
      "Narration",
    ];
    const rows = accountingSnapshot.journalLines.map((line) => [
      effectivePeriod?.name ?? "",
      line.costCenterCode,
      line.costCenterName,
      line.allocationCode,
      line.allocationType,
      line.entrySide.toUpperCase(),
      line.accountNumber,
      line.accountDescription,
      line.entrySide === "debit" ? line.amount.toFixed(2) : "0.00",
      line.entrySide === "credit" ? line.amount.toFixed(2) : "0.00",
      line.narration,
    ]);
    const csv = [
      headers.map(escapeCsv).join(","),
      ...rows.map((r) => r.map(escapeCsv).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gl-journal-${(effectivePeriod?.periodCode || "payroll").toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveStatutory = async (next: CompanyStatutorySettings) => {
    if (!companyId) throw new Error("No active company selected.");
    const saved = await upsertCompanyStatutorySettings(companyId, next, user?.id);
    setStatutory(saved);
    setActionNotice("Statutory & calculation parameters updated.");
  };

  const handleProcessPayroll = async () => {
    if (!canManagePayroll || !effectivePeriod || !companyId || processingRun) {
      return;
    }
    setProcessingRun(true);
    setActionError("");
    setActionNotice("");

    try {
      const savedRun = await saveProcessedPayrollRun({
        companyId,
        payrollPeriodId: effectivePeriod.id,
        payrollPeriodName: effectivePeriod.name,
        taxSource: resolvedTax.source,
        totals: calculated.totals,
        items: calculated.items,
        broadcastMessage: periodBroadcast?.message ?? "",
        processedBy: user?.id,
        processedByName: user?.name,
        previousRunsCountForPeriod: periodRuns.length,
      });

      setRuns((curr) => [savedRun, ...curr]);
      setShowProcessConfirm(false);
      setActionNotice(
        `Processed Payroll Run #${savedRun.runNumber} for ${effectivePeriod.name} (${savedRun.totals.employeeCount} employees).`,
      );
      setWorkspace("history");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to process payroll run.",
      );
    } finally {
      setProcessingRun(false);
    }
  };

  const handleTransitionRun = async (
    run: PayrollRunRecord,
    nextStatus: "Approved" | "Paid" | "Voided",
  ) => {
    if (!companyId || busyRunId) return;
    setBusyRunId(run.id);
    setActionError("");
    setActionNotice("");

    try {
      const updated = await transitionPayrollRun({
        companyId,
        run,
        nextStatus,
        reviewerName: user?.name,
        advances,
        loans,
        onPaidAdvanceRepaymentRecorded: async () => {
          const latestAdv = await fetchAdvances(companyId);
          setFreshAdvances(latestAdv);
        },
        onPaidLoanRepaymentRecorded: async () => {
          const latestLoans = await fetchLoans(companyId);
          setLoans(latestLoans);
        },
      });

      setRuns((curr) => curr.map((r) => (r.id === updated.id ? updated : r)));
      setActionNotice(
        `Payroll Run #${updated.runNumber} (${updated.payrollPeriodName}) marked ${updated.status}.`,
      );
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Failed to update payroll run status.",
      );
    } finally {
      setBusyRunId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Employee Number",
      "Employee Name",
      "Department",
      "Payment Status",
      "Basic Salary",
      "Permanent Allowances",
      "Temporary Payments",
      "Other Temp (Taxable/No Pension)",
      "Other Temp (Pension/Non-Taxable)",
      "Other Temp (Exempt)",
      "Overtime",
      "Gross Pay",
      "Taxable Gross",
      "Pensionable Pay",
      "Chargeable Income",
      "PAYE",
      "Pension Scheme",
      "Pension (Emp)",
      "Provident Fund (Emp)",
      "Union Dues",
      "Deductions Input",
      "Bills Input",
      "Advances Input",
      "Advance Ledger Recovery",
      "Total Deductions",
      "Net Pay",
      "Pension (Er)",
      "PF (Er)",
      "WCF (Er)",
      "SDL (Er)",
      "Total Employer Cost",
    ];

    const rows = filteredRegisterItems.map((i) =>
      [
        i.employeeNumber,
        i.employeeName,
        i.department,
        i.paymentStatus,
        i.basicSalary,
        i.permanentTotal,
        i.temporaryTotal,
        i.otherTaxableNoPension,
        i.otherPensionNonTaxable,
        i.otherNonTaxableNoPension,
        i.overtimeAmount,
        i.grossPay,
        i.taxableGross,
        i.pensionablePay,
        i.chargeableIncome,
        i.paye,
        i.pensionScheme,
        i.pensionEmployee,
        i.pfEmployee,
        i.tradeUnionDues,
        i.deductionsInput,
        i.billsInput,
        i.advancesInput,
        i.advanceLedger,
        i.totalDeductions,
        i.netPay,
        i.pensionEmployer,
        i.pfEmployer,
        i.wcfEmployer,
        i.sdlEmployer,
        i.totalEmployerCost,
      ]
        .map(escapeCsv)
        .join(","),
    );

    const csv = [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `payroll-register-${effectivePeriod?.periodCode ?? "period"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const isPeriodLocked = effectivePeriod?.status === "Locked";
  const { totals } = calculated;

  return (
    <div className="space-y-6 pb-12">
      {/* HEADER */}
      <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-[var(--color-brand)]">
            <span className="h-px w-5 bg-[var(--color-brand)]" />
            Payroll Calculation &amp; Register
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text)]">
            Payroll Workspace
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5">
            <Clock3 size={14} className="text-[var(--color-brand)]" />
            <select
              value={effectivePeriodId ?? ""}
              onChange={(e) => setSelectedPeriodId(e.target.value)}
              className="bg-transparent text-xs font-semibold text-[var(--color-text)] outline-none"
            >
              {periods.length === 0 ? (
                <option value="">No periods configured</option>
              ) : (
                periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.status})
                  </option>
                ))
              )}
            </select>
          </div>

          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            onClick={() => setRefreshTick((t) => t + 1)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            Recalculate
          </Button>

          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            onClick={() => setShowStatutoryModal(true)}
          >
            <SlidersHorizontal size={14} />
            Statutory Rates
          </Button>

          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            onClick={() => navigate("/payroll/registration")}
          >
            <UserCheck size={14} />
            Registration
          </Button>
        </div>
      </div>

      {/* CURRENT PERIOD BANNER */}
      <Card className="overflow-hidden">
        <div className="relative p-6">
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
                  Selected Period
                </span>
                <span className="rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
                  Tax Schedule:{" "}
                  {resolvedTax.source === "period"
                    ? "Period-Specific"
                    : resolvedTax.source === "general"
                      ? "General (All Periods)"
                      : "Default PAYE Bands"}
                </span>
                {latestActiveRunForPeriod && (
                  <RunStatusBadge status={latestActiveRunForPeriod.status} />
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="text-xl font-semibold text-[var(--color-text)]">
                  {effectivePeriod?.name ?? "No payroll period selected"}
                </h2>
                {effectivePeriod && (
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {effectivePeriod.startDate} → {effectivePeriod.endDate}   ·   Pay
                    Date {effectivePeriod.paymentDate}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[var(--color-text-secondary)]">
                <span>{registrations.length} registered employees</span>
                <span>
                  Pension Receipts:{" "}
                  {periodPensionReceipt
                    ? [
                        periodPensionReceipt.nssfReceiptNumber && "NSSF",
                        periodPensionReceipt.psssfReceiptNumber && "PSSSF",
                        periodPensionReceipt.companyPFReceiptNumber &&
                          "Company PF",
                      ]
                        .filter(Boolean)
                        .join(", ") || "Draft saved"
                    : "Not recorded"}
                </span>
                {periodBroadcast && (
                  <span className="text-[var(--color-brand)]">
                    Broadcast message attached to payslips
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="secondary"
                onClick={handleExportCsv}
                disabled={filteredRegisterItems.length === 0}
              >
                <Download size={15} />
                Export CSV
              </Button>

              <Button
                onClick={() => setShowProcessConfirm(true)}
                disabled={
                  !canManagePayroll ||
                  isPeriodLocked ||
                  !effectivePeriod ||
                  calculated.items.length === 0 ||
                  loading
                }
              >
                <Play size={15} />
                Process Payroll
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* ALERTS & WARNINGS */}
      {loadError && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
          <AlertCircle size={15} className="shrink-0" />
          {loadError}
        </div>
      )}

      {actionError && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
          <AlertCircle size={15} className="shrink-0" />
          {actionError}
        </div>
      )}

      {actionNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-4 py-3 text-xs text-[var(--color-success)]">
          <CheckCircle2 size={15} className="shrink-0" />
          {actionNotice}
        </div>
      )}

      {(totals.pendingIncrementCount > 0 ||
        totals.onHoldCount > 0 ||
        totals.negativeNetCount > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--color-warning)]/35 bg-[var(--color-warning)]/10 px-4 py-3 text-xs text-[var(--color-warning)]">
          <AlertTriangle size={15} className="shrink-0" />
          {totals.pendingIncrementCount > 0 && (
            <span>
              {totals.pendingIncrementCount} registered employee(s) have a Pending increment awaiting approval.
            </span>
          )}
          {totals.onHoldCount > 0 && (
            <span>
              {totals.onHoldCount} employee(s) currently have Payment Status On Hold/Suspended.
            </span>
          )}
          {totals.negativeNetCount > 0 && (
            <span>
              {totals.negativeNetCount} employee(s) have negative Net Pay due to deductions exceeding earnings.
            </span>
          )}
        </div>
      )}

      {/* KPI SUMMARY */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          label="Registered Employees"
          value={String(totals.employeeCount)}
          icon={<Users size={17} />}
        />
        <SummaryCard
          label="Gross Payroll"
          value={formatMoney(totals.totalGrossPay)}
          icon={<ArrowUpRight size={17} />}
          iconClass="text-[var(--color-success)] bg-[var(--color-success)]/10"
        />
        <SummaryCard
          label="Employee Deductions"
          value={formatMoney(totals.totalDeductions)}
          icon={<ArrowDownRight size={17} />}
          iconClass="text-[var(--color-danger)] bg-[var(--color-danger)]/10"
        />
        <SummaryCard
          label="Net Payable"
          value={formatMoney(totals.totalNetPay)}
          icon={<Check size={17} />}
          iconClass="text-[var(--color-brand)] bg-[var(--color-brand-soft)]"
        />
        <SummaryCard
          label="Employer Cost (CTC)"
          value={formatMoney(totals.totalEmployerCost)}
          icon={<Settings2 size={17} />}
        />
      </div>

      {/* WORKSPACE TABS */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap border-b border-[var(--color-border)]">
          <WorkspaceTab
            active={workspace === "register"}
            icon={<ListChecks size={15} />}
            label="Payroll Register"
            onClick={() => setWorkspace("register")}
          />
          <WorkspaceTab
            active={workspace === "payslips"}
            icon={<FileText size={15} />}
            label={`Payslips (${payslipItems.length})`}
            onClick={() => setWorkspace("payslips")}
          />
          <WorkspaceTab
            active={workspace === "accounting"}
            icon={<Settings2 size={15} />}
            label={`Cost Centers & GL (${accountingSnapshot.costCenterBreakdown.length})`}
            onClick={() => setWorkspace("accounting")}
          />
          <WorkspaceTab
            active={workspace === "history"}
            icon={<History size={15} />}
            label={`Processed Runs (${runs.length})`}
            onClick={() => setWorkspace("history")}
          />
        </div>

        <div className="p-6">
          {(workspace === "register" || workspace === "payslips") && (
            <div className="mb-5 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search registered employee, number, department, or role..."
                  className="form-input pl-9"
                />
              </div>

              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="form-input sm:w-52"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d === "All" ? "All departments" : d}
                  </option>
                ))}
              </select>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2
                size={22}
                className="animate-spin text-[var(--color-text-muted)]"
              />
            </div>
          ) : workspace === "register" ? (
            filteredRegisterItems.length === 0 ? (
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-10 text-center">
                <Calculator
                  size={28}
                  className="mx-auto mb-3 text-[var(--color-text-muted)]"
                />
                <p className="text-sm font-medium text-[var(--color-text)]">
                  {calculated.items.length === 0
                    ? "No registered employees for this payroll period"
                    : "No registered employees match your filters"}
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                  {calculated.items.length === 0
                    ? "Configure employee Payroll Input and register them in Payroll Registration first."
                    : "Try adjusting your search query or department filter."}
                </p>
                {calculated.items.length === 0 && (
                  <div className="mt-4 flex justify-center gap-2">
                    <Button
                      variant="secondary"
                      className="h-8 px-3 text-xs"
                      onClick={() => navigate("/payroll/input")}
                    >
                      Go to Payroll Input
                    </Button>
                    <Button
                      className="h-8 px-3 text-xs"
                      onClick={() => navigate("/payroll/registration")}
                    >
                      Register Employees
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)]">
                      <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Employee
                      </th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Basic
                      </th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Allow + OT
                      </th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Gross Pay
                      </th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        PAYE
                      </th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Pension / PF
                      </th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Other Ded.
                      </th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Net Pay
                      </th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Er Cost
                      </th>
                      <th className="px-4 py-3 text-right text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[var(--color-border)]">
                    {filteredRegisterItems.map((item) => {
                      const otherDed =
                        item.tradeUnionDues +
                        item.deductionsInput +
                        item.billsInput +
                        item.advancesInput +
                        item.advanceLedger +
                        (item.loanLedger ?? 0);

                      return (
                        <tr
                          key={item.employeeId}
                          className="hover:bg-[var(--color-surface-hover)]/60"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-[var(--color-text)]">
                                {item.employeeName}
                              </span>
                              {item.paymentStatus !== "Active" && (
                                <span className="rounded-full bg-[var(--color-warning)]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--color-warning)]">
                                  {item.paymentStatus}
                                </span>
                              )}
                              {item.breakdown.increment.hasPendingIncrement && (
                                <span className="rounded-full bg-[var(--color-info)]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[var(--color-info)]">
                                  Pending Inc.
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                              {item.employeeNumber} · {item.department}
                            </p>
                          </td>

                          <td className="px-4 py-3.5 text-right text-xs tabular-nums text-[var(--color-text-secondary)]">
                            {formatMoney(item.basicSalary, item.currency)}
                          </td>

                          <td className="px-4 py-3.5 text-right text-xs tabular-nums text-[var(--color-text-secondary)]">
                            {formatMoney(
                              item.allowancesTotal + item.overtimeAmount,
                              item.currency,
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-right text-xs font-medium tabular-nums text-[var(--color-text)]">
                            {formatMoney(item.grossPay, item.currency)}
                          </td>

                          <td className="px-4 py-3.5 text-right text-xs tabular-nums text-[var(--color-danger)]">
                            {formatMoney(item.paye, item.currency)}
                          </td>

                          <td className="px-4 py-3.5 text-right text-xs tabular-nums text-[var(--color-text-secondary)]">
                            {formatMoney(
                              item.pensionEmployee + item.pfEmployee,
                              item.currency,
                            )}
                          </td>

                          <td className="px-4 py-3.5 text-right text-xs tabular-nums text-[var(--color-text-secondary)]">
                            {formatMoney(otherDed, item.currency)}
                          </td>

                          <td
                            className={`px-4 py-3.5 text-right text-xs font-semibold tabular-nums ${
                              item.hasNegativeNet
                                ? "text-[var(--color-danger)]"
                                : "text-[var(--color-success)]"
                            }`}
                          >
                            {formatMoney(item.netPay, item.currency)}
                          </td>

                          <td className="px-4 py-3.5 text-right text-xs tabular-nums text-[var(--color-text-muted)]">
                            {formatMoney(item.totalEmployerCost, item.currency)}
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <Button
                              variant="secondary"
                              className="h-8 px-3 text-xs"
                              onClick={() =>
                                setInspectTarget({ item, mode: "breakdown" })
                              }
                            >
                              <Eye size={13} />
                              Inspect
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>

                  <tfoot>
                    <tr className="border-t-2 border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] font-semibold">
                      <td className="px-4 py-3 text-xs text-[var(--color-text)]">
                        Totals ({filteredRegisterItems.length})
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-[var(--color-text)]">
                        {formatMoney(totals.totalBasicSalary)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-[var(--color-text)]">
                        {formatMoney(
                          totals.totalAllowances + totals.totalOvertime,
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-[var(--color-text)]">
                        {formatMoney(totals.totalGrossPay)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-[var(--color-danger)]">
                        {formatMoney(totals.totalPaye)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-[var(--color-text)]">
                        {formatMoney(
                          totals.totalPensionEmployee + totals.totalPfEmployee,
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-[var(--color-text)]">
                        {formatMoney(totals.totalOtherDeductions)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-[var(--color-brand)]">
                        {formatMoney(totals.totalNetPay)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs tabular-nums text-[var(--color-text)]">
                        {formatMoney(totals.totalEmployerCost)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )
          ) : workspace === "payslips" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-4 py-2.5 text-xs text-[var(--color-text-secondary)]">
                <span>
                  {latestActiveRunForPeriod
                    ? `Showing Run #${latestActiveRunForPeriod.runNumber} (${latestActiveRunForPeriod.status}) snapshot for ${effectivePeriod?.name ?? "period"}.`
                    : "Showing live calculated payslip previews (process payroll to lock snapshot)."}
                </span>
                {periodBroadcast && (
                  <span className="font-medium text-[var(--color-brand)]">
                    Includes Payslip Broadcast Message
                  </span>
                )}
              </div>

              {filteredPayslipItems.length === 0 ? (
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-4 py-12 text-center text-xs text-[var(--color-text-muted)]">
                  No payslips available for this period.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredPayslipItems.map((item) => (
                    <div
                      key={item.employeeId}
                      className="flex flex-col justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[var(--color-text)]">
                              {item.employeeName}
                            </p>
                            <p className="text-[11px] text-[var(--color-text-muted)]">
                              {item.employeeNumber} · {item.department}
                            </p>
                          </div>
                          <span className="rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
                            {item.registrationStatus}
                          </span>
                        </div>

                        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--color-border)] pt-3 text-xs">
                          <div>
                            <p className="text-[10px] text-[var(--color-text-muted)]">
                              Gross
                            </p>
                            <p className="font-medium tabular-nums text-[var(--color-text)]">
                              {formatMoney(item.grossPay, item.currency)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-[var(--color-text-muted)]">
                              Deductions
                            </p>
                            <p className="font-medium tabular-nums text-[var(--color-danger)]">
                              -{formatMoney(item.totalDeductions, item.currency)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-[var(--color-text-muted)]">
                              Net Pay
                            </p>
                            <p className="font-semibold tabular-nums text-[var(--color-success)]">
                              {formatMoney(item.netPay, item.currency)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex justify-end border-t border-[var(--color-border)] pt-3">
                        <Button
                          variant="secondary"
                          className="h-8 px-3 text-xs"
                          onClick={() =>
                            setInspectTarget({ item, mode: "payslip" })
                          }
                        >
                          <FileText size={13} />
                          Open &amp; Print Payslip
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : workspace === "accounting" ? (
            <div className="space-y-6">
              {/* Accounting Status Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-4 py-3 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-[var(--color-text)]">
                    Cost Center Distribution &amp; Double-Entry GL Journal Voucher
                  </p>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {latestActiveRunForPeriod
                      ? `Derived from ${latestActiveRunForPeriod.payrollPeriodName} Run #${latestActiveRunForPeriod.runNumber} (${latestActiveRunForPeriod.status})${
                          latestActiveRunForPeriod.journalPosted
                            ? " · Posted to GL Accounts"
                            : " · Not yet posted to GL"
                        }`
                      : "Live preview from current payroll calculation (Process & Approve run to lock and post to GL)."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-8 px-3 text-xs"
                    disabled={accountingSnapshot.journalLines.length === 0}
                    onClick={handleExportJournalCsv}
                  >
                    <Download size={13} />
                    Export Journal CSV
                  </Button>

                  {canPostGL &&
                    latestActiveRunForPeriod &&
                    (latestActiveRunForPeriod.status === "Approved" ||
                      latestActiveRunForPeriod.status === "Paid") &&
                    !latestActiveRunForPeriod.journalPosted && (
                      <Button
                        type="button"
                        className="h-8 px-3 text-xs"
                        disabled={
                          Boolean(postingGlRunId) ||
                          !accountingSnapshot.isBalanced
                        }
                        onClick={() =>
                          void handlePostRunToGl(latestActiveRunForPeriod)
                        }
                      >
                        {postingGlRunId === latestActiveRunForPeriod.id && (
                          <Loader2 size={13} className="animate-spin" />
                        )}
                        Post Journal to GL
                      </Button>
                    )}

                  {latestActiveRunForPeriod?.journalPosted && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-success)]/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-success)]">
                      <CheckCircle2 size={12} />
                      GL Posted
                    </span>
                  )}
                </div>
              </div>

              {/* Warnings for Missing Mappings */}
              {(accountingSnapshot.unassignedEmployeeCount > 0 ||
                accountingSnapshot.unmappedIssues.length > 0) && (
                <div className="rounded-xl border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 p-4 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[var(--color-warning)]">
                    <AlertTriangle size={15} />
                    Accounting Mapping Notice
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[var(--color-text-secondary)]">
                    {accountingSnapshot.unassignedEmployeeCount > 0 && (
                      <li>
                        {accountingSnapshot.unassignedEmployeeCount} employee(s) do
                        not match a configured active Cost Center code (check
                        Employee Profile → Cost Code).
                      </li>
                    )}
                    {accountingSnapshot.unmappedIssues.slice(0, 6).map((issue, i) => (
                      <li key={i}>
                        <strong>{issue.costCode}</strong> ({issue.allocationType}
                        {" · "}
                        {formatMoney(issue.amount)}): {issue.reason}.
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Cost Center Breakdown Table */}
              <div>
                <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Payroll Cost by Cost Center
                </h3>
                <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        <th className="px-4 py-3">Cost Center</th>
                        <th className="px-4 py-3 text-right">Staff</th>
                        <th className="px-4 py-3 text-right">Gross Pay</th>
                        <th className="px-4 py-3 text-right">PAYE &amp; Stat.</th>
                        <th className="px-4 py-3 text-right">Loans &amp; Adv.</th>
                        <th className="px-4 py-3 text-right">Net Pay</th>
                        <th className="px-4 py-3 text-right">Employer Stat.</th>
                        <th className="px-4 py-3 text-right">Total Cost (CTC)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {accountingSnapshot.costCenterBreakdown.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="px-4 py-8 text-center text-[var(--color-text-muted)]"
                          >
                            No payroll items for cost center breakdown yet.
                          </td>
                        </tr>
                      ) : (
                        accountingSnapshot.costCenterBreakdown.map((row) => (
                          <tr
                            key={`${row.costCode}-${row.costCenterId ?? "none"}`}
                            className="hover:bg-[var(--color-surface-hover)]/50"
                          >
                            <td className="px-4 py-3">
                              <span className="font-mono font-semibold text-[var(--color-brand)]">
                                {row.costCode}
                              </span>
                              <p className="text-[11px] text-[var(--color-text-secondary)]">
                                {row.costCenterName}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {row.employeeCount}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {formatMoney(row.grossPay)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {formatMoney(row.paye + row.pensionAndPfEmp)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {formatMoney(row.loansAndAdvances)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--color-success)]">
                              {formatMoney(row.netPay)}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-[var(--color-text-secondary)]">
                              {formatMoney(row.employerStatutory)}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--color-text)]">
                              {formatMoney(row.totalCostToCompany)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Balanced GL Journal Lines */}
              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    Double-Entry GL Journal Lines
                  </h3>
                  {accountingSnapshot.journalLines.length > 0 && (
                    <span
                      className={`text-xs font-semibold ${
                        accountingSnapshot.isBalanced
                          ? "text-[var(--color-success)]"
                          : "text-[var(--color-danger)]"
                      }`}
                    >
                      Dr {formatMoney(accountingSnapshot.totalDebit)} = Cr{" "}
                      {formatMoney(accountingSnapshot.totalCredit)}
                    </span>
                  )}
                </div>

                <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                        <th className="px-4 py-3">GL Account</th>
                        <th className="px-4 py-3">Cost Center</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Narration</th>
                        <th className="px-4 py-3 text-right">Debit</th>
                        <th className="px-4 py-3 text-right">Credit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {accountingSnapshot.journalLines.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-10 text-center text-[var(--color-text-muted)]"
                          >
                            Configure Cost Centers, GL Accounts, and Account
                            Allocations on the Dashboard to generate balanced
                            General Ledger journal entries automatically.
                          </td>
                        </tr>
                      ) : (
                        accountingSnapshot.journalLines.map((line, idx) => (
                          <tr
                            key={`${line.glAccountId}-${line.costCenterId}-${line.entrySide}-${idx}`}
                            className="hover:bg-[var(--color-surface-hover)]/50"
                          >
                            <td className="px-4 py-2.5">
                              <span className="font-mono font-semibold text-[var(--color-text)]">
                                {line.accountNumber}
                              </span>
                              <p className="text-[11px] text-[var(--color-text-muted)]">
                                {line.accountDescription}
                              </p>
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[var(--color-text-secondary)]">
                              {line.costCenterCode}
                            </td>
                            <td className="px-4 py-2.5 capitalize text-[var(--color-text-secondary)]">
                              {line.allocationType}
                            </td>
                            <td className="px-4 py-2.5 text-[var(--color-text-secondary)]">
                              {line.narration}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--color-text)]">
                              {line.entrySide === "debit"
                                ? formatMoney(line.amount)
                                : "—"}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[var(--color-text)]">
                              {line.entrySide === "credit"
                                ? formatMoney(line.amount)
                                : "—"}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {accountingSnapshot.journalLines.length > 0 && (
                      <tfoot>
                        <tr className="border-t-2 border-[var(--color-border-strong)] bg-[var(--color-surface-raised)] font-semibold">
                          <td colSpan={4} className="px-4 py-3 text-xs">
                            Journal Totals
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--color-text)]">
                            {formatMoney(accountingSnapshot.totalDebit)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[var(--color-text)]">
                            {formatMoney(accountingSnapshot.totalCredit)}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </div>
          ) : runs.length === 0 ? (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-4 py-12 text-center text-xs text-[var(--color-text-muted)]">
              No processed payroll runs saved yet. Process payroll from the Payroll Register tab.
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)]">
              {runs.map((run) => {
                const isBusy = busyRunId === run.id;
                return (
                  <div
                    key={run.id}
                    className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--color-text)]">
                          {run.payrollPeriodName} — Run #{run.runNumber}
                        </span>
                        <RunStatusBadge status={run.status} />
                        <span className="rounded-full bg-[var(--color-surface-raised)] px-2 py-0.5 text-[10px] text-[var(--color-text-muted)]">
                          Tax: {run.taxSource}
                        </span>
                        {run.journalPosted && (
                          <span className="rounded-full bg-[var(--color-success)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-success)]">
                            GL Posted
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {run.totals.employeeCount} employees · Gross{" "}
                        {formatMoney(run.totals.totalGrossPay)} · Deductions{" "}
                        {formatMoney(run.totals.totalDeductions)} · Net{" "}
                        <strong className="text-[var(--color-text)]">
                          {formatMoney(run.totals.totalNetPay)}
                        </strong>{" "}
                        · Employer Cost {formatMoney(run.totals.totalEmployerCost)}
                      </p>

                      <p className="text-[10px] text-[var(--color-text-muted)]">
                        Processed by {run.processedByName || "Payroll Officer"} on{" "}
                        {new Date(run.processedAt).toLocaleString()}
                        {run.approvedByName
                          ? ` · Approved by ${run.approvedByName}`
                          : ""}
                        {run.paidAt
                          ? ` · Paid ${new Date(run.paidAt).toLocaleDateString()}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {canApprovePayroll && run.status === "Processed" && (
                        <Button
                          variant="secondary"
                          className="h-8 px-3 text-xs"
                          disabled={isBusy}
                          onClick={() => handleTransitionRun(run, "Approved")}
                        >
                          <CheckCircle2 size={13} />
                          Approve Run
                        </Button>
                      )}

                      {canApprovePayroll &&
                        (run.status === "Processed" ||
                          run.status === "Approved") && (
                          <Button
                            className="h-8 px-3 text-xs"
                            disabled={isBusy}
                            onClick={() => handleTransitionRun(run, "Paid")}
                          >
                            <Check size={13} />
                            Mark Paid
                          </Button>
                        )}

                      {canPostGL &&
                        (run.status === "Approved" || run.status === "Paid") &&
                        !run.journalPosted && (
                          <Button
                            variant="secondary"
                            className="h-8 px-3 text-xs"
                            disabled={Boolean(postingGlRunId)}
                            onClick={() => void handlePostRunToGl(run)}
                          >
                            {postingGlRunId === run.id && (
                              <Loader2 size={13} className="animate-spin" />
                            )}
                            Post to GL
                          </Button>
                        )}

                      {canManagePayroll && run.status === "Processed" && (
                        <Button
                          variant="secondary"
                          className="h-8 px-3 text-xs"
                          disabled={isBusy}
                          onClick={() => handleTransitionRun(run, "Voided")}
                        >
                          <XCircle size={13} />
                          Void
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Card>

      {/* PROCESS CONFIRMATION MODAL */}
      {showProcessConfirm && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !processingRun) {
              setShowProcessConfirm(false);
            }
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-6 shadow-2xl">
            <h3 className="text-base font-semibold text-[var(--color-text)]">
              Process Payroll for {effectivePeriod?.name}
            </h3>

            <div className="mt-4 space-y-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">
                  Total Gross Payroll
                </span>
                <span className="font-semibold tabular-nums text-[var(--color-text)]">
                  {formatMoney(totals.totalGrossPay)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--color-text-secondary)]">
                  Total Employee Deductions
                </span>
                <span className="font-semibold tabular-nums text-[var(--color-danger)]">
                  -{formatMoney(totals.totalDeductions)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[var(--color-border)] pt-2">
                <span className="font-semibold text-[var(--color-text)]">
                  Net Payable
                </span>
                <span className="font-bold tabular-nums text-[var(--color-brand)]">
                  {formatMoney(totals.totalNetPay)}
                </span>
              </div>
              <div className="flex justify-between text-[var(--color-text-muted)]">
                <span>Total Employer Statutory &amp; Cost</span>
                <span className="tabular-nums">
                  {formatMoney(totals.totalEmployerCost)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button
                variant="secondary"
                disabled={processingRun}
                onClick={() => setShowProcessConfirm(false)}
              >
                Cancel
              </Button>
              <Button disabled={processingRun} onClick={handleProcessPayroll}>
                {processingRun && <Loader2 size={14} className="animate-spin" />}
                Confirm &amp; Process
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STATUTORY SETTINGS MODAL */}
      {showStatutoryModal && (
        <StatutorySettingsModal
          settings={statutory}
          canEdit={canManagePayroll}
          onSave={handleSaveStatutory}
          onClose={() => setShowStatutoryModal(false)}
        />
      )}

      {/* EMPLOYEE BREAKDOWN / PAYSLIP MODAL */}
      {inspectTarget && (
        <PayrollBreakdownModal
          item={inspectTarget.item}
          period={effectivePeriod}
          company={company}
          broadcastMessage={
            latestActiveRunForPeriod?.broadcastMessage ||
            periodBroadcast?.message ||
            ""
          }
          initialMode={inspectTarget.mode}
          onClose={() => setInspectTarget(null)}
        />
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon,
  iconClass = "text-[var(--color-brand)] bg-[var(--color-brand-soft)]",
}: {
  label: string;
  value: string;
  icon: ReactNode;
  iconClass?: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">
            {label}
          </p>
          <p className="mt-2 truncate text-lg font-semibold tabular-nums text-[var(--color-text)]">
            {value}
          </p>
        </div>

        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
        >
          {icon}
        </div>
      </div>
    </Card>
  );
}

function WorkspaceTab({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 border-b-2 px-5 py-3.5 text-xs font-medium transition-colors ${
        active
          ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
          : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function RunStatusBadge({ status }: { status: PayrollRunStatus }) {
  const cls =
    status === "Paid"
      ? "bg-[var(--color-success)]/10 text-[var(--color-success)]"
      : status === "Approved"
        ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
        : status === "Voided"
          ? "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]"
          : "bg-[var(--color-warning)]/15 text-[var(--color-warning)]";

  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${cls}`}>
      {status}
    </span>
  );
}
