import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "../hooks/useAuth";
import { PayrollPeriodContext } from "./PayrollPeriodContext";
import type {
  PayrollPeriod,
  PayrollPeriodDraft,
  PayrollPeriodFrequency,
} from "../types/payrollPeriod";
import {
  fetchPayrollPeriodsData,
  activatePayrollPeriod,
  rolloverPayrollPeriod,
  syncOpenPayrollPeriod,
} from "../services/payrollPeriods";

const byStartDesc = (a: PayrollPeriod, b: PayrollPeriod) =>
  b.startDate.localeCompare(a.startDate);

function upsertPeriodInList(list: PayrollPeriod[], record: PayrollPeriod) {
  const exists = list.some((item) => item.id === record.id);
  const next = exists
    ? list.map((item) => (item.id === record.id ? record : item))
    : [...list, record];
  return next.sort(byStartDesc);
}

export function PayrollPeriodProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [activePeriodId, setActivePeriodId] = useState<string | null>(null);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const data = await fetchPayrollPeriodsData(companyId!);
        if (!cancelled) {
          setPeriods(data.periods);
          setActivePeriodId(data.activePeriodId);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load payroll periods.",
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

  const activePeriods = useMemo(
    () => (companyId ? periods : []),
    [companyId, periods],
  );

  const visibleActiveId = companyId ? activePeriodId : null;

  const activePeriod = useMemo(
    () =>
      activePeriods.find((period) => period.id === visibleActiveId) ?? null,
    [activePeriods, visibleActiveId],
  );

  const refreshPeriods = useCallback(async () => {
    if (!companyId) return;
    const data = await fetchPayrollPeriodsData(companyId);
    setPeriods(data.periods);
    setActivePeriodId(data.activePeriodId);
    setError("");
  }, [companyId]);

  const selectActivePeriod = useCallback(
    async (draft: PayrollPeriodDraft) => {
      if (!companyId) throw new Error("No active company selected.");
      const chosen = await activatePayrollPeriod(companyId, draft);
      setPeriods((current) => upsertPeriodInList(current, chosen));
      setActivePeriodId(chosen.id);
      return chosen;
    },
    [companyId],
  );

  const rolloverActivePeriod = useCallback(
    async (nextDraft: PayrollPeriodDraft) => {
      if (!companyId) throw new Error("No active company selected.");
      if (!visibleActiveId) throw new Error("No active payroll period.");

      const result = await rolloverPayrollPeriod(
        companyId,
        visibleActiveId,
        nextDraft,
      );

      setPeriods((current) =>
        upsertPeriodInList(
          upsertPeriodInList(current, result.closedPeriod),
          result.nextPeriod,
        ),
      );
      setActivePeriodId(result.nextPeriod.id);
      return result;
    },
    [companyId, visibleActiveId],
  );

  const syncActivePeriodDates = useCallback(
    async (patch: {
      frequency: PayrollPeriodFrequency;
      paymentDate: string;
      inputCutoffDate: string;
    }) => {
      if (!companyId || !activePeriod || activePeriod.status !== "Open") {
        return null;
      }

      const updated = await syncOpenPayrollPeriod(
        companyId,
        activePeriod.id,
        patch,
      );
      setPeriods((current) => upsertPeriodInList(current, updated));
      return updated;
    },
    [companyId, activePeriod],
  );

  const value = useMemo(
    () => ({
      periods: activePeriods,
      activePeriodId: visibleActiveId,
      activePeriod,
      loading,
      error,
      selectActivePeriod,
      rolloverActivePeriod,
      syncActivePeriodDates,
      refreshPeriods,
    }),
    [
      activePeriods,
      visibleActiveId,
      activePeriod,
      loading,
      error,
      selectActivePeriod,
      rolloverActivePeriod,
      syncActivePeriodDates,
      refreshPeriods,
    ],
  );

  return (
    <PayrollPeriodContext.Provider value={value}>
      {children}
    </PayrollPeriodContext.Provider>
  );
}
