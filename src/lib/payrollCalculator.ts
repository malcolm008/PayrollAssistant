import { defaultBands } from "../data/taxBand";
import type { TimeSettings } from "../hooks/useTimeSettings";
import type { PayrollVariable } from "../services/payrollVariables";
import type { CompanyBankAccount } from "../services/financeSetup";
import type { AdvanceRecord } from "../types/advance";
import type { Employee } from "../types/employees";
import type { SalaryIncrementBatch } from "../types/increment";
import type { CalendarDay } from "../types/leave";
import type { LoanRecord } from "../types/loan";
import type { PaymentMethod } from "../types/paymentMethod";
import type { PaymentVariable } from "../types/paymentVariables";
import type {
  CalculatedLineItem,
  CalculatedPayrollEmployee,
  CompanyStatutorySettings,
  PayrollTotalsSummary,
} from "../types/payrollCalculation";
import type {
  EmployeePayrollProfile,
  EmployeePeriodPayrollInput,
} from "../types/payrollInput";
import type { PayrollPeriod } from "../types/payrollPeriod";
import type { PayrollRegistrationRecord } from "../types/payrollRegistration";
import type { TaxBand } from "../types/taxBand";

export function formatMoney(value: number, currency = "TZS") {
  try {
    return new Intl.NumberFormat("en-TZ", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value || 0);
  } catch {
    return `${currency} ${Math.round(value || 0).toLocaleString()}`;
  }
}

export function round2(value: number): number {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

/**
 * Progressive bracket PAYE calculation using the resolved TaxBand schedule.
 */
export function calculatePayeFromBands(
  chargeableIncome: number,
  bands: TaxBand[],
): { tax: number; bandPercent: number } {
  const income = Math.max(0, round2(chargeableIncome));
  if (income <= 0) return { tax: 0, bandPercent: 0 };

  const active = (bands.length > 0 ? bands : defaultBands)
    .filter(
      (b) => b.min > 0 || b.max > 0 || b.percent > 0 || b.addAmount > 0,
    )
    .sort((a, b) => a.min - b.min);

  const schedule = active.length > 0 ? active : defaultBands;

  let matched = schedule[schedule.length - 1];
  for (const band of schedule) {
    if (income >= band.min && (band.max <= 0 || income <= band.max)) {
      matched = band;
      break;
    }
  }

  const tax = Math.max(
    0,
    round2(matched.addAmount + Math.max(0, income - matched.min) * (matched.percent / 100)),
  );

  return { tax, bandPercent: matched.percent };
}

/**
 * Resolve the denominator days per month based on company Time Settings & Leave Calendar.
 */
export function resolvePeriodBasisDays(
  period: PayrollPeriod,
  timeSettings: TimeSettings,
  leaveCalendar: Record<string, CalendarDay[]>,
): number {
  if (timeSettings.daysBasis === "fixed") {
    return Math.max(1, Number(timeSettings.fixedDaysPerMonth || 26));
  }

  const periodMonth = period.startDate.slice(0, 7);
  const [yearNum, monthNum] = periodMonth.split("-").map(Number);

  if (timeSettings.daysBasis === "calendar") {
    if (yearNum && monthNum) {
      return new Date(yearNum, monthNum, 0).getDate();
    }
    return 30;
  }

  // "working" basis: prefer saved leave calendar month, else compute from Time Settings
  const savedMonth = leaveCalendar[periodMonth];
  if (Array.isArray(savedMonth) && savedMonth.length > 0) {
    const workingCount = savedMonth.filter((d) => d.status === "working").length;
    return Math.max(1, workingCount);
  }

  if (yearNum && monthNum) {
    const totalDays = new Date(yearNum, monthNum, 0).getDate();
    const workingWeekdays = new Set(
      Array.isArray(timeSettings.workingDays)
        ? timeSettings.workingDays
        : [1, 2, 3, 4, 5],
    );
    const holidays = Array.isArray(timeSettings.holidays)
      ? timeSettings.holidays
      : [];

    let working = 0;
    for (let day = 1; day <= totalDays; day++) {
      const d = new Date(yearNum, monthNum - 1, day);
      const mm = String(monthNum).padStart(2, "0");
      const dd = String(day).padStart(2, "0");
      const iso = `${yearNum}-${mm}-${dd}`;
      const mmdd = `${mm}-${dd}`;
      const isHoliday = holidays.some((h) => {
        const hd = String(h.date ?? "").trim().slice(0, 10);
        return hd === iso || (Boolean(h.repeatsYearly) && hd.slice(5) === mmdd);
      });
      if (!isHoliday && workingWeekdays.has(d.getDay())) {
        working++;
      }
    }
    return Math.max(1, working);
  }

  return 22;
}

function resolvePensionRates(
  scheme: string,
  statutory: CompanyStatutorySettings,
): { empPercent: number; erPercent: number } {
  switch (scheme.trim().toUpperCase()) {
    case "NSSF":
      return {
        empPercent: statutory.nssfEmployeePercent,
        erPercent: statutory.nssfEmployerPercent,
      };
    case "PSSSF":
      return {
        empPercent: statutory.psssfEmployeePercent,
        erPercent: statutory.psssfEmployerPercent,
      };
    case "ZSSF":
      return {
        empPercent: statutory.zssfEmployeePercent,
        erPercent: statutory.zssfEmployerPercent,
      };
    default:
      return {
        empPercent: statutory.otherEmployeePercent,
        erPercent: statutory.otherEmployerPercent,
      };
  }
}

export interface CalculatePeriodPayrollInput {
  period: PayrollPeriod;
  registrations: PayrollRegistrationRecord[];
  employees: Employee[];
  profiles: EmployeePayrollProfile[];
  periodInputs: EmployeePeriodPayrollInput[];
  fallbackInputs: EmployeePeriodPayrollInput[];
  paymentVariables: PaymentVariable[];
  deductionVariables: PayrollVariable[];
  taxBands: TaxBand[];
  taxSource: "period" | "general" | "default";
  timeSettings: TimeSettings;
  leaveCalendar: Record<string, CalendarDay[]>;
  statutory: CompanyStatutorySettings;
  advances: AdvanceRecord[];
  loans?: LoanRecord[];
  incrementBatches: SalaryIncrementBatch[];
  paymentMethods: PaymentMethod[];
  bankAccounts: CompanyBankAccount[];
}

export function calculatePeriodPayroll(input: CalculatePeriodPayrollInput): {
  items: CalculatedPayrollEmployee[];
  totals: PayrollTotalsSummary;
} {
  const {
    period,
    registrations,
    employees,
    profiles,
    periodInputs,
    fallbackInputs,
    paymentVariables,
    deductionVariables,
    taxBands,
    taxSource,
    timeSettings,
    leaveCalendar,
    statutory,
    advances,
    incrementBatches,
    paymentMethods,
    bankAccounts,
  } = input;

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const profileMap = new Map(profiles.map((p) => [p.employeeId, p]));
  const periodInputMap = new Map(periodInputs.map((i) => [i.employeeId, i]));
  const fallbackInputMap = new Map(fallbackInputs.map((i) => [i.employeeId, i]));
  const payVarMap = new Map(paymentVariables.map((v) => [v.id, v]));
  const dedVarMap = new Map(deductionVariables.map((v) => [v.id, v]));
  const payMethodMap = new Map(paymentMethods.map((m) => [m.id, m]));
  const bankMap = new Map(bankAccounts.map((b) => [b.id, b]));

  const periodMonth = period.startDate.slice(0, 7);
  const basisDays = resolvePeriodBasisDays(period, timeSettings, leaveCalendar);
  const standardHoursPerDay = Math.max(
    1,
    Number(timeSettings.standardHoursPerDay || 8),
  );

  const items: CalculatedPayrollEmployee[] = [];

  for (const reg of registrations) {
    const emp = empMap.get(reg.employeeId);
    if (!emp) continue;

    const profile = profileMap.get(emp.id) ?? null;
    const pInput =
      periodInputMap.get(emp.id) ?? fallbackInputMap.get(emp.id) ?? null;

    const basicSalary = round2(
      profile ? profile.basicSalary : Number(emp.salary || 0),
    );
    const currency = profile?.currency || emp.currency || "TZS";

    // 1. Attendance & Overtime
    const dailyRate = basisDays > 0 ? basicSalary / basisDays : 0;
    const hourlyRate = dailyRate / standardHoursPerDay;
    const paidOvertime = profile ? profile.paidOvertime : emp.paidOvertime;

    const rawNormalOT = Math.max(0, Number(pInput?.normalOvertimeHours || 0));
    const rawHolidayOT = Math.max(0, Number(pInput?.holidayOvertimeHours || 0));
    let billableHolidayOT = 0;
    let billableNormalOT = 0;

    if (paidOvertime && timeSettings.overtimeEnabled) {
      const cap = Number(timeSettings.overtimeMonthlyCapHours || 0);
      if (cap > 0) {
        billableHolidayOT = Math.min(rawHolidayOT, cap);
        billableNormalOT = Math.min(
          rawNormalOT,
          Math.max(0, cap - billableHolidayOT),
        );
      } else {
        billableHolidayOT = rawHolidayOT;
        billableNormalOT = rawNormalOT;
      }
    }

    const normalOvertimePay = round2(
      billableNormalOT * hourlyRate * Number(timeSettings.overtimeRateWorkday || 1.5),
    );
    const holidayOvertimePay = round2(
      billableHolidayOT * hourlyRate * Number(timeSettings.overtimeRateHoliday || 2),
    );
    const overtimeAmount = round2(normalOvertimePay + holidayOvertimePay);

    // 2. Payment Variables by Category & Tax/Pension Treatment
    const permanentEarnings: CalculatedLineItem[] = [];
    let permanentTotal = 0;
    for (const [varId, rawAmt] of Object.entries(profile?.permanentValues ?? {})) {
      const amt = round2(Number(rawAmt || 0));
      if (amt <= 0) continue;
      const pv = payVarMap.get(varId);
      if (pv && pv.category !== "Permanent") continue;
      permanentEarnings.push({
        id: varId,
        label: pv?.name ?? "Permanent Allowance",
        amount: amt,
        category: "Permanent",
      });
      permanentTotal = round2(permanentTotal + amt);
    }

    const temporaryEarnings: CalculatedLineItem[] = [];
    let temporaryTotal = 0;
    for (const [varId, rawAmt] of Object.entries(pInput?.temporaryValues ?? {})) {
      const amt = round2(Number(rawAmt || 0));
      if (amt <= 0) continue;
      const pv = payVarMap.get(varId);
      if (pv && pv.category !== "Temporary") continue;
      temporaryEarnings.push({
        id: varId,
        label: pv?.name ?? "Temporary Payment",
        amount: amt,
        category: "Temporary",
      });
      temporaryTotal = round2(temporaryTotal + amt);
    }

    const otherTemporaryEarnings: CalculatedLineItem[] = [];
    let otherTaxableNoPension = 0;
    let otherPensionNonTaxable = 0;
    let otherNonTaxableNoPension = 0;
    for (const [varId, rawAmt] of Object.entries(
      pInput?.otherTemporaryValues ?? {},
    )) {
      const amt = round2(Number(rawAmt || 0));
      if (amt <= 0) continue;
      const pv = payVarMap.get(varId);
      const treatment = pv?.treatment ?? "taxable_no_pension";
      otherTemporaryEarnings.push({
        id: varId,
        label: pv?.name ?? "Other Temporary Payment",
        amount: amt,
        category: "Other Temporary",
        treatment,
      });

      if (treatment === "taxable_no_pension") {
        otherTaxableNoPension = round2(otherTaxableNoPension + amt);
      } else if (treatment === "pension_non_taxable") {
        otherPensionNonTaxable = round2(otherPensionNonTaxable + amt);
      } else {
        otherNonTaxableNoPension = round2(otherNonTaxableNoPension + amt);
      }
    }

    const allowancesTotal = round2(
      permanentTotal +
        temporaryTotal +
        otherTaxableNoPension +
        otherPensionNonTaxable +
        otherNonTaxableNoPension,
    );

    const grossPay = round2(basicSalary + allowancesTotal + overtimeAmount);

    // 3. Pensionable & Statutory Pension
    const pensionablePay = round2(
      basicSalary + permanentTotal + temporaryTotal + otherPensionNonTaxable,
    );

    let pensionEmployee = 0;
    let pensionEmployer = 0;
    const pensionScheme = profile?.pensionMember
      ? profile.pensionScheme || "Other"
      : "";

    if (profile?.pensionMember) {
      const { empPercent, erPercent } = resolvePensionRates(
        pensionScheme,
        statutory,
      );
      const base =
        statutory.pensionBasis === "basic_salary"
          ? basicSalary
          : pensionablePay;
      pensionEmployee = round2(base * (empPercent / 100));
      pensionEmployer = round2(base * (erPercent / 100));
    }

    // 4. Company Provident Fund
    const pfEmployee = profile?.pfMember
      ? round2(basicSalary * (Number(profile.pfEmployeePercent || 0) / 100))
      : 0;
    const pfEmployer = profile?.pfMember
      ? round2(basicSalary * (Number(profile.pfEmployerPercent || 0) / 100))
      : 0;

    // 5. Taxable Income & PAYE
    const taxableGross = round2(
      basicSalary +
        permanentTotal +
        temporaryTotal +
        otherTaxableNoPension +
        overtimeAmount,
    );
    const pfTaxRelief = statutory.pfDeductibleFromTax ? pfEmployee : 0;
    const chargeableIncome = Math.max(
      0,
      round2(taxableGross - pensionEmployee - pfTaxRelief),
    );
    const { tax: paye, bandPercent } = calculatePayeFromBands(
      chargeableIncome,
      taxBands,
    );

    // 6. Trade Union Dues
    const tradeUnionDues = profile?.tradeUnionMember
      ? round2(
          basicSalary * (statutory.tradeUnionPercent / 100) +
            statutory.tradeUnionFixed,
        )
      : 0;

    // 7. Deductions, Bills & Advances from Payroll Input
    const collectDedItems = (
      sourceMap: Record<string, number> | undefined,
      fallbackLabel: string,
    ): { items: CalculatedLineItem[]; total: number } => {
      const list: CalculatedLineItem[] = [];
      let total = 0;
      for (const [id, rawAmt] of Object.entries(sourceMap ?? {})) {
        const amt = round2(Number(rawAmt || 0));
        if (amt <= 0) continue;
        const dv = dedVarMap.get(id);
        list.push({
          id,
          label: dv?.name ?? fallbackLabel,
          amount: amt,
          category: dv?.category,
        });
        total = round2(total + amt);
      }
      return { items: list, total };
    };

    const dedRes = collectDedItems(pInput?.deductionValues, "Deduction");
    const billRes = collectDedItems(pInput?.billValues, "Bill");
    const advRes = collectDedItems(pInput?.advanceValues, "Advance");

    // 8. Collect Scheduled Advance Ledger Candidates
    const advanceCandidates: CalculatedLineItem[] = [];
    if (statutory.includeAdvanceLedger) {
      const fullNameLower = `${emp.name} ${emp.surname}`.trim().toLowerCase();
      for (const adv of advances) {
        if (
          !["Approved", "Paid", "Partially Recovered"].includes(adv.status) ||
          !["Payroll Deduction", "Both"].includes(adv.repaymentMethod)
        ) {
          continue;
        }
        const matchesEmp =
          (emp.employeeNumber &&
            adv.employeeNumber.toLowerCase() ===
              emp.employeeNumber.toLowerCase()) ||
          adv.employeeName.toLowerCase() === fullNameLower;
        if (!matchesEmp) continue;

        if (adv.firstDeductionMonth && adv.firstDeductionMonth > periodMonth) {
          continue;
        }
        if (adv.repayments.some((r) => r.payrollPeriodId === period.id)) {
          continue;
        }

        const remaining = round2(adv.amount - adv.recovered);
        if (remaining <= 0) continue;

        const installment = round2(
          Math.min(Number(adv.installmentAmount || remaining), remaining),
        );
        if (installment <= 0) continue;

        advanceCandidates.push({
          id: adv.id,
          label: `${adv.type} (${adv.advanceCode})`,
          amount: installment,
          reference: adv.advanceCode,
        });
      }
    }

    // 8b. Collect Scheduled Active Loan Candidates (Government / HESLB -> 3rd-Party -> In-House)
    const loanCandidates: CalculatedLineItem[] = [];
    const periodLoans = input.loans ?? [];
    const includeLoans = statutory.includeLoanLedger ?? true;
    if (includeLoans && periodLoans.length > 0) {
      const categoryPriority = { government: 0, third_party: 1, in_house: 2 };
      const sortedLoans = [...periodLoans].sort(
        (a, b) =>
          (categoryPriority[a.loanCategory] ?? 2) -
          (categoryPriority[b.loanCategory] ?? 2),
      );
      const fullNameLower = `${emp.name} ${emp.surname}`.trim().toLowerCase();

      for (const loan of sortedLoans) {
        if (
          !["Approved", "Active", "Partially Repaid"].includes(loan.status) ||
          !["Payroll Deduction", "Both"].includes(loan.repaymentMethod)
        ) {
          continue;
        }
        const matchesEmp =
          (loan.employeeId && loan.employeeId === emp.id) ||
          (emp.employeeNumber &&
            loan.employeeNumber.toLowerCase() ===
              emp.employeeNumber.toLowerCase()) ||
          loan.employeeName.toLowerCase() === fullNameLower;
        if (!matchesEmp) continue;

        if (loan.firstDeductionMonth && loan.firstDeductionMonth > periodMonth) {
          continue;
        }
        if (loan.repayments.some((r) => r.payrollPeriodId === period.id)) {
          continue;
        }

        const remaining = round2(loan.totalRepayable - loan.recoveredAmount);
        if (remaining <= 0) continue;

        const planned =
          loan.deductionMode === "percent_basic"
            ? round2(basicSalary * (Number(loan.deductionPercent || 0) / 100))
            : loan.deductionMode === "percent_gross"
              ? round2(grossPay * (Number(loan.deductionPercent || 0) / 100))
              : round2(Number(loan.monthlyDeduction || 0));

        const installment = round2(Math.min(planned, remaining));
        if (installment <= 0) continue;

        loanCandidates.push({
          id: loan.id,
          label: `${loan.loanTypeName}${loan.lenderName ? ` — ${loan.lenderName}` : ""} (${loan.loanCode})`,
          amount: installment,
          category: loan.loanCategory,
          reference: loan.loanCode,
        });
      }
    }

    // 8c. Apply optional Net Pay Protection in priority order (Statutory Taxes first -> Gov Loans -> Other Loans -> Advances)
    const mandatoryAndInputDeductions = round2(
      paye +
        pensionEmployee +
        pfEmployee +
        tradeUnionDues +
        dedRes.total +
        billRes.total +
        advRes.total,
    );

    const requestedLedgerTotal = round2(
      loanCandidates.reduce((s, c) => s + c.amount, 0) +
        advanceCandidates.reduce((s, c) => s + c.amount, 0),
    );

    const loanLedgerItems: CalculatedLineItem[] = [];
    const advanceLedgerItems: CalculatedLineItem[] = [];
    let loanLedger = 0;
    let advanceLedger = 0;

    if (statutory.protectNetPay ?? true) {
      let availableForLedgers = Math.max(
        0,
        round2(grossPay - mandatoryAndInputDeductions),
      );

      for (const lc of loanCandidates) {
        if (availableForLedgers <= 0) break;
        const applied = round2(Math.min(lc.amount, availableForLedgers));
        if (applied <= 0) continue;
        loanLedgerItems.push({ ...lc, amount: applied });
        loanLedger = round2(loanLedger + applied);
        availableForLedgers = round2(availableForLedgers - applied);
      }

      for (const ac of advanceCandidates) {
        if (availableForLedgers <= 0) break;
        const applied = round2(Math.min(ac.amount, availableForLedgers));
        if (applied <= 0) continue;
        advanceLedgerItems.push({ ...ac, amount: applied });
        advanceLedger = round2(advanceLedger + applied);
        availableForLedgers = round2(availableForLedgers - applied);
      }
    } else {
      loanLedgerItems.push(...loanCandidates);
      advanceLedgerItems.push(...advanceCandidates);
      loanLedger = round2(loanCandidates.reduce((s, c) => s + c.amount, 0));
      advanceLedger = round2(advanceCandidates.reduce((s, c) => s + c.amount, 0));
    }

    const appliedLedgerTotal = round2(loanLedger + advanceLedger);
    const deferredLedgerAmount = Math.max(
      0,
      round2(requestedLedgerTotal - appliedLedgerTotal),
    );

    // 9. Totals & Net Pay
    const totalDeductions = round2(
      mandatoryAndInputDeductions + advanceLedger + loanLedger,
    );
    const netPay = round2(grossPay - totalDeductions);

    // 10. Employer Contributions
    const wcfEmployer = round2(grossPay * (statutory.wcfEmployerPercent / 100));
    const sdlEmployer = emp.sdlExemption
      ? 0
      : round2(grossPay * (statutory.sdlEmployerPercent / 100));
    const totalEmployerCost = round2(
      grossPay + pensionEmployer + pfEmployer + wcfEmployer + sdlEmployer,
    );

    // 11. Increment context
    let appliedBatchId: string | undefined;
    let appliedEffectiveDate: string | undefined;
    let appliedIncreaseAmount: number | undefined;
    let hasPendingIncrement = false;

    for (const batch of incrementBatches) {
      const item = batch.items.find((it) => it.employeeId === emp.id);
      if (!item) continue;
      if (batch.status === "Pending") {
        hasPendingIncrement = true;
      } else if (
        batch.status === "Applied" &&
        !appliedBatchId &&
        batch.effectiveDate <= period.endDate
      ) {
        appliedBatchId = batch.id;
        appliedEffectiveDate = batch.effectiveDate;
        appliedIncreaseAmount = item.increaseAmount;
      }
    }

    const paymentMethod = profile?.paymentMethodId
      ? payMethodMap.get(profile.paymentMethodId)
      : undefined;
    const bankAccount = profile?.companyBankAccountId
      ? bankMap.get(profile.companyBankAccountId)
      : undefined;

    items.push({
      employeeId: emp.id,
      employeeNumber: emp.employeeNumber,
      employeeName: `${emp.name} ${emp.surname}`.trim(),
      department: emp.department || "Unassigned",
      jobTitle: emp.jobTitle || "",
      costCode: emp.costCode || "",
      currency,
      paymentStatus: profile?.paymentStatus ?? "Active",
      registrationStatus: reg.status,
      sdlExemption: emp.sdlExemption,

      basicSalary,
      permanentTotal,
      temporaryTotal,
      otherTaxableNoPension,
      otherPensionNonTaxable,
      otherNonTaxableNoPension,
      allowancesTotal,
      overtimeAmount,
      grossPay,

      taxableGross,
      pensionablePay,
      chargeableIncome,

      paye,
      pensionScheme,
      pensionEmployee,
      pfEmployee,
      tradeUnionDues,
      deductionsInput: dedRes.total,
      billsInput: billRes.total,
      advancesInput: advRes.total,
      advanceLedger,
      loanLedger,
      totalDeductions,

      netPay,

      pensionEmployer,
      pfEmployer,
      wcfEmployer,
      sdlEmployer,
      totalEmployerCost,

      hasMissingProfile: profile === null,
      hasNegativeNet: netPay < 0,

      breakdown: {
        permanentEarnings,
        temporaryEarnings,
        otherTemporaryEarnings,
        deductionItems: dedRes.items,
        billItems: billRes.items,
        advanceInputItems: advRes.items,
        advanceLedgerItems,
        loanLedgerItems,
        attendance: {
          daysBasis: timeSettings.daysBasis,
          basisDays,
          standardHoursPerDay,
          hourlyRate: round2(hourlyRate),
          daysWorked: Number(pInput?.daysWorked || 0),
          daysAbsent: Number(pInput?.daysAbsent || 0),
          daysLate: Number(pInput?.daysLate || 0),
          leaveDays: Number(pInput?.leaveDays || 0),
          regularHours: Number(pInput?.regularHours || 0),
          normalOvertimeHours: rawNormalOT,
          holidayOvertimeHours: rawHolidayOT,
          billableNormalOvertimeHours: billableNormalOT,
          billableHolidayOvertimeHours: billableHolidayOT,
          normalOvertimePay,
          holidayOvertimePay,
        },
        tax: {
          taxableGross,
          pensionTaxRelief: pensionEmployee,
          pfTaxRelief,
          chargeableIncome,
          bandPercent,
          taxSource,
        },
        increment: {
          appliedBatchId,
          appliedEffectiveDate,
          appliedIncreaseAmount,
          hasPendingIncrement,
        },
        banking: {
          paymentMethodName: paymentMethod?.name,
          bankName: bankAccount
            ? `${bankAccount.bankName} — ${bankAccount.accountName}`
            : undefined,
          accountType: profile?.accountType,
          bankAccountNumber: profile?.bankAccountNumber || undefined,
        },
        netPayProtection: {
          applied: deferredLedgerAmount > 0,
          requestedLedgerTotal,
          appliedLedgerTotal,
          deferredAmount: deferredLedgerAmount,
        },
      },
    });
  }

  items.sort((a, b) => a.employeeName.localeCompare(b.employeeName));

  const totals = summarizePayrollItems(items);
  return { items, totals };
}

export function summarizePayrollItems(
  items: CalculatedPayrollEmployee[],
): PayrollTotalsSummary {
  const totals: PayrollTotalsSummary = {
    employeeCount: items.length,
    totalBasicSalary: 0,
    totalAllowances: 0,
    totalOvertime: 0,
    totalGrossPay: 0,
    totalPaye: 0,
    totalPensionEmployee: 0,
    totalPfEmployee: 0,
    totalOtherDeductions: 0,
    totalDeductions: 0,
    totalNetPay: 0,
    totalEmployerPension: 0,
    totalEmployerPf: 0,
    totalEmployerWcf: 0,
    totalEmployerSdl: 0,
    totalEmployerCost: 0,
    onHoldCount: 0,
    negativeNetCount: 0,
    pendingIncrementCount: 0,
  };

  for (const item of items) {
    totals.totalBasicSalary = round2(totals.totalBasicSalary + item.basicSalary);
    totals.totalAllowances = round2(totals.totalAllowances + item.allowancesTotal);
    totals.totalOvertime = round2(totals.totalOvertime + item.overtimeAmount);
    totals.totalGrossPay = round2(totals.totalGrossPay + item.grossPay);
    totals.totalPaye = round2(totals.totalPaye + item.paye);
    totals.totalPensionEmployee = round2(
      totals.totalPensionEmployee + item.pensionEmployee,
    );
    totals.totalPfEmployee = round2(totals.totalPfEmployee + item.pfEmployee);
    totals.totalOtherDeductions = round2(
      totals.totalOtherDeductions +
        item.tradeUnionDues +
        item.deductionsInput +
        item.billsInput +
        item.advancesInput +
        item.advanceLedger +
        (item.loanLedger ?? 0),
    );
    totals.totalDeductions = round2(totals.totalDeductions + item.totalDeductions);
    totals.totalNetPay = round2(totals.totalNetPay + item.netPay);
    totals.totalEmployerPension = round2(
      totals.totalEmployerPension + item.pensionEmployer,
    );
    totals.totalEmployerPf = round2(totals.totalEmployerPf + item.pfEmployer);
    totals.totalEmployerWcf = round2(totals.totalEmployerWcf + item.wcfEmployer);
    totals.totalEmployerSdl = round2(totals.totalEmployerSdl + item.sdlEmployer);
    totals.totalEmployerCost = round2(
      totals.totalEmployerCost + item.totalEmployerCost,
    );
    if (item.paymentStatus !== "Active") totals.onHoldCount++;
    if (item.hasNegativeNet) totals.negativeNetCount++;
    if (item.breakdown.increment.hasPendingIncrement) totals.pendingIncrementCount++;
  }

  return totals;
}
