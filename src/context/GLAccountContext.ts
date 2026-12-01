import { createContext } from "react";
import type { GLAccount } from "../types/glAccount";

export interface GLAccountContextValue {
  accounts: GLAccount[];
  loading: boolean;
  error: string;

  addAccount: (account: Omit<GLAccount, "id">) => Promise<void>;
  updateAccount: (id: string, account: Omit<GLAccount, "id">) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  toggleAccountStatus: (id: string) => Promise<void>;
}

export const GLAccountContext = createContext<GLAccountContextValue | undefined>(undefined);
