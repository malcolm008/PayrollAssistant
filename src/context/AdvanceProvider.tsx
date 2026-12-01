import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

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

import { initialAdvances } from "../data/advances";
import { useCompanyConfigList } from "../hooks/useCompanyConfigList";
import { advanceTypeService } from "../services/payrollConfig";

const ADVANCES_STORAGE_KEY = "payroll-advances";

function generateId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 7)
    .toUpperCase()}`;
}

function getInitialAdvances(): AdvanceRecord[] {
  try {
    const stored = localStorage.getItem(ADVANCES_STORAGE_KEY);

    if (!stored) {
      return initialAdvances;
    }

    const parsed: unknown = JSON.parse(stored);

    return Array.isArray(parsed)
      ? (parsed as AdvanceRecord[])
      : initialAdvances;
  } catch {
    return initialAdvances;
  }
}

export function AdvanceProvider({
  children,
}: {
  children: ReactNode;
}) {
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

  // Employee advance transactions (still localStorage until Advances table)
  const [advances, setAdvances] =
    useState<AdvanceRecord[]>(getInitialAdvances);

  useEffect(() => {
    localStorage.setItem(
      ADVANCES_STORAGE_KEY,
      JSON.stringify(advances),
    );
  }, [advances]);

  const createAdvance = useCallback(
    (
      data: CreateAdvanceInput,
      submitForApproval = false,
    ): AdvanceRecord => {
      const advance: AdvanceRecord = {
        id: generateId("ADV"),
        ...data,
        recovered: 0,
        status: submitForApproval
          ? "Pending Approval"
          : "Draft",
        submittedAt: submitForApproval
          ? new Date().toISOString()
          : undefined,
        repayments: [],
      };

      setAdvances((current) => [advance, ...current]);
      return advance;
    },
    [],
  );

  const updateAdvanceStatus = useCallback(
    (
      id: string,
      status: AdvanceStatus,
      metadata?: {
        approvedBy?: string;
        rejectionReason?: string;
      },
    ) => {
      setAdvances((current) =>
        current.map((advance) => {
          if (advance.id !== id) {
            return advance;
          }

          const now = new Date().toISOString();

          return {
            ...advance,
            status,
            approvedAt:
              status === "Approved" ? now : advance.approvedAt,
            approvedBy:
              status === "Approved"
                ? metadata?.approvedBy ?? "Current User"
                : advance.approvedBy,
            rejectedAt:
              status === "Rejected" ? now : advance.rejectedAt,
            rejectionReason:
              status === "Rejected"
                ? metadata?.rejectionReason
                : advance.rejectionReason,
            paidAt: status === "Paid" ? now : advance.paidAt,
          };
        }),
      );
    },
    [],
  );

  const recordRepayment = useCallback(
    (
      advanceId: string,
      repayment: Omit<AdvanceRepayment, "id">,
    ) => {
      setAdvances((current) =>
        current.map((advance) => {
          if (advance.id !== advanceId) {
            return advance;
          }

          if (
            !Number.isFinite(repayment.amount) ||
            repayment.amount <= 0
          ) {
            return advance;
          }

          const outstanding = Math.max(
            advance.amount - advance.recovered,
            0,
          );

          if (outstanding <= 0) {
            return advance;
          }

          const appliedAmount = Math.min(
            repayment.amount,
            outstanding,
          );

          const newRecovered =
            advance.recovered + appliedAmount;

          const newStatus: AdvanceStatus =
            newRecovered >= advance.amount
              ? "Fully Recovered"
              : "Partially Recovered";

          const newRepayment: AdvanceRepayment = {
            ...repayment,
            amount: appliedAmount,
            id: generateId("REP"),
          };

          return {
            ...advance,
            recovered: newRecovered,
            status: newStatus,
            repayments: [
              ...advance.repayments,
              newRepayment,
            ],
          };
        }),
      );
    },
    [],
  );

  const getAdvance = useCallback(
    (id: string): AdvanceRecord | undefined =>
      advances.find((advance) => advance.id === id),
    [advances],
  );

  const refreshAdvances = useCallback(() => {
    setAdvances(getInitialAdvances());
  }, []);

  const value = useMemo<AdvanceContextValue>(
    () => ({
      advanceTypes,
      advanceTypesLoading,
      advanceTypesError,
      createAdvanceType,
      updateAdvanceType,
      deleteAdvanceType,
      toggleAdvanceType,

      advances,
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
      advances,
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
