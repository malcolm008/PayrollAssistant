import { createContext } from "react";
import type { AllowanceType } from "../types/allowance";

export interface CreateAllowancePayload {
  code: string;
  name: string;
  description: string;
  calculationMethod: AllowanceType["calculationMethod"];
  defaultValue?: number;
  taxable: boolean;
  recurring: boolean;
  active?: boolean;
}

export interface AllowanceTypeContextValue {
  allowanceTypes: AllowanceType[];
  loading: boolean;
  error: string;

  createAllowanceType: (
    payload: CreateAllowancePayload,
  ) => Promise<AllowanceType>;

  updateAllowanceType: (
    id: string,
    updates: Partial<AllowanceType>,
  ) => Promise<void>;

  deleteAllowanceType: (id: string) => Promise<void>;
  toggleAllowanceType: (id: string) => Promise<void>;
}

export const AllowanceTypeContext =
  createContext<AllowanceTypeContextValue | undefined>(undefined);
