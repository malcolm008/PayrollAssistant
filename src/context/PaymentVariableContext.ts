import { createContext } from "react";
import type {
  CreatePaymentVariableInput,
  PaymentVariable,
} from "../types/paymentVariables";

export interface PaymentVariableContextValue {
  paymentVariables: PaymentVariable[];
  loading: boolean;
  error: string;
  addPaymentVariable: (data: CreatePaymentVariableInput) => Promise<void>;
  updatePaymentVariable: (
    id: string,
    updates: CreatePaymentVariableInput,
  ) => Promise<void>;
  deletePaymentVariable: (id: string) => Promise<void>;
}

export const PaymentVariableContext = createContext<
  PaymentVariableContextValue | undefined
>(undefined);
