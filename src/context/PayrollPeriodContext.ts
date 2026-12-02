import { createContext } from "react";
import type { PayrollPeriod, PayrollPeriodDraft } from "../types/payrollPeriod";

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
  refreshPeriods: () => Promise<void>;
}

export const PayrollPeriodContext =
  createContext<PayrollPeriodContextValue | undefined>(undefined);
