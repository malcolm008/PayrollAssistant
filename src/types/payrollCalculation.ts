import type { OtherTemporaryTreatment } from "./paymentVariables";
import type { PayrollRegistrationStatus } from "./payrollRegistration";

export type PensionBasis = "pensionable_earnings" | "basic_salary";

export type PayrollRunStatus = "Processed" | "Approved" | "Paid" | "Voided";

export interface CompanyStatutorySettings {
  nssfEmployeePercent: number;
  nssfEmployerPercent: number;
  psssfEmployeePercent: number;
  psssfEmployerPercent: number;
  zssfEmployeePercent: number;
  zssfEmployerPercent: number;
  otherEmployeePercent: number;
  otherEmployerPercent: number;
  pensionBasis: PensionBasis;
  wcfEmployerPercent: number;
  sdlEmployerPercent: number;
  tradeUnionPercent: number;
  tradeUnionFixed: number;
  pfDeductibleFromTax: boolean;
  includeAdvanceLedger: boolean;
  includeLoanLedger: boolean;
  protectNetPay: boolean;
}

export const DEFAULT_STATUTORY_SETTINGS: CompanyStatutorySettings = {
  nssfEmployeePercent: 10,
  nssfEmployerPercent: 10,
  psssfEmployeePercent: 5,
  psssfEmployerPercent: 15,
  zssfEmployeePercent: 7,
  zssfEmployerPercent: 13,
  otherEmployeePercent: 10,
  otherEmployerPercent: 10,
  pensionBasis: "pensionable_earnings",
  wcfEmployerPercent: 0.5,
  sdlEmployerPercent: 3.5,
  tradeUnionPercent: 0,
  tradeUnionFixed: 0,
  pfDeductibleFromTax: false,
  includeAdvanceLedger: true,
  includeLoanLedger: true,
  protectNetPay: true,
};

export interface CalculatedLineItem {
  id: string;
  label: string;
  amount: number;
  category?: string;
  treatment?: OtherTemporaryTreatment | null;
  reference?: string;
}

export interface CalculatedPayrollBreakdown {
  permanentEarnings: CalculatedLineItem[];
  temporaryEarnings: CalculatedLineItem[];
  otherTemporaryEarnings: CalculatedLineItem[];
  deductionItems: CalculatedLineItem[];
  billItems: CalculatedLineItem[];
  advanceInputItems: CalculatedLineItem[];
  advanceLedgerItems: CalculatedLineItem[];
  loanLedgerItems?: CalculatedLineItem[];
  attendance: {
    daysBasis: string;
    basisDays: number;
    standardHoursPerDay: number;
    hourlyRate: number;
    daysWorked: number;
    daysAbsent: number;
    daysLate: number;
    leaveDays: number;
    regularHours: number;
    normalOvertimeHours: number;
    holidayOvertimeHours: number;
    billableNormalOvertimeHours: number;
    billableHolidayOvertimeHours: number;
    normalOvertimePay: number;
    holidayOvertimePay: number;
  };
  tax: {
    taxableGross: number;
    pensionTaxRelief: number;
    pfTaxRelief: number;
    chargeableIncome: number;
    bandPercent: number;
    taxSource: "period" | "general" | "default";
  };
  increment: {
    appliedBatchId?: string;
    appliedEffectiveDate?: string;
    appliedIncreaseAmount?: number;
    hasPendingIncrement: boolean;
  };
  banking: {
    paymentMethodName?: string;
    bankName?: string;
    accountType?: string;
    bankAccountNumber?: string;
  };
  netPayProtection?: {
    applied: boolean;
    requestedLedgerTotal: number;
    appliedLedgerTotal: number;
    deferredAmount: number;
  };
}

export interface CalculatedPayrollEmployee {
  employeeId: string;
  employeeNumber: string;
  employeeName: string;
  department: string;
  jobTitle: string;
  costCode: string;
  currency: string;
  paymentStatus: "Active" | "On Hold" | "Suspended";
  registrationStatus: PayrollRegistrationStatus;
  sdlExemption: boolean;

  // Earnings
  basicSalary: number;
  permanentTotal: number;
  temporaryTotal: number;
  otherTaxableNoPension: number;
  otherPensionNonTaxable: number;
  otherNonTaxableNoPension: number;
  allowancesTotal: number;
  overtimeAmount: number;
  grossPay: number;

  // Tax & Pension Bases
  taxableGross: number;
  pensionablePay: number;
  chargeableIncome: number;

  // Employee Deductions
  paye: number;
  pensionScheme: string;
  pensionEmployee: number;
  pfEmployee: number;
  tradeUnionDues: number;
  deductionsInput: number;
  billsInput: number;
  advancesInput: number;
  advanceLedger: number;
  loanLedger?: number;
  totalDeductions: number;

  // Take-home
  netPay: number;

  // Employer Contributions
  pensionEmployer: number;
  pfEmployer: number;
  wcfEmployer: number;
  sdlEmployer: number;
  totalEmployerCost: number;

  // Warnings & Details
  hasMissingProfile: boolean;
  hasNegativeNet: boolean;
  breakdown: CalculatedPayrollBreakdown;
}

export interface PayrollTotalsSummary {
  employeeCount: number;
  totalBasicSalary: number;
  totalAllowances: number;
  totalOvertime: number;
  totalGrossPay: number;
  totalPaye: number;
  totalPensionEmployee: number;
  totalPfEmployee: number;
  totalOtherDeductions: number;
  totalDeductions: number;
  totalNetPay: number;
  totalEmployerPension: number;
  totalEmployerPf: number;
  totalEmployerWcf: number;
  totalEmployerSdl: number;
  totalEmployerCost: number;
  onHoldCount: number;
  negativeNetCount: number;
  pendingIncrementCount: number;
}

export interface PayrollRunRecord {
  id: string;
  companyId: string;
  payrollPeriodId: string;
  payrollPeriodName: string;
  runNumber: number;
  status: PayrollRunStatus;
  taxSource: "period" | "general" | "default";
  totals: PayrollTotalsSummary;
  broadcastMessage: string;
  notes: string;
  processedByName: string;
  processedAt: string;
  approvedByName?: string;
  approvedAt?: string;
  paidAt?: string;
  journalPosted?: boolean;
  journalPostedAt?: string;
  items: CalculatedPayrollEmployee[];
}
