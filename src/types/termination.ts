export type TerminalBenefitCalculationMethod =
  | "manual"
  | "fixed"
  | "percent_basic"
  | "days_basic"
  | "years_of_service";

export interface TerminalBenefitSettlementItem {
  benefitId: string;
  picklistItemId: string | null;
  name: string;
  description: string;
  calculationMethod: TerminalBenefitCalculationMethod;
  defaultValue: number;
  taxable: boolean;
  pensionable: boolean;
  included: boolean;
  amount: number;
}

export type TerminationStatus =
  | "Pending Approval"
  | "Approved"
  | "Completed"
  | "Rejected";

export interface TerminationSettlement {
  noticePayment: number;

  normalOtHours: number;
  normalOtAmount: number;

  sundayPublicOtHours: number;
  sundayPublicOtAmount: number;

  outstandingLeaveDays: number;
  leavePay: number;
  leaveAllowance: number;

  basicPay: number;
  houseAllowance: number;
  responsibilityAllowance: number;
  utilityAllowance: number;

  otherNonTaxableAllowance: number;
  arrears: number;
  bonus: number;

  terminalBenefits?: TerminalBenefitSettlementItem[];
  terminalBenefitsTotal?: number;

  grossPay: number;
  taxableGross: number;

  pension: number;
  paye: number;

  salaryAdvance: number;
  outstandingLoans: number;
  otherDeduction: number;

  totalDeduction: number;
  takeHome: number;

  exchangeRate: number;
  pensionType: string;
}

export interface EmployeeTermination {
  id: string;
  companyId?: string;

  employeeId: string;
  employeeNumber: string;

  employeeName: string;
  department: string;
  costCode: string;

  employmentDate: string;
  terminationDate: string;
  yearsOfService?: number;
  reason: string;

  status?: TerminationStatus;
  submittedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;

  settlement: TerminationSettlement;

  terminatedAt: string;
}
