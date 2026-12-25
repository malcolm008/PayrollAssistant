import { calculatePeriodPayroll, formatMoney, round2 } from "./payrollCalculator";
import { buildPayrollAccountingSnapshot } from "./glJournalBuilder";
import { fetchAdvances } from "../services/advances";
import {
  fetchAttendanceLogsForRange,
  fetchDeviceAttendanceSnapshot,
} from "../services/attendance";
import {
  fetchAccountAllocations,
  fetchCompanyBankAccounts,
  fetchCostCenters,
  fetchGLAccounts,
  fetchPaymentMethods,
} from "../services/financeSetup";
import { fetchIncomeTaxBands, resolveTaxBandsForPeriod } from "../services/incomeTax";
import { fetchSalaryIncrementBatches } from "../services/increments";
import { fetchLeaveWorkspaceData } from "../services/leave";
import { fetchLoans } from "../services/loans";
import { fetchPayrollInputsSnapshot } from "../services/payrollInput";
import { fetchPayrollRegistrations } from "../services/payrollRegistrations";
import {
  fetchCompanyStatutorySettings,
  fetchPayrollRuns,
} from "../services/payrollRuns";
import {
  fetchPaymentVariables,
  fetchPayrollVariableSets,
} from "../services/payrollVariables";
import { fetchTimeSettings } from "../services/timeSettings";
import type { Employee } from "../types/employees";
import {
  DEFAULT_STATUTORY_SETTINGS,
  type CalculatedPayrollEmployee,
  type PayrollRunRecord,
} from "../types/payrollCalculation";
import type { PayrollPeriod } from "../types/payrollPeriod";
import type {
  ReportColumn,
  ReportDefinition,
  ReportDocumentData,
  ReportId,
  ReportKpiCard,
} from "../types/report";

export const REPORT_CATALOG: ReportDefinition[] = [
  {
    id: "payroll-register",
    title: "Payroll Register",
    description:
      "Detailed employee-by-employee earnings, statutory deductions, advances, and net pay for the period.",
    category: "payroll",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Standard statutory sign-off required by Payroll Officer, Finance Reviewer, and Authorized Approver.",
  },
  {
    id: "payroll-summary",
    title: "Payroll Summary",
    description:
      "Departmental totals for gross salaries, PAYE, pensions, net disbursement, and total employer cost.",
    category: "payroll",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Management summary verified prior to bank batch disbursement.",
  },
  {
    id: "payslip-report",
    title: "Payslip Disbursement Schedule",
    description:
      "Consolidated employee banking, payment method, gross earnings, deductions, and take-home verification.",
    category: "payroll",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Disbursement schedule authorized prior to payslip release and bank transfer.",
  },
  {
    id: "deduction-report",
    title: "Statutory & Deduction Schedule",
    description:
      "Breakdown of PAYE, NSSF/PSSSF/ZSSF pensions, Provident Fund, trade union dues, bills, and advances.",
    category: "payroll",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Statutory remittance schedule used for TRA, pension fund, and WCF compliance.",
  },
  {
    id: "daily-attendance",
    title: "Daily Attendance Report",
    description:
      "Employee check-in, check-out, hours worked, and attendance status from RFID scans and manual logs.",
    category: "attendance",
    requiresOfficialSignoff: false,
    standardSignatoryNotes:
      "Operational supervisor verification recommended when attendance exceptions exist.",
  },
  {
    id: "monthly-attendance",
    title: "Period Attendance Summary",
    description:
      "Period-wide regular hours, overtime hours, late occurrences, and leave days per employee.",
    category: "attendance",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Attendance summary verified by HR / Operations prior to payroll cut-off.",
  },
  {
    id: "absence-report",
    title: "Absence & Leave Report",
    description:
      "Recorded absences alongside approved and pending leave applications overlapping the selected period.",
    category: "attendance",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Reviewed by HR for leave balance reconciliation and unpaid absence adjustments.",
  },
  {
    id: "overtime-report",
    title: "Overtime & Extra Hours Report",
    description:
      "Normal and holiday overtime hours, calculated hourly rates, and overtime earnings by employee.",
    category: "attendance",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Overtime hours certified by department supervision and approved for payroll inclusion.",
  },
  {
    id: "employee-register",
    title: "Master Employee Register",
    description:
      "Complete personnel roster including employment type, department, hire date, TIN, national ID, and status.",
    category: "employees",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "HR master directory certified for statutory and internal audit records.",
  },
  {
    id: "active-employees",
    title: "Active Workforce Roster",
    description:
      "Currently active staff with department, cost code, job title, contact details, and base compensation.",
    category: "employees",
    requiresOfficialSignoff: false,
    standardSignatoryNotes:
      "Active headcount snapshot verified against payroll eligibility.",
  },
  {
    id: "department-report",
    title: "Departmental Headcount & Cost",
    description:
      "Cross-department headcount, basic payroll, allowances, and total employer cost distribution.",
    category: "management",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Executive departmental cost allocation signed for management review.",
  },
  {
    id: "payroll-cost",
    title: "Executive Payroll Cost Analysis",
    description:
      "Total Cost to Company (CTC) breakdown covering salaries, allowances, pensions, PF, WCF, and SDL.",
    category: "management",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Executive financial certification for board and finance leadership.",
  },
  {
    id: "cost-center-report",
    title: "Cost Center Payroll Allocation",
    description:
      "Gross pay, statutory deductions, loans, net salaries, and employer burden allocated by Cost Center.",
    category: "management",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Verified by Finance / Cost Accounting prior to management reporting.",
  },
  {
    id: "gl-journal-report",
    title: "General Ledger Payroll Journal",
    description:
      "Balanced double-entry Debit and Credit journal lines generated from Cost Centers and Account Allocations.",
    category: "management",
    requiresOfficialSignoff: true,
    standardSignatoryNotes:
      "Signed off by Accountant and Chief Financial Officer before GL ledger posting.",
  },
];

export interface BuildReportParams {
  reportId: ReportId;
  companyId: string;
  companyName: string;
  referencePrefix: string;
  generatedBy: string;
  period: PayrollPeriod | null;
  attendanceDate: string;
  departmentFilter: string;
  employees: Employee[];
}

function buildReferenceCode(
  prefix: string,
  reportId: ReportId,
  periodCode?: string,
): string {
  const cleanPrefix = (prefix || "RPT").trim().toUpperCase();
  const shortTag = reportId
    .split("-")
    .map((p) => p.slice(0, 3).toUpperCase())
    .join("");
  const periodPart = periodCode
    ? periodCode.replace(/[^A-Za-z0-9]/g, "").toUpperCase()
    : new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return `${cleanPrefix}-${shortTag}-${periodPart}`;
}

function filterEmployees(
  employees: Employee[],
  departmentFilter: string,
): Employee[] {
  const filtered =
    departmentFilter === "ALL"
      ? employees
      : employees.filter(
          (e) =>
            e.department.trim().toLowerCase() ===
            departmentFilter.trim().toLowerCase(),
        );
  return [...filtered].sort((a, b) =>
    a.employeeNumber.localeCompare(b.employeeNumber),
  );
}

async function resolvePeriodPayrollItems(params: {
  companyId: string;
  period: PayrollPeriod | null;
  employees: Employee[];
  departmentFilter: string;
}): Promise<{
  items: CalculatedPayrollEmployee[];
  run: PayrollRunRecord | null;
  dataSourceNote: string;
}> {
  const { companyId, period, employees, departmentFilter } = params;
  const deptNorm = departmentFilter.trim().toLowerCase();

  const runs = await fetchPayrollRuns(companyId).catch(() => []);
  const savedRun = period
    ? runs.find(
        (r) =>
          r.payrollPeriodId === period.id &&
          r.status !== "Voided" &&
          r.items.length > 0,
      ) ?? null
    : runs.find((r) => r.status !== "Voided" && r.items.length > 0) ?? null;

  if (savedRun) {
    const items =
      departmentFilter === "ALL"
        ? savedRun.items
        : savedRun.items.filter(
            (i) => i.department.trim().toLowerCase() === deptNorm,
          );
    return {
      items,
      run: savedRun,
      dataSourceNote: `Saved Payroll Run #${savedRun.runNumber} (${savedRun.status})`,
    };
  }

  if (!period) {
    return {
      items: [],
      run: null,
      dataSourceNote: "No payroll period configured yet",
    };
  }

  const [
    registrations,
    periodSnap,
    fallbackSnap,
    paymentVariables,
    deductionVariables,
    allBands,
    timeSettings,
    leaveData,
    statutory,
    advances,
    loans,
    incrementBatches,
    paymentMethods,
    bankAccounts,
  ] = await Promise.all([
    fetchPayrollRegistrations(companyId, period.id).catch(() => []),
    fetchPayrollInputsSnapshot(companyId, period.id).catch(() => ({
      profiles: [],
      periodInputs: [],
    })),
    fetchPayrollInputsSnapshot(companyId, null).catch(() => ({
      profiles: [],
      periodInputs: [],
    })),
    fetchPaymentVariables(companyId).catch(() => []),
    fetchPayrollVariableSets(companyId).catch(() => []),
    fetchIncomeTaxBands(companyId).catch(() => []),
    fetchTimeSettings(companyId),
    fetchLeaveWorkspaceData(companyId).catch(() => ({
      calendar: {},
      applications: [],
    })),
    fetchCompanyStatutorySettings(companyId).catch(() => undefined),
    fetchAdvances(companyId).catch(() => []),
    fetchLoans(companyId).catch(() => []),
    fetchSalaryIncrementBatches(companyId).catch(() => []),
    fetchPaymentMethods(companyId).catch(() => []),
    fetchCompanyBankAccounts(companyId).catch(() => []),
  ]);

  const resolvedTax = resolveTaxBandsForPeriod(allBands, period.id);

  const calc = calculatePeriodPayroll({
    period,
    registrations,
    employees,
    profiles:
      periodSnap.profiles.length > 0
        ? periodSnap.profiles
        : fallbackSnap.profiles,
    periodInputs: periodSnap.periodInputs,
    fallbackInputs: fallbackSnap.periodInputs,
    paymentVariables,
    deductionVariables,
    taxBands: resolvedTax.bands,
    taxSource: resolvedTax.source,
    timeSettings,
    leaveCalendar: leaveData.calendar,
    statutory: statutory ?? DEFAULT_STATUTORY_SETTINGS,
    advances,
    loans,
    incrementBatches,
    paymentMethods,
    bankAccounts,
  });

  const items =
    departmentFilter === "ALL"
      ? calc.items
      : calc.items.filter(
          (i) => i.department.trim().toLowerCase() === deptNorm,
        );

  return {
    items,
    run: null,
    dataSourceNote:
      registrations.length > 0
        ? "Live Payroll Calculation Preview (Unposted)"
        : "No employees registered in selected period yet",
  };
}

export async function buildReportDocument(
  params: BuildReportParams,
): Promise<ReportDocumentData> {
  const def =
    REPORT_CATALOG.find((r) => r.id === params.reportId) ?? REPORT_CATALOG[0];
  const nowStr = new Date().toLocaleString();
  const periodLabel = params.period?.name ?? "All Periods";
  const deptSuffix =
    params.departmentFilter === "ALL"
      ? "All Departments"
      : `${params.departmentFilter} Department`;
  const referenceCode = buildReferenceCode(
    params.referencePrefix,
    def.id,
    params.period?.periodCode,
  );
  const currency =
    params.employees.find((e) => e.currency)?.currency || "TZS";

  // ------------------------------------------------------------------
  // 1. PAYROLL & MANAGEMENT COST REPORTS
  // ------------------------------------------------------------------
  if (
    def.id === "payroll-register" ||
    def.id === "payroll-summary" ||
    def.id === "payslip-report" ||
    def.id === "deduction-report" ||
    def.id === "department-report" ||
    def.id === "payroll-cost" ||
    def.id === "cost-center-report" ||
    def.id === "gl-journal-report"
  ) {
    const { items, dataSourceNote } = await resolvePeriodPayrollItems({
      companyId: params.companyId,
      period: params.period,
      employees: params.employees,
      departmentFilter: params.departmentFilter,
    });

    const sum = <T extends keyof CalculatedPayrollEmployee>(key: T) =>
      items.reduce((acc, row) => acc + Number(row[key] || 0), 0);

    const totalBasic = round2(sum("basicSalary"));
    const totalAllowances = round2(sum("allowancesTotal"));
    const totalOvertime = round2(sum("overtimeAmount"));
    const totalGross = round2(sum("grossPay"));
    const totalPaye = round2(sum("paye"));
    const totalPensionEmp = round2(sum("pensionEmployee"));
    const totalPfEmp = round2(sum("pfEmployee"));
    const totalUnion = round2(sum("tradeUnionDues"));
    const totalOtherDed = round2(
      items.reduce(
        (acc, r) =>
          acc +
          r.deductionsInput +
          r.billsInput +
          r.advancesInput +
          r.advanceLedger +
          (r.loanLedger ?? 0),
        0,
      ),
    );
    const totalDeductions = round2(sum("totalDeductions"));
    const totalNet = round2(sum("netPay"));
    const totalPensionEr = round2(sum("pensionEmployer"));
    const totalPfEr = round2(sum("pfEmployer"));
    const totalWcf = round2(sum("wcfEmployer"));
    const totalSdl = round2(sum("sdlEmployer"));
    const totalCtc = round2(sum("totalEmployerCost"));

    if (def.id === "payroll-register") {
      const columns: ReportColumn[] = [
        { key: "empNo", label: "Emp No" },
        { key: "name", label: "Employee Name" },
        { key: "department", label: "Department" },
        { key: "basic", label: "Basic Salary", align: "right", isNumeric: true },
        { key: "allowances", label: "Allowances", align: "right", isNumeric: true },
        { key: "overtime", label: "Overtime", align: "right", isNumeric: true },
        { key: "gross", label: "Gross Pay", align: "right", isNumeric: true },
        { key: "paye", label: "PAYE Tax", align: "right", isNumeric: true },
        { key: "pension", label: "Pension", align: "right", isNumeric: true },
        { key: "otherDed", label: "Other Ded.", align: "right", isNumeric: true },
        { key: "totalDed", label: "Total Ded.", align: "right", isNumeric: true },
        { key: "net", label: "Net Pay", align: "right", isNumeric: true },
      ];

      const rows = items.map((item) => ({
        empNo: item.employeeNumber,
        name: item.employeeName,
        department: item.department || "Unassigned",
        basic: formatMoney(item.basicSalary, item.currency),
        allowances: formatMoney(item.allowancesTotal, item.currency),
        overtime: formatMoney(item.overtimeAmount, item.currency),
        gross: formatMoney(item.grossPay, item.currency),
        paye: formatMoney(item.paye, item.currency),
        pension: formatMoney(item.pensionEmployee, item.currency),
        otherDed: formatMoney(
          item.pfEmployee +
            item.tradeUnionDues +
            item.deductionsInput +
            item.billsInput +
            item.advancesInput +
            item.advanceLedger +
            (item.loanLedger ?? 0),
          item.currency,
        ),
        totalDed: formatMoney(item.totalDeductions, item.currency),
        net: formatMoney(item.netPay, item.currency),
      }));

      const totalsRow: Record<string, string> = {
        empNo: "TOTAL",
        name: `${items.length} Employee(s)`,
        department: deptSuffix,
        basic: formatMoney(totalBasic, currency),
        allowances: formatMoney(totalAllowances, currency),
        overtime: formatMoney(totalOvertime, currency),
        gross: formatMoney(totalGross, currency),
        paye: formatMoney(totalPaye, currency),
        pension: formatMoney(totalPensionEmp, currency),
        otherDed: formatMoney(totalPfEmp + totalUnion + totalOtherDed, currency),
        totalDed: formatMoney(totalDeductions, currency),
        net: formatMoney(totalNet, currency),
      };

      const kpis: ReportKpiCard[] = [
        { label: "Employees Included", value: String(items.length) },
        { label: "Total Gross Payroll", value: formatMoney(totalGross, currency) },
        { label: "Total Deductions", value: formatMoney(totalDeductions, currency) },
        { label: "Net Disbursement", value: formatMoney(totalNet, currency) },
      ];

      return {
        id: def.id,
        title: def.title,
        category: def.category,
        subtitle: `${periodLabel} • ${deptSuffix}`,
        referenceCode,
        periodLabel,
        generatedAt: nowStr,
        generatedBy: params.generatedBy,
        dataSourceNote,
        requiresOfficialSignoff: def.requiresOfficialSignoff,
        standardSignatoryNotes: def.standardSignatoryNotes,
        kpis,
        columns,
        rows,
        totalsRow,
      };
    }

    if (def.id === "payroll-summary") {
      const grouped = new Map<
        string,
        {
          count: number;
          basic: number;
          allowancesOt: number;
          gross: number;
          paye: number;
          pensionEmp: number;
          totalDed: number;
          net: number;
          erStatutory: number;
          ctc: number;
        }
      >();

      for (const item of items) {
        const dept = item.department || "Unassigned";
        const cur = grouped.get(dept) ?? {
          count: 0,
          basic: 0,
          allowancesOt: 0,
          gross: 0,
          paye: 0,
          pensionEmp: 0,
          totalDed: 0,
          net: 0,
          erStatutory: 0,
          ctc: 0,
        };
        cur.count += 1;
        cur.basic += item.basicSalary;
        cur.allowancesOt += item.allowancesTotal + item.overtimeAmount;
        cur.gross += item.grossPay;
        cur.paye += item.paye;
        cur.pensionEmp += item.pensionEmployee;
        cur.totalDed += item.totalDeductions;
        cur.net += item.netPay;
        cur.erStatutory +=
          item.pensionEmployer +
          item.pfEmployer +
          item.wcfEmployer +
          item.sdlEmployer;
        cur.ctc += item.totalEmployerCost;
        grouped.set(dept, cur);
      }

      const columns: ReportColumn[] = [
        { key: "department", label: "Department" },
        { key: "staff", label: "Staff", align: "right", isNumeric: true },
        { key: "basic", label: "Basic Total", align: "right", isNumeric: true },
        { key: "allowancesOt", label: "Allowances & OT", align: "right", isNumeric: true },
        { key: "gross", label: "Gross Pay", align: "right", isNumeric: true },
        { key: "paye", label: "PAYE", align: "right", isNumeric: true },
        { key: "pensionEmp", label: "Emp. Pension", align: "right", isNumeric: true },
        { key: "net", label: "Net Pay", align: "right", isNumeric: true },
        { key: "erStatutory", label: "Employer Statutory", align: "right", isNumeric: true },
        { key: "ctc", label: "Total Employer Cost", align: "right", isNumeric: true },
      ];

      const rows = Array.from(grouped.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dept, d]) => ({
          department: dept,
          staff: String(d.count),
          basic: formatMoney(d.basic, currency),
          allowancesOt: formatMoney(d.allowancesOt, currency),
          gross: formatMoney(d.gross, currency),
          paye: formatMoney(d.paye, currency),
          pensionEmp: formatMoney(d.pensionEmp, currency),
          net: formatMoney(d.net, currency),
          erStatutory: formatMoney(d.erStatutory, currency),
          ctc: formatMoney(d.ctc, currency),
        }));

      const totalErStat = round2(
        totalPensionEr + totalPfEr + totalWcf + totalSdl,
      );

      return {
        id: def.id,
        title: def.title,
        category: def.category,
        subtitle: `${periodLabel} • ${deptSuffix}`,
        referenceCode,
        periodLabel,
        generatedAt: nowStr,
        generatedBy: params.generatedBy,
        dataSourceNote,
        requiresOfficialSignoff: def.requiresOfficialSignoff,
        standardSignatoryNotes: def.standardSignatoryNotes,
        kpis: [
          { label: "Departments", value: String(grouped.size) },
          { label: "Gross Payroll", value: formatMoney(totalGross, currency) },
          { label: "Net Pay", value: formatMoney(totalNet, currency) },
          { label: "Total Employer Cost", value: formatMoney(totalCtc, currency) },
        ],
        columns,
        rows,
        totalsRow: {
          department: "TOTAL",
          staff: String(items.length),
          basic: formatMoney(totalBasic, currency),
          allowancesOt: formatMoney(totalAllowances + totalOvertime, currency),
          gross: formatMoney(totalGross, currency),
          paye: formatMoney(totalPaye, currency),
          pensionEmp: formatMoney(totalPensionEmp, currency),
          net: formatMoney(totalNet, currency),
          erStatutory: formatMoney(totalErStat, currency),
          ctc: formatMoney(totalCtc, currency),
        },
      };
    }

    if (def.id === "payslip-report") {
      const columns: ReportColumn[] = [
        { key: "empNo", label: "Emp No" },
        { key: "name", label: "Employee" },
        { key: "dept", label: "Department" },
        { key: "method", label: "Pay Method" },
        { key: "bank", label: "Bank / Account" },
        { key: "gross", label: "Gross Pay", align: "right", isNumeric: true },
        { key: "statutory", label: "PAYE + Pension", align: "right", isNumeric: true },
        { key: "otherDed", label: "Other Ded.", align: "right", isNumeric: true },
        { key: "net", label: "Net Pay", align: "right", isNumeric: true },
        { key: "status", label: "Pay Status", align: "center" },
      ];

      const rows = items.map((item) => {
        const banking = item.breakdown.banking;
        const bankLabel = banking.bankName
          ? `${banking.bankName}${banking.bankAccountNumber ? ` (${banking.bankAccountNumber})` : ""}`
          : banking.bankAccountNumber || "Not configured";
        return {
          empNo: item.employeeNumber,
          name: item.employeeName,
          dept: item.department || "Unassigned",
          method: banking.paymentMethodName || "Default",
          bank: bankLabel,
          gross: formatMoney(item.grossPay, item.currency),
          statutory: formatMoney(item.paye + item.pensionEmployee, item.currency),
          otherDed: formatMoney(
            item.totalDeductions - item.paye - item.pensionEmployee,
            item.currency,
          ),
          net: formatMoney(item.netPay, item.currency),
          status: item.paymentStatus,
        };
      });

      return {
        id: def.id,
        title: def.title,
        category: def.category,
        subtitle: `${periodLabel} • ${deptSuffix}`,
        referenceCode,
        periodLabel,
        generatedAt: nowStr,
        generatedBy: params.generatedBy,
        dataSourceNote,
        requiresOfficialSignoff: def.requiresOfficialSignoff,
        standardSignatoryNotes: def.standardSignatoryNotes,
        kpis: [
          { label: "Payslips Ready", value: String(items.length) },
          {
            label: "Active Payouts",
            value: String(items.filter((i) => i.paymentStatus === "Active").length),
          },
          { label: "Total Gross", value: formatMoney(totalGross, currency) },
          { label: "Net Disbursement", value: formatMoney(totalNet, currency) },
        ],
        columns,
        rows,
        totalsRow: {
          empNo: "TOTAL",
          name: `${items.length} Payslip(s)`,
          dept: "",
          method: "",
          bank: "",
          gross: formatMoney(totalGross, currency),
          statutory: formatMoney(totalPaye + totalPensionEmp, currency),
          otherDed: formatMoney(
            totalDeductions - totalPaye - totalPensionEmp,
            currency,
          ),
          net: formatMoney(totalNet, currency),
          status: "",
        },
      };
    }

    if (def.id === "deduction-report") {
      const columns: ReportColumn[] = [
        { key: "empNo", label: "Emp No" },
        { key: "name", label: "Employee" },
        { key: "scheme", label: "Scheme" },
        { key: "paye", label: "PAYE Tax", align: "right", isNumeric: true },
        { key: "penEmp", label: "Pension (Emp)", align: "right", isNumeric: true },
        { key: "penEr", label: "Pension (Er)", align: "right", isNumeric: true },
        { key: "pf", label: "PF (Emp+Er)", align: "right", isNumeric: true },
        { key: "union", label: "Union", align: "right", isNumeric: true },
        { key: "advances", label: "Advances", align: "right", isNumeric: true },
        { key: "loans", label: "Loans", align: "right", isNumeric: true },
        { key: "billsDed", label: "Bills / Ded.", align: "right", isNumeric: true },
        { key: "total", label: "Emp Total Ded.", align: "right", isNumeric: true },
      ];

      const rows = items.map((item) => ({
        empNo: item.employeeNumber,
        name: item.employeeName,
        scheme: item.pensionScheme || "None",
        paye: formatMoney(item.paye, item.currency),
        penEmp: formatMoney(item.pensionEmployee, item.currency),
        penEr: formatMoney(item.pensionEmployer, item.currency),
        pf: formatMoney(item.pfEmployee + item.pfEmployer, item.currency),
        union: formatMoney(item.tradeUnionDues, item.currency),
        advances: formatMoney(
          item.advancesInput + item.advanceLedger,
          item.currency,
        ),
        loans: formatMoney(item.loanLedger ?? 0, item.currency),
        billsDed: formatMoney(
          item.deductionsInput + item.billsInput,
          item.currency,
        ),
        total: formatMoney(item.totalDeductions, item.currency),
      }));

      const totalAdv = round2(
        items.reduce((s, r) => s + r.advancesInput + r.advanceLedger, 0),
      );
      const totalLoans = round2(
        items.reduce((s, r) => s + (r.loanLedger ?? 0), 0),
      );
      const totalBills = round2(
        items.reduce((s, r) => s + r.deductionsInput + r.billsInput, 0),
      );

      return {
        id: def.id,
        title: def.title,
        category: def.category,
        subtitle: `${periodLabel} • ${deptSuffix}`,
        referenceCode,
        periodLabel,
        generatedAt: nowStr,
        generatedBy: params.generatedBy,
        dataSourceNote,
        requiresOfficialSignoff: def.requiresOfficialSignoff,
        standardSignatoryNotes: def.standardSignatoryNotes,
        kpis: [
          { label: "Total PAYE", value: formatMoney(totalPaye, currency) },
          {
            label: "Pension (Emp + Er)",
            value: formatMoney(totalPensionEmp + totalPensionEr, currency),
          },
          {
            label: "Advances & Loans",
            value: formatMoney(totalAdv + totalLoans, currency),
          },
          { label: "All Emp. Deductions", value: formatMoney(totalDeductions, currency) },
        ],
        columns,
        rows,
        totalsRow: {
          empNo: "TOTAL",
          name: `${items.length} Staff`,
          scheme: "",
          paye: formatMoney(totalPaye, currency),
          penEmp: formatMoney(totalPensionEmp, currency),
          penEr: formatMoney(totalPensionEr, currency),
          pf: formatMoney(totalPfEmp + totalPfEr, currency),
          union: formatMoney(totalUnion, currency),
          advances: formatMoney(totalAdv, currency),
          loans: formatMoney(totalLoans, currency),
          billsDed: formatMoney(totalBills, currency),
          total: formatMoney(totalDeductions, currency),
        },
      };
    }

    if (def.id === "department-report") {
      const deptMap = new Map<
        string,
        {
          totalStaff: number;
          activeStaff: number;
          payrollStaff: number;
          basic: number;
          allowancesOt: number;
          gross: number;
          employerStatutory: number;
          totalCost: number;
        }
      >();

      const filteredDirectory = filterEmployees(
        params.employees,
        params.departmentFilter,
      );
      for (const emp of filteredDirectory) {
        const dept = emp.department || "Unassigned";
        const cur = deptMap.get(dept) ?? {
          totalStaff: 0,
          activeStaff: 0,
          payrollStaff: 0,
          basic: 0,
          allowancesOt: 0,
          gross: 0,
          employerStatutory: 0,
          totalCost: 0,
        };
        cur.totalStaff += 1;
        if (emp.status === "Active") cur.activeStaff += 1;
        deptMap.set(dept, cur);
      }

      for (const item of items) {
        const dept = item.department || "Unassigned";
        const cur = deptMap.get(dept) ?? {
          totalStaff: 0,
          activeStaff: 0,
          payrollStaff: 0,
          basic: 0,
          allowancesOt: 0,
          gross: 0,
          employerStatutory: 0,
          totalCost: 0,
        };
        cur.payrollStaff += 1;
        cur.basic += item.basicSalary;
        cur.allowancesOt += item.allowancesTotal + item.overtimeAmount;
        cur.gross += item.grossPay;
        cur.employerStatutory +=
          item.pensionEmployer +
          item.pfEmployer +
          item.wcfEmployer +
          item.sdlEmployer;
        cur.totalCost += item.totalEmployerCost;
        deptMap.set(dept, cur);
      }

      const columns: ReportColumn[] = [
        { key: "department", label: "Department" },
        { key: "headcount", label: "Directory Staff", align: "right", isNumeric: true },
        { key: "active", label: "Active", align: "right", isNumeric: true },
        { key: "paid", label: "In Payroll", align: "right", isNumeric: true },
        { key: "basic", label: "Basic Salaries", align: "right", isNumeric: true },
        { key: "allowances", label: "Allowances & OT", align: "right", isNumeric: true },
        { key: "gross", label: "Gross Pay", align: "right", isNumeric: true },
        { key: "erStat", label: "Employer Statutory", align: "right", isNumeric: true },
        { key: "cost", label: "Total Dept Cost", align: "right", isNumeric: true },
      ];

      const rows = Array.from(deptMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dept, d]) => ({
          department: dept,
          headcount: String(d.totalStaff),
          active: String(d.activeStaff),
          paid: String(d.payrollStaff),
          basic: formatMoney(d.basic, currency),
          allowances: formatMoney(d.allowancesOt, currency),
          gross: formatMoney(d.gross, currency),
          erStat: formatMoney(d.employerStatutory, currency),
          cost: formatMoney(d.totalCost, currency),
        }));

      return {
        id: def.id,
        title: def.title,
        category: def.category,
        subtitle: `${periodLabel} • ${deptSuffix}`,
        referenceCode,
        periodLabel,
        generatedAt: nowStr,
        generatedBy: params.generatedBy,
        dataSourceNote,
        requiresOfficialSignoff: def.requiresOfficialSignoff,
        standardSignatoryNotes: def.standardSignatoryNotes,
        kpis: [
          { label: "Departments", value: String(deptMap.size) },
          { label: "Total Workforce", value: String(filteredDirectory.length) },
          { label: "Gross Payroll", value: formatMoney(totalGross, currency) },
          { label: "Total Cost to Company", value: formatMoney(totalCtc, currency) },
        ],
        columns,
        rows,
        totalsRow: {
          department: "TOTAL",
          headcount: String(filteredDirectory.length),
          active: String(
            filteredDirectory.filter((e) => e.status === "Active").length,
          ),
          paid: String(items.length),
          basic: formatMoney(totalBasic, currency),
          allowances: formatMoney(totalAllowances + totalOvertime, currency),
          gross: formatMoney(totalGross, currency),
          erStat: formatMoney(
            totalPensionEr + totalPfEr + totalWcf + totalSdl,
            currency,
          ),
          cost: formatMoney(totalCtc, currency),
        },
      };
    }

    if (def.id === "cost-center-report" || def.id === "gl-journal-report") {
      const [costCenters, glAccounts, allocations] = await Promise.all([
        fetchCostCenters(params.companyId).catch(() => []),
        fetchGLAccounts(params.companyId).catch(() => []),
        fetchAccountAllocations(params.companyId).catch(() => []),
      ]);

      const snapshot = buildPayrollAccountingSnapshot({
        items,
        employees: params.employees,
        costCenters,
        glAccounts,
        allocations,
        periodName: params.period?.name,
      });

      if (def.id === "cost-center-report") {
        return {
          id: def.id,
          title: def.title,
          category: def.category,
          subtitle: `${periodLabel} • ${deptSuffix}`,
          referenceCode,
          periodLabel,
          generatedAt: nowStr,
          generatedBy: params.generatedBy,
          dataSourceNote,
          requiresOfficialSignoff: def.requiresOfficialSignoff,
          standardSignatoryNotes: def.standardSignatoryNotes,
          kpis: [
            {
              label: "Cost Centers",
              value: String(snapshot.costCenterBreakdown.length),
            },
            { label: "Total Gross", value: formatMoney(totalGross, currency) },
            { label: "Total Net Pay", value: formatMoney(totalNet, currency) },
            {
              label: "Total Employer Cost",
              value: formatMoney(totalCtc, currency),
            },
          ],
          columns: [
            { key: "costCode", label: "Cost Code" },
            { key: "costCenterName", label: "Cost Center" },
            { key: "staff", label: "Staff", align: "right", isNumeric: true },
            { key: "gross", label: "Gross Pay", align: "right", isNumeric: true },
            { key: "statutory", label: "PAYE & Stat.", align: "right", isNumeric: true },
            { key: "loansAdv", label: "Loans & Adv.", align: "right", isNumeric: true },
            { key: "net", label: "Net Pay", align: "right", isNumeric: true },
            { key: "erStat", label: "Employer Stat.", align: "right", isNumeric: true },
            { key: "ctc", label: "Total Cost (CTC)", align: "right", isNumeric: true },
          ],
          rows: snapshot.costCenterBreakdown.map((r) => ({
            costCode: r.costCode,
            costCenterName: r.costCenterName,
            staff: String(r.employeeCount),
            gross: formatMoney(r.grossPay, currency),
            statutory: formatMoney(r.paye + r.pensionAndPfEmp, currency),
            loansAdv: formatMoney(r.loansAndAdvances, currency),
            net: formatMoney(r.netPay, currency),
            erStat: formatMoney(r.employerStatutory, currency),
            ctc: formatMoney(r.totalCostToCompany, currency),
          })),
          totalsRow: {
            costCode: "TOTAL",
            costCenterName: `${snapshot.costCenterBreakdown.length} Center(s)`,
            staff: String(items.length),
            gross: formatMoney(totalGross, currency),
            statutory: formatMoney(totalPaye + totalPensionEmp + totalPfEmp, currency),
            loansAdv: formatMoney(
              round2(
                snapshot.costCenterBreakdown.reduce(
                  (s, r) => s + r.loansAndAdvances,
                  0,
                ),
              ),
              currency,
            ),
            net: formatMoney(totalNet, currency),
            erStat: formatMoney(
              totalPensionEr + totalPfEr + totalWcf + totalSdl,
              currency,
            ),
            ctc: formatMoney(totalCtc, currency),
          },
        };
      }

      return {
        id: def.id,
        title: def.title,
        category: def.category,
        subtitle: `${periodLabel} • ${deptSuffix}`,
        referenceCode,
        periodLabel,
        generatedAt: nowStr,
        generatedBy: params.generatedBy,
        dataSourceNote,
        requiresOfficialSignoff: def.requiresOfficialSignoff,
        standardSignatoryNotes: def.standardSignatoryNotes,
        kpis: [
          {
            label: "Journal Lines",
            value: String(snapshot.journalLines.length),
          },
          {
            label: "Total Debits",
            value: formatMoney(snapshot.totalDebit, currency),
          },
          {
            label: "Total Credits",
            value: formatMoney(snapshot.totalCredit, currency),
          },
          {
            label: "Balance Status",
            value:
              snapshot.journalLines.length === 0
                ? "Unconfigured"
                : snapshot.isBalanced
                  ? "Balanced"
                  : "Out of Balance",
          },
        ],
        columns: [
          { key: "accountNumber", label: "GL Account" },
          { key: "accountDesc", label: "Account Description" },
          { key: "costCode", label: "Cost Center" },
          { key: "category", label: "Category" },
          { key: "narration", label: "Narration" },
          { key: "debit", label: "Debit", align: "right", isNumeric: true },
          { key: "credit", label: "Credit", align: "right", isNumeric: true },
        ],
        rows: snapshot.journalLines.map((line) => ({
          accountNumber: line.accountNumber,
          accountDesc: line.accountDescription,
          costCode: line.costCenterCode,
          category: line.allocationType.toUpperCase(),
          narration: line.narration,
          debit:
            line.entrySide === "debit"
              ? formatMoney(line.amount, currency)
              : "-",
          credit:
            line.entrySide === "credit"
              ? formatMoney(line.amount, currency)
              : "-",
        })),
        totalsRow: {
          accountNumber: "TOTAL",
          accountDesc: `${snapshot.journalLines.length} Entry Line(s)`,
          costCode: "",
          category: "",
          narration: snapshot.isBalanced ? "Double-Entry Balanced" : "",
          debit: formatMoney(snapshot.totalDebit, currency),
          credit: formatMoney(snapshot.totalCredit, currency),
        },
      };
    }

    // payroll-cost
    const costRowsRaw = [
      {
        component: "Basic Salaries",
        classification: "Direct Compensation",
        employees: String(items.length),
        amount: totalBasic,
      },
      {
        component: "Permanent, Temporary & Other Allowances",
        classification: "Cash Benefits & Allowances",
        employees: String(items.filter((i) => i.allowancesTotal > 0).length),
        amount: totalAllowances,
      },
      {
        component: "Overtime Earnings (Normal & Holiday)",
        classification: "Variable Overtime",
        employees: String(items.filter((i) => i.overtimeAmount > 0).length),
        amount: totalOvertime,
      },
      {
        component: "Employer Pension Contribution (NSSF / PSSSF / ZSSF)",
        classification: "Statutory Employer Burden",
        employees: String(items.filter((i) => i.pensionEmployer > 0).length),
        amount: totalPensionEr,
      },
      {
        component: "Company Provident Fund (Employer Share)",
        classification: "Company Benefit",
        employees: String(items.filter((i) => i.pfEmployer > 0).length),
        amount: totalPfEr,
      },
      {
        component: "Workers Compensation Fund (WCF)",
        classification: "Statutory Employer Levy",
        employees: String(items.filter((i) => i.wcfEmployer > 0).length),
        amount: totalWcf,
      },
      {
        component: "Skills & Development Levy (SDL)",
        classification: "Statutory Employer Levy",
        employees: String(items.filter((i) => i.sdlEmployer > 0).length),
        amount: totalSdl,
      },
    ];

    const columns: ReportColumn[] = [
      { key: "component", label: "Cost Component" },
      { key: "classification", label: "Classification" },
      { key: "employees", label: "Covered Staff", align: "right", isNumeric: true },
      { key: "amount", label: "Amount", align: "right", isNumeric: true },
      { key: "share", label: "% of Total Cost", align: "right", isNumeric: true },
    ];

    const rows = costRowsRaw.map((r) => ({
      component: r.component,
      classification: r.classification,
      employees: r.employees,
      amount: formatMoney(r.amount, currency),
      share: totalCtc > 0 ? `${((r.amount / totalCtc) * 100).toFixed(1)}%` : "0.0%",
    }));

    return {
      id: def.id,
      title: def.title,
      category: def.category,
      subtitle: `${periodLabel} • Total Cost to Company (${deptSuffix})`,
      referenceCode,
      periodLabel,
      generatedAt: nowStr,
      generatedBy: params.generatedBy,
      dataSourceNote,
      requiresOfficialSignoff: def.requiresOfficialSignoff,
      standardSignatoryNotes: def.standardSignatoryNotes,
      kpis: [
        { label: "Total Gross Pay", value: formatMoney(totalGross, currency) },
        {
          label: "Employer Contributions",
          value: formatMoney(totalPensionEr + totalPfEr + totalWcf + totalSdl, currency),
        },
        { label: "Total Cost to Company", value: formatMoney(totalCtc, currency) },
        { label: "Employee Take-Home", value: formatMoney(totalNet, currency) },
      ],
      columns,
      rows,
      totalsRow: {
        component: "TOTAL COST TO COMPANY (CTC)",
        classification: "Gross Pay + Employer Statutory",
        employees: String(items.length),
        amount: formatMoney(totalCtc, currency),
        share: "100.0%",
      },
    };
  }

  // ------------------------------------------------------------------
  // 2. ATTENDANCE & TIME REPORTS
  // ------------------------------------------------------------------
  if (
    def.id === "daily-attendance" ||
    def.id === "monthly-attendance" ||
    def.id === "absence-report" ||
    def.id === "overtime-report"
  ) {
    const empList = filterEmployees(
      params.employees,
      params.departmentFilter,
    );
    const empById = new Map(empList.map((e) => [e.id, e]));
    const empByNumber = new Map(empList.map((e) => [e.employeeNumber, e]));

    if (def.id === "daily-attendance") {
      const targetDate =
        params.attendanceDate || new Date().toISOString().slice(0, 10);
        const [dbLogs, deviceSnap] = await Promise.all([
          fetchAttendanceLogsForRange(params.companyId, targetDate, targetDate).catch(
            () => [],
          ),
          fetchDeviceAttendanceSnapshot(targetDate).catch(() => ({
            ok: false,
            records: [],
            recentScans: [],
          })),
        ]);

      const merged = new Map<
        string,
        {
          empNo: string;
          name: string;
          department: string;
          source: string;
          checkIn: string;
          checkOut: string;
          hoursWorked: number;
          overtime: number;
          status: string;
          note: string;
        }
      >();

      for (const emp of empList) {
        if (emp.status !== "Active") continue;
        merged.set(emp.employeeNumber, {
          empNo: emp.employeeNumber,
          name: `${emp.name} ${emp.surname}`.trim(),
          department: emp.department || "Unassigned",
          source: "Not logged",
          checkIn: "-",
          checkOut: "-",
          hoursWorked: 0,
          overtime: 0,
          status: "Absent",
          note: "",
        });
      }

      for (const dev of deviceSnap.records) {
        const emp = empByNumber.get(dev.employeeNumber);
        if (
          params.departmentFilter !== "ALL" &&
          (emp?.department ?? dev.department).toLowerCase() !==
            params.departmentFilter.toLowerCase()
        ) {
          continue;
        }
        merged.set(dev.employeeNumber, {
          empNo: dev.employeeNumber,
          name: dev.name,
          department: dev.department || emp?.department || "Unassigned",
          source: "RFID Device",
          checkIn: dev.checkIn || "-",
          checkOut: dev.checkOut || "-",
          hoursWorked: dev.hoursWorked,
          overtime: dev.overtime,
          status: dev.status,
          note: dev.note ?? "",
        });
      }

      for (const log of dbLogs) {
        const emp = empById.get(log.employeeId) ?? empByNumber.get(log.employeeNumber);
        if (
          params.departmentFilter !== "ALL" &&
          emp &&
          emp.department.toLowerCase() !== params.departmentFilter.toLowerCase()
        ) {
          continue;
        }
        merged.set(log.employeeNumber, {
          empNo: log.employeeNumber,
          name: emp ? `${emp.name} ${emp.surname}`.trim() : log.employeeNumber,
          department: emp?.department || "Unassigned",
          source: log.source === "rfid" ? "RFID Device" : "Manual Entry",
          checkIn: log.checkIn || "-",
          checkOut: log.checkOut || "-",
          hoursWorked: log.hoursWorked,
          overtime: log.overtime,
          status: log.status,
          note: log.note ?? "",
        });
      }

      const list = Array.from(merged.values()).sort((a, b) =>
        a.empNo.localeCompare(b.empNo),
      );
      const presentCount = list.filter(
        (r) => r.status === "Present" || r.status === "Late" || r.status === "Half Day",
      ).length;
      const absentCount = list.filter((r) => r.status === "Absent").length;
      const lateCount = list.filter((r) => r.status === "Late").length;
      const totalHrs = round2(list.reduce((s, r) => s + r.hoursWorked, 0));

      return {
        id: def.id,
        title: def.title,
        category: def.category,
        subtitle: `Date: ${targetDate} • ${deptSuffix}`,
        referenceCode: buildReferenceCode(
          params.referencePrefix,
          def.id,
          targetDate,
        ),
        periodLabel: targetDate,
        generatedAt: nowStr,
        generatedBy: params.generatedBy,
        dataSourceNote: deviceSnap.ok
          ? "Live RFID Device API + Supabase Attendance Logs"
          : "Supabase Attendance Logs (RFID + Manual)",
        requiresOfficialSignoff: def.requiresOfficialSignoff,
        standardSignatoryNotes: def.standardSignatoryNotes,
        kpis: [
          { label: "Total Roster", value: String(list.length) },
          { label: "Present / On Duty", value: String(presentCount) },
          { label: "Late / Absent", value: `${lateCount} / ${absentCount}` },
          { label: "Hours Logged", value: `${totalHrs.toFixed(1)} hrs` },
        ],
        columns: [
          { key: "empNo", label: "Emp No" },
          { key: "name", label: "Employee" },
          { key: "department", label: "Department" },
          { key: "source", label: "Source" },
          { key: "checkIn", label: "Check In", align: "center" },
          { key: "checkOut", label: "Check Out", align: "center" },
          { key: "hours", label: "Hours", align: "right", isNumeric: true },
          { key: "overtime", label: "Overtime", align: "right", isNumeric: true },
          { key: "status", label: "Status", align: "center" },
        ],
        rows: list.map((r) => ({
          empNo: r.empNo,
          name: r.name,
          department: r.department,
          source: r.source,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          hours: r.hoursWorked.toFixed(2),
          overtime: r.overtime.toFixed(2),
          status: r.status,
        })),
      };
    }

    const fromDate = params.period?.startDate ?? "";
    const toDate = params.period?.endDate ?? "";
    const [rangeLogs, snap, leaveData] = await Promise.all([
      fromDate && toDate
        ? fetchAttendanceLogsForRange(params.companyId, fromDate, toDate).catch(
            () => [],
          )
        : Promise.resolve([]),
      fetchPayrollInputsSnapshot(
        params.companyId,
        params.period?.id ?? null,
      ).catch(() => ({ profiles: [], periodInputs: [] })),
      fetchLeaveWorkspaceData(params.companyId).catch(() => ({
        calendar: {},
        applications: [],
      })),
    ]);

    const inputByEmp = new Map(snap.periodInputs.map((p) => [p.employeeId, p]));

    if (def.id === "monthly-attendance") {
      const logAgg = new Map<
        string,
        { present: number; late: number; absent: number; leave: number; hours: number; ot: number }
      >();
      for (const l of rangeLogs) {
        const cur = logAgg.get(l.employeeId) ?? {
          present: 0,
          late: 0,
          absent: 0,
          leave: 0,
          hours: 0,
          ot: 0,
        };
        if (l.status === "Present" || l.status === "Half Day") cur.present += 1;
        if (l.status === "Late") {
          cur.present += 1;
          cur.late += 1;
        }
        if (l.status === "Absent") cur.absent += 1;
        if (l.status === "Leave") cur.leave += 1;
        cur.hours += l.hoursWorked;
        cur.ot += l.overtime;
        logAgg.set(l.employeeId, cur);
      }

      const rows = empList.map((emp) => {
        const pi = inputByEmp.get(emp.id);
        const agg = logAgg.get(emp.id);
        const daysWorked = pi?.daysWorked || agg?.present || 0;
        const daysLate = pi?.daysLate || agg?.late || 0;
        const daysAbsent = pi?.daysAbsent || agg?.absent || 0;
        const leaveDays = pi?.leaveDays || agg?.leave || 0;
        const regularHours = pi?.regularHours || agg?.hours || 0;
        const otHours =
          (pi ? pi.normalOvertimeHours + pi.holidayOvertimeHours : 0) ||
          agg?.ot ||
          0;
        return {
          empNo: emp.employeeNumber,
          name: `${emp.name} ${emp.surname}`.trim(),
          department: emp.department || "Unassigned",
          source: pi ? (pi.attendanceSource === "integrated" ? "RFID / Sync" : "Manual") : "Logs",
          worked: String(daysWorked),
          late: String(daysLate),
          absent: String(daysAbsent),
          leave: String(leaveDays),
          hours: regularHours.toFixed(1),
          overtime: otHours.toFixed(1),
        };
      });

      const totalRegularHrs = round2(
        rows.reduce((s, r) => s + Number(r.hours), 0),
      );
      const totalOtHrs = round2(
        rows.reduce((s, r) => s + Number(r.overtime), 0),
      );

      return {
        id: def.id,
        title: def.title,
        category: def.category,
        subtitle: `${periodLabel} (${fromDate || "-"} to ${toDate || "-"}) • ${deptSuffix}`,
        referenceCode,
        periodLabel,
        generatedAt: nowStr,
        generatedBy: params.generatedBy,
        dataSourceNote: "Payroll Attendance Inputs & RFID Log Aggregation",
        requiresOfficialSignoff: def.requiresOfficialSignoff,
        standardSignatoryNotes: def.standardSignatoryNotes,
        kpis: [
          { label: "Employees Covered", value: String(rows.length) },
          { label: "Total Regular Hours", value: `${totalRegularHrs.toFixed(1)} hrs` },
          { label: "Total Overtime Hours", value: `${totalOtHrs.toFixed(1)} hrs` },
          { label: "Logged Attendance Days", value: String(rangeLogs.length) },
        ],
        columns: [
          { key: "empNo", label: "Emp No" },
          { key: "name", label: "Employee" },
          { key: "department", label: "Department" },
          { key: "source", label: "Source" },
          { key: "worked", label: "Days Worked", align: "right", isNumeric: true },
          { key: "late", label: "Late", align: "right", isNumeric: true },
          { key: "absent", label: "Absent", align: "right", isNumeric: true },
          { key: "leave", label: "Leave", align: "right", isNumeric: true },
          { key: "hours", label: "Reg. Hrs", align: "right", isNumeric: true },
          { key: "overtime", label: "OT Hrs", align: "right", isNumeric: true },
        ],
        rows,
      };
    }

    if (def.id === "absence-report") {
      const rows: Record<string, string>[] = [];

      for (const app of leaveData.applications) {
        const emp = empById.get(app.employeeId);
        if (!emp) continue;
        if (
          fromDate &&
          toDate &&
          (app.toDate < fromDate || app.fromDate > toDate)
        ) {
          continue;
        }
        rows.push({
          empNo: emp.employeeNumber,
          name: `${emp.name} ${emp.surname}`.trim(),
          department: emp.department || "Unassigned",
          recordType: app.leaveTypeName,
          dates: `${app.fromDate} → ${app.toDate}`,
          days: String(app.days),
          status: app.status,
          reason: app.reason || "-",
        });
      }

      for (const emp of empList) {
        const pi = inputByEmp.get(emp.id);
        if (pi && pi.daysAbsent > 0) {
          rows.push({
            empNo: emp.employeeNumber,
            name: `${emp.name} ${emp.surname}`.trim(),
            department: emp.department || "Unassigned",
            recordType: "Unscheduled Absence",
            dates: `${fromDate || periodLabel} → ${toDate || ""}`,
            days: String(pi.daysAbsent),
            status: "Recorded Absence",
            reason: pi.attendanceNotes || "Logged in payroll input",
          });
        }
      }

      return {
        id: def.id,
        title: def.title,
        category: def.category,
        subtitle: `${periodLabel} • ${deptSuffix}`,
        referenceCode,
        periodLabel,
        generatedAt: nowStr,
        generatedBy: params.generatedBy,
        dataSourceNote: "Leave Applications & Attendance Absence Records",
        requiresOfficialSignoff: def.requiresOfficialSignoff,
        standardSignatoryNotes: def.standardSignatoryNotes,
        kpis: [
          { label: "Total Records", value: String(rows.length) },
          {
            label: "Approved Leave Entries",
            value: String(rows.filter((r) => r.status === "Approved").length),
          },
          {
            label: "Pending Leave Requests",
            value: String(rows.filter((r) => r.status === "Pending").length),
          },
          {
            label: "Total Days Impacted",
            value: String(
              round2(rows.reduce((s, r) => s + Number(r.days || 0), 0)),
            ),
          },
        ],
        columns: [
          { key: "empNo", label: "Emp No" },
          { key: "name", label: "Employee" },
          { key: "department", label: "Department" },
          { key: "recordType", label: "Leave / Absence Type" },
          { key: "dates", label: "Date Range" },
          { key: "days", label: "Days", align: "right", isNumeric: true },
          { key: "status", label: "Status", align: "center" },
          { key: "reason", label: "Notes / Reason" },
        ],
        rows,
      };
    }

    // overtime-report
    const { items, dataSourceNote } = await resolvePeriodPayrollItems({
      companyId: params.companyId,
      period: params.period,
      employees: params.employees,
      departmentFilter: params.departmentFilter,
    });

    const rows = items.map((item) => {
      const att = item.breakdown.attendance;
      return {
        empNo: item.employeeNumber,
        name: item.employeeName,
        department: item.department || "Unassigned",
        hourlyRate: formatMoney(att.hourlyRate, item.currency),
        normalHrs: att.normalOvertimeHours.toFixed(2),
        holidayHrs: att.holidayOvertimeHours.toFixed(2),
        normalPay: formatMoney(att.normalOvertimePay, item.currency),
        holidayPay: formatMoney(att.holidayOvertimePay, item.currency),
        totalOtPay: formatMoney(item.overtimeAmount, item.currency),
      };
    });

    const totalNormalHrs = round2(
      items.reduce((s, i) => s + i.breakdown.attendance.normalOvertimeHours, 0),
    );
    const totalHolidayHrs = round2(
      items.reduce((s, i) => s + i.breakdown.attendance.holidayOvertimeHours, 0),
    );
    const totalNormalPay = round2(
      items.reduce((s, i) => s + i.breakdown.attendance.normalOvertimePay, 0),
    );
    const totalHolidayPay = round2(
      items.reduce((s, i) => s + i.breakdown.attendance.holidayOvertimePay, 0),
    );
    const totalOtPay = round2(
      items.reduce((s, i) => s + i.overtimeAmount, 0),
    );

    return {
      id: def.id,
      title: def.title,
      category: def.category,
      subtitle: `${periodLabel} • ${deptSuffix}`,
      referenceCode,
      periodLabel,
      generatedAt: nowStr,
      generatedBy: params.generatedBy,
      dataSourceNote,
      requiresOfficialSignoff: def.requiresOfficialSignoff,
      standardSignatoryNotes: def.standardSignatoryNotes,
      kpis: [
        { label: "Employees Evaluated", value: String(items.length) },
        { label: "Normal OT Hours", value: `${totalNormalHrs.toFixed(1)} hrs` },
        { label: "Holiday OT Hours", value: `${totalHolidayHrs.toFixed(1)} hrs` },
        { label: "Total Overtime Payout", value: formatMoney(totalOtPay, currency) },
      ],
      columns: [
        { key: "empNo", label: "Emp No" },
        { key: "name", label: "Employee" },
        { key: "department", label: "Department" },
        { key: "hourlyRate", label: "Hourly Rate", align: "right", isNumeric: true },
        { key: "normalHrs", label: "Normal Hrs", align: "right", isNumeric: true },
        { key: "holidayHrs", label: "Holiday Hrs", align: "right", isNumeric: true },
        { key: "normalPay", label: "Normal Pay", align: "right", isNumeric: true },
        { key: "holidayPay", label: "Holiday Pay", align: "right", isNumeric: true },
        { key: "totalOtPay", label: "Total OT Pay", align: "right", isNumeric: true },
      ],
      rows,
      totalsRow: {
        empNo: "TOTAL",
        name: `${items.length} Staff`,
        department: "",
        hourlyRate: "",
        normalHrs: totalNormalHrs.toFixed(2),
        holidayHrs: totalHolidayHrs.toFixed(2),
        normalPay: formatMoney(totalNormalPay, currency),
        holidayPay: formatMoney(totalHolidayPay, currency),
        totalOtPay: formatMoney(totalOtPay, currency),
      },
    };
  }

  // ------------------------------------------------------------------
  // 3. EMPLOYEE DIRECTORY REPORTS
  // ------------------------------------------------------------------
  const filteredEmployees = filterEmployees(
    params.employees,
    params.departmentFilter,
  );

  if (def.id === "employee-register") {
    const totalSalary = round2(
      filteredEmployees.reduce((s, e) => s + Number(e.salary || 0), 0),
    );
    return {
      id: def.id,
      title: def.title,
      category: def.category,
      subtitle: `${deptSuffix} • All Employment Statuses`,
      referenceCode,
      periodLabel: "Current Directory",
      generatedAt: nowStr,
      generatedBy: params.generatedBy,
      dataSourceNote: "Live Employee Directory (Supabase)",
      requiresOfficialSignoff: def.requiresOfficialSignoff,
      standardSignatoryNotes: def.standardSignatoryNotes,
      kpis: [
        { label: "Total Employees", value: String(filteredEmployees.length) },
        {
          label: "Active Staff",
          value: String(
            filteredEmployees.filter((e) => e.status === "Active").length,
          ),
        },
        {
          label: "Departments",
          value: String(
            new Set(filteredEmployees.map((e) => e.department).filter(Boolean))
              .size,
          ),
        },
        { label: "Total Basic Salary", value: formatMoney(totalSalary, currency) },
      ],
      columns: [
        { key: "empNo", label: "Emp No" },
        { key: "name", label: "Full Name" },
        { key: "gender", label: "Gender" },
        { key: "department", label: "Department" },
        { key: "jobTitle", label: "Job Title" },
        { key: "type", label: "Type" },
        { key: "hireDate", label: "Hire Date" },
        { key: "tin", label: "TIN Number" },
        { key: "salary", label: "Basic Salary", align: "right", isNumeric: true },
        { key: "status", label: "Status", align: "center" },
      ],
      rows: filteredEmployees.map((e) => ({
        empNo: e.employeeNumber,
        name: `${e.name} ${e.surname}`.trim(),
        gender: e.gender,
        department: e.department || "Unassigned",
        jobTitle: e.jobTitle || "-",
        type: e.employmentType,
        hireDate: e.employmentDate || "-",
        tin: e.tinNumber || "-",
        salary: formatMoney(e.salary, e.currency || currency),
        status: e.status,
      })),
      totalsRow: {
        empNo: "TOTAL",
        name: `${filteredEmployees.length} Employee(s)`,
        gender: "",
        department: "",
        jobTitle: "",
        type: "",
        hireDate: "",
        tin: "",
        salary: formatMoney(totalSalary, currency),
        status: "",
      },
    };
  }

  // active-employees
  const activeOnly = filteredEmployees.filter((e) => e.status === "Active");
  const totalActiveSalary = round2(
    activeOnly.reduce((s, e) => s + Number(e.salary || 0), 0),
  );

  return {
    id: def.id,
    title: def.title,
    category: def.category,
    subtitle: `${deptSuffix} • Active Employees Only`,
    referenceCode,
    periodLabel: "Current Active Workforce",
    generatedAt: nowStr,
    generatedBy: params.generatedBy,
    dataSourceNote: "Live Active Employee Roster (Supabase)",
    requiresOfficialSignoff: def.requiresOfficialSignoff,
    standardSignatoryNotes: def.standardSignatoryNotes,
    kpis: [
      { label: "Active Staff", value: String(activeOnly.length) },
      {
        label: "Departments",
        value: String(
          new Set(activeOnly.map((e) => e.department).filter(Boolean)).size,
        ),
      },
      {
        label: "Overtime Eligible",
        value: String(activeOnly.filter((e) => e.paidOvertime).length),
      },
      {
        label: "Monthly Basic Roll",
        value: formatMoney(totalActiveSalary, currency),
      },
    ],
    columns: [
      { key: "empNo", label: "Emp No" },
      { key: "name", label: "Full Name" },
      { key: "department", label: "Department" },
      { key: "costCode", label: "Cost Code" },
      { key: "jobTitle", label: "Job Title" },
      { key: "type", label: "Employment Type" },
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone" },
      { key: "salary", label: "Basic Salary", align: "right", isNumeric: true },
    ],
    rows: activeOnly.map((e) => ({
      empNo: e.employeeNumber,
      name: `${e.name} ${e.surname}`.trim(),
      department: e.department || "Unassigned",
      costCode: e.costCode || "-",
      jobTitle: e.jobTitle || "-",
      type: e.employmentType,
      email: e.email || "-",
      phone: e.phone || "-",
      salary: formatMoney(e.salary, e.currency || currency),
    })),
    totalsRow: {
      empNo: "TOTAL",
      name: `${activeOnly.length} Active Staff`,
      department: "",
      costCode: "",
      jobTitle: "",
      type: "",
      email: "",
      phone: "",
      salary: formatMoney(totalActiveSalary, currency),
    },
  };
}
