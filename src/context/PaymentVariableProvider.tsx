import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "../hooks/useAuth";
import {
  createPaymentVariableRow,
  deletePaymentVariableRow,
  fetchPaymentVariables,
  updatePaymentVariableRow,
} from "../services/payrollVariables";
import type {
  CreatePaymentVariableInput,
  PaymentVariable,
} from "../types/paymentVariables";
import { PaymentVariableContext } from "./PaymentVariableContext";

function reindex(list: PaymentVariable[]): PaymentVariable[] {
  return list.map((item, idx) => ({ ...item, index: idx + 1 }));
}

export function PaymentVariablesProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [paymentVariables, setPaymentVariables] = useState<PaymentVariable[]>(
    [],
  );
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchPaymentVariables(companyId!);
        if (!cancelled) {
          setPaymentVariables(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load payment variables.",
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
    () => (companyId ? paymentVariables : []),
    [companyId, paymentVariables],
  );

  const addPaymentVariable = useCallback(
    async (data: CreatePaymentVariableInput) => {
      if (!companyId) throw new Error("No active company selected.");

      const normalizedName = data.name.trim();
      if (!normalizedName) {
        throw new Error("Payment variable name is required.");
      }

      const duplicate = activeList.some(
        (item) => item.name.toLowerCase() === normalizedName.toLowerCase(),
      );
      if (duplicate) {
        throw new Error("This payment variable already exists.");
      }

      const created = await createPaymentVariableRow(
        companyId,
        data,
        activeList.length + 1,
      );
      setPaymentVariables((current) => reindex([...current, created]));
    },
    [companyId, activeList],
  );

  const updatePaymentVariable = useCallback(
    async (id: string, updates: CreatePaymentVariableInput) => {
      const normalizedName = updates.name.trim();
      if (!normalizedName) {
        throw new Error("Payment variable name is required.");
      }

      const duplicate = activeList.some(
        (item) =>
          item.id !== id &&
          item.name.toLowerCase() === normalizedName.toLowerCase(),
      );
      if (duplicate) {
        throw new Error("Another payment variable has this name.");
      }

      const target = activeList.find((item) => item.id === id);
      const updated = await updatePaymentVariableRow(
        id,
        updates,
        target?.index ?? 1,
      );
      setPaymentVariables((current) =>
        reindex(current.map((item) => (item.id === id ? updated : item))),
      );
    },
    [activeList],
  );

  const deletePaymentVariable = useCallback(async (id: string) => {
    await deletePaymentVariableRow(id);
    setPaymentVariables((current) =>
      reindex(current.filter((item) => item.id !== id)),
    );
  }, []);

  const value = useMemo(
    () => ({
      paymentVariables: activeList,
      loading,
      error,
      addPaymentVariable,
      updatePaymentVariable,
      deletePaymentVariable,
    }),
    [
      activeList,
      loading,
      error,
      addPaymentVariable,
      updatePaymentVariable,
      deletePaymentVariable,
    ],
  );

  return (
    <PaymentVariableContext.Provider value={value}>
      {children}
    </PaymentVariableContext.Provider>
  );
}
