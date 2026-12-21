import { createContext } from "react";

import type {
  AdvanceRecord,
  AdvanceRepayment,
  AdvanceStatus,
  RepaymentMethod as AdvanceRepaymentMethod,
} from "../types/advance";

import type { AdvanceType } from "../types/advanceTypes";

export interface CreateAdvanceInput {
  payrollPeriodId?: string;
  advanceTypeId?: string;
  employeeNumber: string;
  employeeName: string;
  department: string;
  position: string;
  basicSalary: number;
  type: string;
  amount: number;
  repaymentMethod: AdvanceRepaymentMethod;
  installments: number;
  installmentAmount: number;
  firstDeductionMonth: string;
  requestDate: string;
  reason: string;
  notes?: string;
}

export type CreateAdvanceTypeInput = Omit<AdvanceType, "id">;

export interface AdvanceContextValue {
  // Advance type configuration (Supabase-backed)
  advanceTypes: AdvanceType[];
  advanceTypesLoading: boolean;
  advanceTypesError: string;

  createAdvanceType: (
    data: CreateAdvanceTypeInput,
  ) => Promise<AdvanceType>;

  updateAdvanceType: (
    id: string,
    updates: Partial<CreateAdvanceTypeInput>,
  ) => Promise<void>;

  deleteAdvanceType: (id: string) => Promise<void>;
  toggleAdvanceType: (id: string) => Promise<void>;

  // Employee advance transactions (Supabase-backed)
  advances: AdvanceRecord[];
  advancesLoading: boolean;
  advancesError: string;

  createAdvance: (
    data: CreateAdvanceInput,
    submitForApproval?: boolean,
    initialStatus?: "Draft" | "Pending Approval" | "Approved" | "Paid",
  ) => Promise<AdvanceRecord>;

  updateAdvanceStatus: (
    id: string,
    status: AdvanceStatus,
    metadata?: {
      approvedBy?: string;
      rejectionReason?: string;
    },
  ) => Promise<void>;

  recordRepayment: (
    advanceId: string,
    repayment: Omit<AdvanceRepayment, "id">,
  ) => Promise<void>;

  getAdvance: (id: string) => AdvanceRecord | undefined;
  refreshAdvances: () => Promise<void>;
}

export const AdvanceContext =
  createContext<AdvanceContextValue | undefined>(undefined);
