export type LoanRepaymentMethod = "Payroll Deduction" | "Manual" | "Both";

export type LoanCategory = "in_house" | "government" | "third_party";

export type LoanDeductionMode =
  | "fixed_amount"
  | "percent_basic"
  | "percent_gross";

export type LoanStatus =
  | "Draft"
  | "Pending Approval"
  | "Approved"
  | "Active"
  | "Partially Repaid"
  | "Fully Repaid"
  | "Paused"
  | "Rejected"
  | "Cancelled";

export const LOAN_CATEGORY_LABELS: Record<LoanCategory, string> = {
  in_house: "Company",
  government: "Government (Tanzania)",
  third_party: "Bank",
};

export const LOAN_DEDUCTION_MODE_LABELS: Record<LoanDeductionMode, string> = {
  fixed_amount: "Fixed Monthly Installment",
  percent_basic: "% of Basic Salary",
  percent_gross: "% of Gross Pay",
};

export interface LoanType {
  id: string;
  code: string;
  name: string;
  description: string;
  loanCategory?: LoanCategory;
  defaultLenderName?: string;
  defaultDeductionMode?: LoanDeductionMode;
  defaultDeductionPercent?: number;
  repaymentMethod: LoanRepaymentMethod;
  maxAmount?: number;
  maxInstallments?: number;
  interestRate?: number;
  requiresApproval: boolean;
  active: boolean;
}

export interface LoanRepaymentRecord {
  id: string;
  payrollPeriodId?: string;
  date: string;
  amount: number;
  method: LoanRepaymentMethod;
  reference: string;
  notes?: string;
}

export interface LoanRecord {
  id: string;
  companyId: string;
  employeeId?: string;
  payrollPeriodId?: string;
  loanTypeId?: string;
  loanCode: string;
  employeeNumber: string;
  employeeName: string;
  department: string;
  jobTitle: string;
  basicSalary: number;

  loanCategory: LoanCategory;
  loanTypeName: string;
  lenderName: string;
  externalReference: string;
  remittanceAccount: string;

  principalAmount: number;
  interestRate: number;
  totalRepayable: number;
  recoveredAmount: number;

  repaymentMethod: LoanRepaymentMethod;
  deductionMode: LoanDeductionMode;
  deductionPercent: number;
  installments: number;
  monthlyDeduction: number;
  firstDeductionMonth: string;

  applicationDate: string;
  purpose: string;
  notes: string;
  status: LoanStatus;

  submittedBy?: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  disbursedAt?: string;
  repayments: LoanRepaymentRecord[];
}
