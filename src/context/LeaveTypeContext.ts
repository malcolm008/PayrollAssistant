import { createContext } from "react";
import type { LeaveType } from "../types/leave";

export interface LeaveTypeContextValue {
  leaveTypes: LeaveType[];
  loading: boolean;
  error: string;

  createLeaveType: (leaveType: Omit<LeaveType, "id">) => Promise<LeaveType>;
  updateLeaveType: (id: string, updates: Partial<LeaveType>) => Promise<void>;
  deleteLeaveType: (id: string) => Promise<void>;
  toggleLeaveType: (id: string) => Promise<void>;
}

export const LeaveTypeContext =
  createContext<LeaveTypeContextValue | undefined>(undefined);
