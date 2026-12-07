import { createContext } from "react";
import type { AccountAllocation } from "../types/accountAllocation";

export interface AccountAllocationContextValue {
  allocations: AccountAllocation[];
  loading: boolean;
  error: string;
  addAllocation: (allocation: Omit<AccountAllocation, "id">) => Promise<void>;
  updateAllocation: (
    id: string,
    allocation: Omit<AccountAllocation, "id">,
  ) => Promise<void>;
  deleteAllocation: (id: string) => Promise<void>;
  toggleAllocationStatus: (id: string) => Promise<void>;
}

export const AccountAllocationContext = createContext<
  AccountAllocationContextValue | undefined
>(undefined);
