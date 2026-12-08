export type LeaveCalculation = "Paid" | "Unpaid";

export interface LeaveType {
  id: string;
  code: string;
  name: string;
  description: string;
  calculation: LeaveCalculation;
  defaultEntitlement: number;
  maxConsecutiveDays?: number;
  deductFromBalance: boolean;
  active: boolean;
}

export type CalendarDayStatus = "working" | "resting" | "holiday";

export interface CalendarDay {
  date: string;
  status: CalendarDayStatus;
  label?: string;
}

export type LeaveApplicationStatus =
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Cancelled";

export interface LeaveApplicationRecord {
  id: string;
  companyId: string;
  employeeId: string;
  leaveTypeId: string | null;
  leaveTypeName: string;
  deductFromBalance: boolean;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
  status: LeaveApplicationStatus;
  submittedAt: string;
  reviewedByName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
}
