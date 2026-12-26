import { createContext } from "react";

import type { EmployeeTermination } from "../types/termination";

export interface TerminationContextValue {
  terminations: EmployeeTermination[];
  loading: boolean;

  addTermination: (
    termination: EmployeeTermination,
  ) => Promise<EmployeeTermination>;

  approveTermination: (
    terminationId: string,
    approverName?: string,
  ) => Promise<EmployeeTermination>;

  rejectTermination: (
    terminationId: string,
    reason?: string,
    approverName?: string,
  ) => Promise<EmployeeTermination>;

  getTermination: (employeeId: string) => EmployeeTermination | undefined;

  deleteTermination: (terminationId: string) => Promise<void>;
}

export const TerminationContext = createContext<
  TerminationContextValue | undefined
>(undefined);