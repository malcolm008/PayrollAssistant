import { createContext } from "react";
import type { PaymentMethod } from "../types/paymentMethod";

export interface PaymentMethodContextValue {
  paymentMethods: PaymentMethod[];
  loading: boolean;
  error: string;

  addPaymentMethod: (
    paymentMethod: Omit<PaymentMethod, "id">,
  ) => Promise<void>;

  updatePaymentMethod: (
    id: string,
    updates: Partial<Omit<PaymentMethod, "id">>,
  ) => Promise<void>;

  deletePaymentMethod: (id: string) => Promise<void>;
  togglePaymentMethod: (id: string) => Promise<void>;
}

export const PaymentMethodContext = createContext<PaymentMethodContextValue | undefined>(undefined);
