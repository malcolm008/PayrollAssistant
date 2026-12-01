import { createContext } from "react";
import type { DeductionType } from "../types/deduction";

export interface CreateDeductionPayload {
  code: string;
  name: string;
  description: string;
  calculationMethod: DeductionType["calculationMethod"];
  defaultValue?: number;
  statutory: boolean;
  recurring: boolean;
  active?: boolean;
}

export interface DeductionTypeContextValue {
  deductionTypes: DeductionType[];
  loading: boolean;
  error: string;

  createDeductionType: (
    payload: CreateDeductionPayload,
  ) => Promise<DeductionType>;

  updateDeductionType: (
    id: string,
    updates: Partial<DeductionType>,
  ) => Promise<void>;

  deleteDeductionType: (id: string) => Promise<void>;
  toggleDeductionType: (id: string) => Promise<void>;
}

export const DeductionTypeContext =
  createContext<DeductionTypeContextValue | undefined>(undefined);
