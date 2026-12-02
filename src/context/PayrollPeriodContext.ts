import { createContext } from "react";
import type {
  PayrollPeriod,
  PayrollPeriodDraft,
  PayrollPeriodFrequency,
} from "../types/payrollPeriod";

export interface PayrollPeriodContextValue {
  periods: PayrollPeriod[];
  activePeriodId: string | null;
  activePeriod: PayrollPeriod | null;
  loading: boolean;
  error: string;

  selectActivePeriod: (draft: PayrollPeriodDraft) => Promise<PayrollPeriod>;
  rolloverActivePeriod: (nextDraft: PayrollPeriodDraft) => Promise<{
    closedPeriod: PayrollPeriod;
    nextPeriod: PayrollPeriod;
  }>;
  syncActivePeriodDates: (patch: {
    frequency: PayrollPeriodFrequency;
    paymentDate: string;
    inputCutoffDate: string;
  }) => Promise<PayrollPeriod | null>;
  refreshPeriods: () => Promise<void>;
}

export const PayrollPeriodContext =
  createContext<PayrollPeriodContextValue | undefined>(undefined);
