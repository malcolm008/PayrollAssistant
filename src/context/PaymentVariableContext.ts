import { createContext } from "react";
import type {
  CreatePaymentPicklistInput,
  CreatePaymentVariableInput,
  PaymentPicklistItem,
  PaymentVariable,
} from "../types/paymentVariables";

export interface PaymentVariableContextValue {
  picklist: PaymentPicklistItem[];
  paymentVariables: PaymentVariable[];
  loading: boolean;
  error: string;
  addPicklistItem: (
    data: CreatePaymentPicklistInput,
  ) => Promise<PaymentPicklistItem>;
  updatePicklistItem: (
    id: string,
    updates: Partial<CreatePaymentPicklistInput>,
  ) => Promise<void>;
  deletePicklistItem: (id: string) => Promise<void>;
  addPaymentVariable: (data: CreatePaymentVariableInput) => Promise<void>;
  updatePaymentVariable: (
    id: string,
    updates: Partial<CreatePaymentVariableInput> & { active?: boolean },
  ) => Promise<void>;
  deletePaymentVariable: (id: string) => Promise<void>;
}

export const PaymentVariableContext = createContext<
  PaymentVariableContextValue | undefined
>(undefined);
