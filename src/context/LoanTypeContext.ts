import { createContext } from "react";
import type { LoanType } from "../types/loan";

export interface LoanTypeContextValue {
  loanTypes: LoanType[];
  loading: boolean;
  error: string;

  createLoanType: (loanType: Omit<LoanType, "id">) => Promise<LoanType>;
  updateLoanType: (id: string, updates: Partial<LoanType>) => Promise<void>;
  deleteLoanType: (id: string) => Promise<void>;
  toggleLoanType: (id: string) => Promise<void>;
}

export const LoanTypeContext =
  createContext<LoanTypeContextValue | undefined>(undefined);
