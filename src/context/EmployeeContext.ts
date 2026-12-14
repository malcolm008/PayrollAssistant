import { createContext } from "react";
import type { Employee } from "../types/employees";

export interface EmployeeContextValue {
  employees: Employee[];
  loading: boolean;
  error: string;
  addEmployee: (employee: Employee) => Promise<Employee>;
  updateEmployee: (employee: Employee) => Promise<Employee>;
  deleteEmployee: (employeeId: string) => Promise<void>;
  getEmployee: (employeeId: string) => Employee | undefined;
  refreshEmployees: () => Promise<void>;
}

export const EmployeeContext = createContext<EmployeeContextValue | undefined>(
  undefined,
);
