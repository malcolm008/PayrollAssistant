import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "../hooks/useAuth";
import {
  createEmployeeRow,
  deleteEmployeeRow,
  fetchEmployees,
  updateEmployeeRow,
} from "../services/employees";
import type { Employee } from "../types/employees";
import { EmployeeContext } from "./EmployeeContext";

export function EmployeeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchEmployees(companyId!);
        if (!cancelled) {
          setEmployees(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load employees.",
          );
        }
      } finally {
        if (!cancelled) setLoadedCompanyId(companyId);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const activeEmployees = useMemo(
    () => (companyId ? employees : []),
    [companyId, employees],
  );

  const addEmployee = useCallback(
    async (employee: Employee): Promise<Employee> => {
      if (!companyId) throw new Error("No active company selected.");
      const created = await createEmployeeRow(companyId, employee);
      setEmployees((current) => [...current, created]);
      return created;
    },
    [companyId],
  );

  const updateEmployee = useCallback(
    async (employee: Employee): Promise<Employee> => {
      if (!companyId) throw new Error("No active company selected.");
      const updated = await updateEmployeeRow(companyId, employee);
      setEmployees((current) =>
        current.map((item) => (item.id === employee.id ? updated : item)),
      );
      return updated;
    },
    [companyId],
  );

  const deleteEmployee = useCallback(
    async (employeeId: string) => {
      if (!companyId) throw new Error("No active company selected.");
      await deleteEmployeeRow(companyId, employeeId);
      setEmployees((current) =>
        current.filter((employee) => employee.id !== employeeId),
      );
    },
    [companyId],
  );

  const getEmployee = useCallback(
    (employeeId: string) =>
      activeEmployees.find((employee) => employee.id === employeeId),
    [activeEmployees],
  );

  const refreshEmployees = useCallback(async () => {
    if (!companyId) return;
    const rows = await fetchEmployees(companyId);
    setEmployees(rows);
    setLoadedCompanyId(companyId);
    setError("");
  }, [companyId]);

  const value = useMemo(
    () => ({
      employees: activeEmployees,
      loading,
      error,
      addEmployee,
      updateEmployee,
      getEmployee,
      deleteEmployee,
      refreshEmployees,
    }),
    [
      activeEmployees,
      loading,
      error,
      addEmployee,
      updateEmployee,
      getEmployee,
      deleteEmployee,
      refreshEmployees,
    ],
  );

  return (
    <EmployeeContext.Provider value={value}>
      {children}
    </EmployeeContext.Provider>
  );
}
