import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "../hooks/useAuth";
import {
  AdvanceContext,
  type AdvanceContextValue,
  type CreateAdvanceInput,
} from "./AdvanceContext";

import type {
  AdvanceRecord,
  AdvanceRepayment,
  AdvanceStatus,
} from "../types/advance";

import { useCompanyConfigList } from "../hooks/useCompanyConfigList";
import { advanceTypeService } from "../services/payrollConfig";
import {
  fetchAdvances,
  createAdvanceRow,
  updateAdvanceStatusRow,
  recordAdvanceRepaymentRow,
} from "../services/advances";

export function AdvanceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  // Advance type configuration (Supabase-backed)
  const {
    items: advanceTypes,
    loading: advanceTypesLoading,
    error: advanceTypesError,
    createItem: createAdvanceType,
    updateItem: updateAdvanceType,
    deleteItem: deleteAdvanceType,
    toggleItem: toggleAdvanceType,
  } = useCompanyConfigList(
    advanceTypeService,
    "Failed to load advance types.",
  );

  // Employee advance transactions (Supabase-backed)
  const [advances, setAdvances] = useState<AdvanceRecord[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [advancesError, setAdvancesError] = useState("");

  const advancesLoading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchAdvances(companyId!);
        if (!cancelled) {
          setAdvances(rows);
          setAdvancesError("");
        }
      } catch (err) {
        if (!cancelled) {
          setAdvancesError(
            err instanceof Error ? err.message : "Failed to load advances.",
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

  const activeAdvances = useMemo(
    () => (companyId ? advances : []),
    [companyId, advances],
  );

  const createAdvance = useCallback(
    async (
      data: CreateAdvanceInput,
      submitForApproval = false,
      initialStatus?: "Draft" | "Pending Approval" | "Approved" | "Paid",
    ): Promise<AdvanceRecord> => {
      if (!companyId) throw new Error("No active company selected.");
      const status =
        initialStatus ?? (submitForApproval ? "Pending Approval" : "Draft");
      const created = await createAdvanceRow(
        companyId,
        data,
        status,
        user?.name,
      );
      setAdvances((current) => [created, ...current]);
      return created;
    },
    [companyId, user?.name],
  );

  const updateAdvanceStatus = useCallback(
    async (
      id: string,
      status: AdvanceStatus,
      metadata?: {
        approvedBy?: string;
        rejectionReason?: string;
      },
    ) => {
      if (!companyId) throw new Error("No active company selected.");
      const updated = await updateAdvanceStatusRow(
        companyId,
        id,
        status,
        metadata,
      );

      setAdvances((current) =>
        current.map((advance) =>
          advance.id === id
            ? { ...updated, repayments: advance.repayments }
            : advance,
        ),
      );
    },
    [companyId],
  );

  const recordRepayment = useCallback(
    async (
      advanceId: string,
      repayment: Omit<AdvanceRepayment, "id">,
    ) => {
      if (!companyId) throw new Error("No active company selected.");
      const target = activeAdvances.find((item) => item.id === advanceId);
      if (!target) throw new Error("Advance record not found.");

      const result = await recordAdvanceRepaymentRow(
        companyId,
        target,
        repayment,
      );

      setAdvances((current) =>
        current.map((advance) =>
          advance.id === advanceId
            ? {
                ...advance,
                recovered:  result.recovered,
                status:     result.status,
                repayments: [result.repayment, ...advance.repayments],
              }
            : advance,
        ),
      );
    },
    [companyId, activeAdvances],
  );

  const getAdvance = useCallback(
    (id: string): AdvanceRecord | undefined =>
      activeAdvances.find((advance) => advance.id === id),
    [activeAdvances],
  );

  const refreshAdvances = useCallback(async () => {
    if (!companyId) return;
    const rows = await fetchAdvances(companyId);
    setAdvances(rows);
    setAdvancesError("");
  }, [companyId]);

  const value = useMemo<AdvanceContextValue>(
    () => ({
      advanceTypes,
      advanceTypesLoading,
      advanceTypesError,
      createAdvanceType,
      updateAdvanceType,
      deleteAdvanceType,
      toggleAdvanceType,

      advances: activeAdvances,
      advancesLoading,
      advancesError,
      createAdvance,
      updateAdvanceStatus,
      recordRepayment,
      getAdvance,
      refreshAdvances,
    }),
    [
      advanceTypes,
      advanceTypesLoading,
      advanceTypesError,
      createAdvanceType,
      updateAdvanceType,
      deleteAdvanceType,
      toggleAdvanceType,
      activeAdvances,
      advancesLoading,
      advancesError,
      createAdvance,
      updateAdvanceStatus,
      recordRepayment,
      getAdvance,
      refreshAdvances,
    ],
  );

  return (
    <AdvanceContext.Provider value={value}>
      {children}
    </AdvanceContext.Provider>
  );
}
