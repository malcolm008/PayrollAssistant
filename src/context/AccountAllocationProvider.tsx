import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "../hooks/useAuth";
import {
  createAccountAllocation,
  deleteAccountAllocationRow,
  fetchAccountAllocations,
  updateAccountAllocationRow,
} from "../services/financeSetup";
import type { AccountAllocation } from "../types/accountAllocation";
import { AccountAllocationContext } from "./AccountAllocationContext";

const byCode = (a: AccountAllocation, b: AccountAllocation) =>
  a.code.localeCompare(b.code);

export function AccountAllocationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [allocations, setAllocations] = useState<AccountAllocation[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchAccountAllocations(companyId!);
        if (!cancelled) {
          setAllocations(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load account allocations.",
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

  const activeList = useMemo(
    () => (companyId ? allocations : []),
    [companyId, allocations],
  );

  const addAllocation = useCallback(
    async (allocation: Omit<AccountAllocation, "id">) => {
      if (!companyId) throw new Error("No active company selected.");
      const created = await createAccountAllocation(companyId, allocation);
      setAllocations((current) => [...current, created].sort(byCode));
    },
    [companyId],
  );

  const updateAllocation = useCallback(
    async (id: string, allocation: Omit<AccountAllocation, "id">) => {
      const updated = await updateAccountAllocationRow(id, allocation);
      setAllocations((current) =>
        current.map((item) => (item.id === id ? updated : item)).sort(byCode),
      );
    },
    [],
  );

  const deleteAllocation = useCallback(async (id: string) => {
    await deleteAccountAllocationRow(id);
    setAllocations((current) => current.filter((item) => item.id !== id));
  }, []);

  const toggleAllocationStatus = useCallback(
    async (id: string) => {
      const target = activeList.find((item) => item.id === id);
      if (!target) return;

      const updated = await updateAccountAllocationRow(id, {
        active: !target.active,
      });
      setAllocations((current) =>
        current.map((item) => (item.id === id ? updated : item)),
      );
    },
    [activeList],
  );

  const value = useMemo(
    () => ({
      allocations: activeList,
      loading,
      error,
      addAllocation,
      updateAllocation,
      deleteAllocation,
      toggleAllocationStatus,
    }),
    [
      activeList,
      loading,
      error,
      addAllocation,
      updateAllocation,
      deleteAllocation,
      toggleAllocationStatus,
    ],
  );

  return (
    <AccountAllocationContext.Provider value={value}>
      {children}
    </AccountAllocationContext.Provider>
  );
}
