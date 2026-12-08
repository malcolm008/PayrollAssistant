export type PayrollRegistrationStatus = "Registered" | "Processed" | "Paid";

export interface PayrollRegistrationRecord {
  id: string;
  companyId: string;
  payrollPeriodId: string;
  employeeId: string;
  status: PayrollRegistrationStatus;
  registeredBy?: string;
  registeredAt: string;
  notes: string;
}
