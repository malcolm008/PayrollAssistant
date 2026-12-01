import { createContext } from "react";

import type {
  AdvanceRecord,
  AdvanceRepayment,
  AdvanceStatus,
  RepaymentMethod as AdvanceRepaymentMethod,
} from "../types/advance";

import type { AdvanceType } from "../types/advanceTypes";

export interface CreateAdvanceInput {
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

  // Employee advance transactions
  advances: AdvanceRecord[];

  createAdvance: (
    data: CreateAdvanceInput,
    submitForApproval?: boolean,
  ) => AdvanceRecord;

  updateAdvanceStatus: (
    id: string,
    status: AdvanceStatus,
    metadata?: {
      approvedBy?: string;
      rejectionReason?: string;
    },
  ) => void;

  recordRepayment: (
    advanceId: string,
    repayment: Omit<AdvanceRepayment, "id">,
  ) => void;

  getAdvance: (id: string) => AdvanceRecord | undefined;

  refreshAdvances: () => void;
}

export const AdvanceContext =
  createContext<AdvanceContextValue | undefined>(undefined);