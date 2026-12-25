import type { AllocationType } from "./accountAllocation";

export type JournalEntrySide = "debit" | "credit";

export interface PayrollJournalLine {
  allocationType: AllocationType;
  allocationCode: string;
  costCenterId: string;
  costCenterCode: string;
  costCenterName: string;
  glAccountId: string;
  accountNumber: string;
  accountDescription: string;
  entrySide: JournalEntrySide;
  amount: number;
  narration: string;
}

export interface PersistedPayrollJournalEntry extends PayrollJournalLine {
  id: string;
  runId: string;
  payrollPeriodId: string;
  payrollPeriodName: string;
  createdAt: string;
}

export interface CostCenterBreakdownRow {
  costCenterId: string | null;
  costCode: string;
  costCenterName: string;
  isConfiguredCostCenter: boolean;
  employeeCount: number;
  basicSalary: number;
  allowancesAndOvertime: number;
  grossPay: number;
  paye: number;
  pensionAndPfEmp: number;
  loansAndAdvances: number;
  otherDeductions: number;
  totalDeductions: number;
  netPay: number;
  employerStatutory: number;
  totalCostToCompany: number;
}

export interface UnmappedAllocationIssue {
  allocationType: AllocationType;
  costCode: string;
  amount: number;
  reason: string;
}

export interface PayrollAccountingSnapshot {
  costCenterBreakdown: CostCenterBreakdownRow[];
  journalLines: PayrollJournalLine[];
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
  unmappedIssues: UnmappedAllocationIssue[];
  unassignedEmployeeCount: number;
}
