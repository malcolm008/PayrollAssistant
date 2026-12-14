export type IncrementKind = "global" | "individual";
export type IncrementMethod = "percentage" | "fixed";
export type IncrementStatus = "Pending" | "Applied" | "Rejected";

export interface IncrementEmployee {
  id: string;
  employeeNumber?: string;
  name: string;
  department: string;
  status: "Active" | "Inactive";
  basicSalary: number;
  currency?: string;
}

export interface SalaryIncrementItem {
  id: string;
  batchId: string;
  employeeId: string;
  employeeName: string;
  department: string;
  previousSalary: number;
  increaseAmount: number;
  newSalary: number;
}

export interface SalaryIncrementBatch {
  id: string;
  companyId: string;
  kind: IncrementKind;
  method: IncrementMethod;
  value: number;
  effectiveDate: string;
  applyTo: "all" | "department" | "individual";
  department: string;
  employeeStatus: "Active" | "All" | "Individual";
  reason: string;
  status: IncrementStatus;
  affectedCount: number;
  totalPreviousPayroll: number;
  totalIncrease: number;
  totalNewPayroll: number;
  submittedByName: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  items: SalaryIncrementItem[];
}

export interface SubmitGlobalIncrementPayload {
  effectiveDate: string;
  method: IncrementMethod;
  value: number;
  applyTo: "all" | "department";
  department: string;
  employeeStatus: "Active" | "All";
  reason: string;
  affectedEmployees: IncrementEmployee[];
}

export interface SubmitIndividualIncrementPayload {
  employee: IncrementEmployee;
  method: IncrementMethod;
  value: number;
  effectiveDate: string;
  reason: string;
}
