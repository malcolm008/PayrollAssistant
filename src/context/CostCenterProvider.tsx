import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";

import { useAuth } from "../hooks/useAuth";
import type { CostCenter } from "../types/costCenter";
import { CostCenterContext } from "./CostCenterContext";
import {
  fetchCostCenters,
  createCostCenter,
  updateCostCenterRow,
  deleteCostCenterRow,
} from "../services/financeSetup";

const byCode = (a: CostCenter, b: CostCenter) => a.code.localeCompare(b.code);

export function CostCenterProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchCostCenters(companyId!);
        if (!cancelled) {
          setCostCenters(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load cost centers.",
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
    () => (companyId ? costCenters : []),
    [companyId, costCenters],
  );

  const addCostCenter = useCallback(
    async (costCenter: Omit<CostCenter, "id">) => {
      if (!companyId) throw new Error("No active company selected.");
      const created = await createCostCenter(companyId, costCenter);
      setCostCenters((current) => [...current, created].sort(byCode));
    },
    [companyId],
  );

  const updateCostCenter = useCallback(
    async (id: string, costCenter: Omit<CostCenter, "id">) => {
      const updated = await updateCostCenterRow(id, costCenter);
      setCostCenters((current) =>
        current.map((item) => (item.id === id ? updated : item)).sort(byCode),
      );
    },
    [],
  );

  const deleteCostCenter = useCallback(async (id: string) => {
    await deleteCostCenterRow(id);
    setCostCenters((current) => current.filter((item) => item.id !== id));
  }, []);

  const toggleCostCenterStatus = useCallback(
    async (id: string) => {
      const target = activeList.find((item) => item.id === id);
      if (!target) return;

      const updated = await updateCostCenterRow(id, { active: !target.active });
      setCostCenters((current) =>
        current.map((item) => (item.id === id ? updated : item)),
      );
    },
    [activeList],
  );

  const value = useMemo(
    () => ({
      costCenters: activeList,
      loading,
      error,
      addCostCenter,
      updateCostCenter,
      deleteCostCenter,
      toggleCostCenterStatus,
    }),
    [
      activeList,
      loading,
      error,
      addCostCenter,
      updateCostCenter,
      deleteCostCenter,
      toggleCostCenterStatus,
    ],
  );

  return (
    <CostCenterContext.Provider value={value}>
      {children}
    </CostCenterContext.Provider>
  );
}
