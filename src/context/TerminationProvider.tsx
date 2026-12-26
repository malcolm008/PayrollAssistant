import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../hooks/useAuth";
import {
  createTerminationRecord,
  deleteTerminationRecord,
  fetchTerminations,
  readLocalTerminations,
  updateTerminationStatusRecord,
  writeLocalTerminations,
} from "../services/terminations";
import type { EmployeeTermination } from "../types/termination";
import { TerminationContext } from "./TerminationContext";

export function TerminationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [terminations, setTerminations] = useState<EmployeeTermination[]>(() =>
    readLocalTerminations(companyId),
  );
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchTerminations(companyId!);
        if (!cancelled) {
          setTerminations(rows);
        }
      } finally {
        if (!cancelled) {
          setLoadedCompanyId(companyId);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const activeList = useMemo(
    () => (companyId ? terminations : []),
    [companyId, terminations],
  );

  const addTermination = useCallback(
    async (termination: EmployeeTermination): Promise<EmployeeTermination> => {
      if (!companyId) {
        setTerminations((current) => [termination, ...current]);
        writeLocalTerminations(null, [termination, ...terminations]);
        return termination;
      }

      const saved = await createTerminationRecord(companyId, termination);
      setTerminations((current) => [saved, ...current]);
      return saved;
    },
    [companyId, terminations],
  );

  const approveTermination = useCallback(
    async (
      terminationId: string,
      approverName?: string,
    ): Promise<EmployeeTermination> => {
      if (!companyId) {
        throw new Error("No active company selected.");
      }

      const updated = await updateTerminationStatusRecord({
        companyId,
        id: terminationId,
        status: "Completed",
        approverName,
      });

      setTerminations((current) =>
        current.map((t) => (t.id === updated.id ? updated : t)),
      );
      return updated;
    },
    [companyId],
  );

  const rejectTermination = useCallback(
    async (
      terminationId: string,
      reason?: string,
      approverName?: string,
    ): Promise<EmployeeTermination> => {
      if (!companyId) {
        throw new Error("No active company selected.");
      }

      const updated = await updateTerminationStatusRecord({
        companyId,
        id: terminationId,
        status: "Rejected",
        rejectionReason: reason,
        approverName,
      });

      setTerminations((current) =>
        current.map((t) => (t.id === updated.id ? updated : t)),
      );
      return updated;
    },
    [companyId],
  );

  const getTermination = useCallback(
    (employeeId: string) =>
      activeList.find(
        (termination) =>
          termination.employeeId === employeeId &&
          termination.status !== "Rejected",
      ),
    [activeList],
  );

  const deleteTermination = useCallback(
    async (terminationId: string) => {
      if (!companyId) {
        setTerminations((current) =>
          current.filter((t) => t.id !== terminationId),
        );
        return;
      }
      await deleteTerminationRecord(companyId, terminationId);
      setTerminations((current) =>
        current.filter((t) => t.id !== terminationId),
      );
    },
    [companyId],
  );

  const value = useMemo(
    () => ({
      terminations: activeList,
      loading,
      addTermination,
      approveTermination,
      rejectTermination,
      getTermination,
      deleteTermination,
    }),
    [
      activeList,
      loading,
      addTermination,
      approveTermination,
      rejectTermination,
      getTermination,
      deleteTermination,
    ],
  );

  return (
    <TerminationContext.Provider value={value}>
      {children}
    </TerminationContext.Provider>
  );
}
