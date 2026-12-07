import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "../hooks/useAuth";
import {
  createPaymentPicklistItemRow,
  createPaymentVariableRow,
  deletePaymentPicklistItemRow,
  deletePaymentVariableRow,
  fetchPaymentPicklist,
  fetchPaymentVariables,
  updatePaymentPicklistItemRow,
  updatePaymentVariableRow,
} from "../services/payrollVariables";
import type {
  CreatePaymentPicklistInput,
  CreatePaymentVariableInput,
  PaymentPicklistItem,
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

  const [picklist, setPicklist] = useState<PaymentPicklistItem[]>([]);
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
        const [picklistRows, variableRows] = await Promise.all([
          fetchPaymentPicklist(companyId!),
          fetchPaymentVariables(companyId!),
        ]);

        if (!cancelled) {
          setPicklist(picklistRows);
          setPaymentVariables(variableRows);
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

  const activePicklist = useMemo(
    () => (companyId ? picklist : []),
    [companyId, picklist],
  );

  const activeVariables = useMemo(
    () => (companyId ? paymentVariables : []),
    [companyId, paymentVariables],
  );

  const addPicklistItem = useCallback(
    async (data: CreatePaymentPicklistInput): Promise<PaymentPicklistItem> => {
      if (!companyId) throw new Error("No active company selected.");
      const name = data.name.trim();
      if (!name) throw new Error("Picklist item name is required.");

      const duplicate = activePicklist.some(
        (item) => item.name.toLowerCase() === name.toLowerCase(),
      );
      if (duplicate) {
        throw new Error(`"${name}" is already in the picklist.`);
      }

      const created = await createPaymentPicklistItemRow(companyId, data);
      setPicklist((current) =>
        [...current, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      return created;
    },
    [companyId, activePicklist],
  );

  const updatePicklistItem = useCallback(
    async (id: string, updates: Partial<CreatePaymentPicklistInput>) => {
      if (updates.name !== undefined) {
        const name = updates.name.trim();
        if (!name) throw new Error("Picklist item name is required.");
        const duplicate = activePicklist.some(
          (item) =>
            item.id !== id && item.name.toLowerCase() === name.toLowerCase(),
        );
        if (duplicate) {
          throw new Error("Another picklist item already uses this name.");
        }
      }

      const updated = await updatePaymentPicklistItemRow(id, updates);
      setPicklist((current) =>
        current
          .map((item) => (item.id === id ? updated : item))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );

      if (updates.name !== undefined) {
        setPaymentVariables((current) =>
          current.map((pv) =>
            pv.picklistItemId === id ? { ...pv, name: updated.name } : pv,
          ),
        );
      }
    },
    [activePicklist],
  );

  const deletePicklistItem = useCallback(async (id: string) => {
    await deletePaymentPicklistItemRow(id);
    setPicklist((current) => current.filter((item) => item.id !== id));
    setPaymentVariables((current) =>
      reindex(current.filter((item) => item.picklistItemId !== id)),
    );
  }, []);

  const addPaymentVariable = useCallback(
    async (data: CreatePaymentVariableInput) => {
      if (!companyId) throw new Error("No active company selected.");

      const normalizedName = data.name.trim();
      if (!normalizedName) {
        throw new Error("Payment variable name is required.");
      }

      const duplicate = activeVariables.some(
        (item) =>
          (data.picklistItemId && item.picklistItemId === data.picklistItemId) ||
          item.name.toLowerCase() === normalizedName.toLowerCase(),
      );
      if (duplicate) {
        throw new Error(
          `"${normalizedName}" is already assigned to a payment category.`,
        );
      }

      const created = await createPaymentVariableRow(
        companyId,
        data,
        activeVariables.length + 1,
      );
      setPaymentVariables((current) => reindex([...current, created]));
    },
    [companyId, activeVariables],
  );

  const updatePaymentVariable = useCallback(
    async (
      id: string,
      updates: Partial<CreatePaymentVariableInput> & { active?: boolean },
    ) => {
      if (updates.name !== undefined) {
        const normalizedName = updates.name.trim();
        if (!normalizedName) {
          throw new Error("Payment variable name is required.");
        }

        const duplicate = activeVariables.some(
          (item) =>
            item.id !== id &&
            ((updates.picklistItemId &&
              item.picklistItemId === updates.picklistItemId) ||
              item.name.toLowerCase() === normalizedName.toLowerCase()),
        );
        if (duplicate) {
          throw new Error("Another payment variable uses this picklist item.");
        }
      }

      const target = activeVariables.find((item) => item.id === id);
      const updated = await updatePaymentVariableRow(
        id,
        updates,
        target?.index ?? 1,
      );
      setPaymentVariables((current) =>
        reindex(current.map((item) => (item.id === id ? updated : item))),
      );
    },
    [activeVariables],
  );

  const deletePaymentVariable = useCallback(async (id: string) => {
    await deletePaymentVariableRow(id);
    setPaymentVariables((current) =>
      reindex(current.filter((item) => item.id !== id)),
    );
  }, []);

  const value = useMemo(
    () => ({
      picklist: activePicklist,
      paymentVariables: activeVariables,
      loading,
      error,
      addPicklistItem,
      updatePicklistItem,
      deletePicklistItem,
      addPaymentVariable,
      updatePaymentVariable,
      deletePaymentVariable,
    }),
    [
      activePicklist,
      activeVariables,
      loading,
      error,
      addPicklistItem,
      updatePicklistItem,
      deletePicklistItem,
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
