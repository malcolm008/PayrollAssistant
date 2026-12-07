export type BankAccountType = "Savings" | "Current";

export type PaymentStatus = "Active" | "On Hold" | "Suspended";

export type AttendanceInputSource = "integrated" | "manual";

export interface EmployeePayrollProfile {
  id?: string;
  companyId: string;
  employeeId: string;

  basicSalary: number;
  currency: string;

  entitledHouseAllowance: boolean;
  paidOvertime: boolean;

  pensionMember: boolean;
  pensionScheme: string;
  pensionNumber: string;

  tradeUnionMember: boolean;

  paymentMethodId: string | null;
  companyBankAccountId: string | null;
  accountType: BankAccountType;
  bankAccountNumber: string;
  paymentStatus: PaymentStatus;

  permanentValues: Record<string, number>;

  // Company Provident Fund
  pfMember: boolean;
  pfEmployeePercent: number;
  pfEmployerPercent: number;
  pfMembershipNumber: string;

  updatedAt?: string;
}

export interface EmployeePeriodPayrollInput {
  id?: string;
  companyId: string;
  employeeId: string;
  payrollPeriodId: string | null;

  temporaryValues: Record<string, number>;
  otherTemporaryValues: Record<string, number>;
  deductionValues: Record<string, number>;
  billValues: Record<string, number>;
  advanceValues: Record<string, number>;

  attendanceSource: AttendanceInputSource;
  daysWorked: number;
  daysAbsent: number;
  daysLate: number;
  leaveDays: number;
  regularHours: number;
  normalOvertimeHours: number;
  holidayOvertimeHours: number;
  attendanceNotes: string;

  notes: string;
  updatedAt?: string;
}

export function createDefaultPayrollProfile(
  companyId: string,
  employeeId: string,
  defaults?: {
    basicSalary?: number;
    currency?: string;
    paidOvertime?: boolean;
  },
): EmployeePayrollProfile {
  return {
    companyId,
    employeeId,
    basicSalary: defaults?.basicSalary ?? 0,
    currency: defaults?.currency ?? "TZS",
    entitledHouseAllowance: false,
    paidOvertime: defaults?.paidOvertime ?? true,
    pensionMember: false,
    pensionScheme: "",
    pensionNumber: "",
    tradeUnionMember: false,
    paymentMethodId: null,
    companyBankAccountId: null,
    accountType: "Savings",
    bankAccountNumber: "",
    paymentStatus: "Active",
    permanentValues: {},
    pfMember: false,
    pfEmployeePercent: 0,
    pfEmployerPercent: 0,
    pfMembershipNumber: "",
  };
}

export function createDefaultPeriodInput(
  companyId: string,
  employeeId: string,
  payrollPeriodId: string | null,
): EmployeePeriodPayrollInput {
  return {
    companyId,
    employeeId,
    payrollPeriodId,
    temporaryValues: {},
    otherTemporaryValues: {},
    deductionValues: {},
    billValues: {},
    advanceValues: {},
    attendanceSource: "manual",
    daysWorked: 0,
    daysAbsent: 0,
    daysLate: 0,
    leaveDays: 0,
    regularHours: 0,
    normalOvertimeHours: 0,
    holidayOvertimeHours: 0,
    attendanceNotes: "",
    notes: "",
  };
}
