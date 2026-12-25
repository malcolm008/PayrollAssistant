import { round2 } from "./payrollCalculator";
import type {
  AccountAllocation,
  AllocationType,
} from "../types/accountAllocation";
import type { CostCenter } from "../types/costCenter";
import type { Employee } from "../types/employees";
import type { GLAccount } from "../types/glAccount";
import type {
  CostCenterBreakdownRow,
  PayrollAccountingSnapshot,
  PayrollJournalLine,
  UnmappedAllocationIssue,
} from "../types/glJournal";
import type { CalculatedPayrollEmployee } from "../types/payrollCalculation";

const ALLOCATION_LABELS: Record<AllocationType, string> = {
  salary: "Basic Salaries & Overtime",
  allowance: "Allowances & Cash Benefits",
  deduction: "Statutory & Input Deductions",
  advance: "Salary Advances Recovery",
  loan: "Employee Loan Recoveries",
  other: "Employer Statutory Costs (Pension/PF/WCF/SDL)",
};

export function buildPayrollAccountingSnapshot(params: {
  items: CalculatedPayrollEmployee[];
  employees?: Employee[];
  costCenters: CostCenter[];
  glAccounts: GLAccount[];
  allocations: AccountAllocation[];
  periodName?: string;
}): PayrollAccountingSnapshot {
  const { items, employees = [], costCenters, glAccounts, allocations, periodName } = params;

  const empCostCodeById = new Map(
    employees.map((e) => [e.id, e.costCode?.trim() || ""]),
  );

  const ccByCode = new Map<string, CostCenter>();
  const ccByName = new Map<string, CostCenter>();
  for (const cc of costCenters) {
    if (cc.code.trim()) ccByCode.set(cc.code.trim().toLowerCase(), cc);
    if (cc.name.trim()) ccByName.set(cc.name.trim().toLowerCase(), cc);
  }

  const glMap = new Map(glAccounts.map((a) => [a.id, a]));
  const activeAllocations = allocations.filter((a) => a.active);

  // 1. Group Payroll Costs by Cost Center
  const ccGroups = new Map<string, CostCenterBreakdownRow>();
  let unassignedEmployeeCount = 0;

  // Also track allocation-type totals per resolved Cost Center (or unmapped key)
  const componentTotals = new Map<
    string,
    {
      cc: CostCenter | null;
      costCode: string;
      amounts: Record<AllocationType, number>;
    }
  >();

  for (const item of items) {
    const rawCode = (
      item.costCode?.trim() ||
      empCostCodeById.get(item.employeeId) ||
      ""
    ).trim();

    const matchedCc = rawCode
      ? ccByCode.get(rawCode.toLowerCase()) ??
        ccByName.get(rawCode.toLowerCase()) ??
        null
      : ccByName.get((item.department || "").trim().toLowerCase()) ?? null;

    if (!matchedCc) {
      unassignedEmployeeCount += 1;
    }

    const groupKey = matchedCc
      ? `cc:${matchedCc.id}`
      : `raw:${rawCode || "unassigned"}`;

    const existing = ccGroups.get(groupKey) ?? {
      costCenterId: matchedCc?.id ?? null,
      costCode: matchedCc?.code ?? (rawCode || "UNASSIGNED"),
      costCenterName:
        matchedCc?.name ??
        (rawCode ? `${rawCode} (Not in Cost Centers)` : "Unassigned Cost Center"),
      isConfiguredCostCenter: Boolean(matchedCc),
      employeeCount: 0,
      basicSalary: 0,
      allowancesAndOvertime: 0,
      grossPay: 0,
      paye: 0,
      pensionAndPfEmp: 0,
      loansAndAdvances: 0,
      otherDeductions: 0,
      totalDeductions: 0,
      netPay: 0,
      employerStatutory: 0,
      totalCostToCompany: 0,
    };

    const empStat = round2(
      item.pensionEmployer +
        item.pfEmployer +
        item.wcfEmployer +
        item.sdlEmployer,
    );
    const loansAndAdv = round2(
      item.advancesInput + item.advanceLedger + (item.loanLedger ?? 0),
    );
    const otherDed = round2(
      item.tradeUnionDues + item.deductionsInput + item.billsInput,
    );

    existing.employeeCount += 1;
    existing.basicSalary = round2(existing.basicSalary + item.basicSalary);
    existing.allowancesAndOvertime = round2(
      existing.allowancesAndOvertime + item.allowancesTotal + item.overtimeAmount,
    );
    existing.grossPay = round2(existing.grossPay + item.grossPay);
    existing.paye = round2(existing.paye + item.paye);
    existing.pensionAndPfEmp = round2(
      existing.pensionAndPfEmp + item.pensionEmployee + item.pfEmployee,
    );
    existing.loansAndAdvances = round2(
      existing.loansAndAdvances + loansAndAdv,
    );
    existing.otherDeductions = round2(existing.otherDeductions + otherDed);
    existing.totalDeductions = round2(
      existing.totalDeductions + item.totalDeductions,
    );
    existing.netPay = round2(existing.netPay + item.netPay);
    existing.employerStatutory = round2(existing.employerStatutory + empStat);
    existing.totalCostToCompany = round2(
      existing.totalCostToCompany + item.totalEmployerCost,
    );
    ccGroups.set(groupKey, existing);

    // Accumulate accounting bucket amounts per cost center
    const comp = componentTotals.get(groupKey) ?? {
      cc: matchedCc,
      costCode: existing.costCode,
      amounts: {
        salary: 0,
        allowance: 0,
        deduction: 0,
        advance: 0,
        loan: 0,
        other: 0,
      },
    };

    comp.amounts.salary = round2(
      comp.amounts.salary + item.basicSalary + item.overtimeAmount,
    );
    comp.amounts.allowance = round2(
      comp.amounts.allowance + item.allowancesTotal,
    );
    comp.amounts.deduction = round2(
      comp.amounts.deduction +
        item.paye +
        item.pensionEmployee +
        item.pfEmployee +
        item.tradeUnionDues +
        item.deductionsInput +
        item.billsInput,
    );
    comp.amounts.advance = round2(
      comp.amounts.advance + item.advancesInput + item.advanceLedger,
    );
    comp.amounts.loan = round2(comp.amounts.loan + (item.loanLedger ?? 0));
    comp.amounts.other = round2(comp.amounts.other + empStat);
    componentTotals.set(groupKey, comp);
  }

  // 2. Build Balanced Double-Entry GL Journal Lines via Account Allocations
  const journalMap = new Map<string, PayrollJournalLine>();
  const unmappedIssues: UnmappedAllocationIssue[] = [];
  const typesOrder: AllocationType[] = [
    "salary",
    "allowance",
    "other",
    "deduction",
    "advance",
    "loan",
  ];

  const addJournalLine = (line: PayrollJournalLine) => {
    const key = `${line.costCenterId}::${line.allocationType}::${line.glAccountId}::${line.entrySide}`;
    const existing = journalMap.get(key);
    if (existing) {
      existing.amount = round2(existing.amount + line.amount);
      return;
    }
    journalMap.set(key, { ...line });
  };

  for (const bucket of componentTotals.values()) {
    for (const type of typesOrder) {
      const amount = round2(bucket.amounts[type]);
      if (amount <= 0) continue;

      // Exact match for this Cost Center + Type first, otherwise company-wide fallback for this Type
      const rule =
        (bucket.cc
          ? activeAllocations.find(
              (a) =>
                a.costCenterId === bucket.cc!.id && a.allocationType === type,
            )
          : undefined) ??
        activeAllocations.find((a) => a.allocationType === type);

      if (!rule) {
        unmappedIssues.push({
          allocationType: type,
          costCode: bucket.costCode,
          amount,
          reason: `No active "${type}" rule found in Account Allocation`,
        });
        continue;
      }

      const debitAcc = glMap.get(rule.debitGLAccountId);
      const creditAcc = glMap.get(rule.creditGLAccountId);
      const ruleCc =
        bucket.cc ??
        costCenters.find((c) => c.id === rule.costCenterId) ??
        null;

      if (!debitAcc || !creditAcc || !ruleCc) {
        unmappedIssues.push({
          allocationType: type,
          costCode: bucket.costCode,
          amount,
          reason: `Allocation "${rule.code}" references a missing Cost Center or GL Account`,
        });
        continue;
      }

      const narration = `${ALLOCATION_LABELS[type]} — ${ruleCc.code} (${periodName || "Payroll"})`;

      addJournalLine({
        allocationType: type,
        allocationCode: rule.code,
        costCenterId: ruleCc.id,
        costCenterCode: ruleCc.code,
        costCenterName: ruleCc.name,
        glAccountId: debitAcc.id,
        accountNumber: debitAcc.accountNumber,
        accountDescription: debitAcc.description,
        entrySide: "debit",
        amount,
        narration,
      });

      addJournalLine({
        allocationType: type,
        allocationCode: rule.code,
        costCenterId: ruleCc.id,
        costCenterCode: ruleCc.code,
        costCenterName: ruleCc.name,
        glAccountId: creditAcc.id,
        accountNumber: creditAcc.accountNumber,
        accountDescription: creditAcc.description,
        entrySide: "credit",
        amount,
        narration,
      });
    }
  }

  const journalLines = Array.from(journalMap.values()).sort(
    (a, b) =>
      a.costCenterCode.localeCompare(b.costCenterCode) ||
      (a.entrySide === b.entrySide ? 0 : a.entrySide === "debit" ? -1 : 1) ||
      a.accountNumber.localeCompare(b.accountNumber),
  );

  const totalDebit = round2(
    journalLines
      .filter((l) => l.entrySide === "debit")
      .reduce((s, l) => s + l.amount, 0),
  );
  const totalCredit = round2(
    journalLines
      .filter((l) => l.entrySide === "credit")
      .reduce((s, l) => s + l.amount, 0),
  );

  return {
    costCenterBreakdown: Array.from(ccGroups.values()).sort(
      (a, b) => b.totalCostToCompany - a.totalCostToCompany,
    ),
    journalLines,
    totalDebit,
    totalCredit,
    isBalanced:
      journalLines.length > 0 && Math.abs(totalDebit - totalCredit) < 0.05,
    unmappedIssues,
    unassignedEmployeeCount,
  };
}
