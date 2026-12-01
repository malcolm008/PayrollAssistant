import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "../hooks/useAuth";
import { PaymentMethodContext } from "./PaymentMethodContext";
import type { PaymentMethod } from "../types/paymentMethod";
import {
  fetchPaymentMethods,
  createPaymentMethod,
  updatePaymentMethodRow,
  deletePaymentMethodRow,
} from "../services/financeSetup";

const byName = (a: PaymentMethod, b: PaymentMethod) =>
  a.name.localeCompare(b.name);

export function PaymentMethodProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchPaymentMethods(companyId!);
        if (!cancelled) {
          setPaymentMethods(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load payment methods.",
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

  const activeMethods = useMemo(
    () => (companyId ? paymentMethods : []),
    [companyId, paymentMethods],
  );

  const addPaymentMethod = useCallback(
    async (paymentMethod: Omit<PaymentMethod, "id">) => {
      if (!companyId) throw new Error("No active company selected.");
      const created = await createPaymentMethod(companyId, paymentMethod);
      setPaymentMethods((current) => [...current, created].sort(byName));
    },
    [companyId],
  );

  const updatePaymentMethod = useCallback(
    async (
      id: string,
      updates: Partial<Omit<PaymentMethod, "id">>,
    ) => {
      const updated = await updatePaymentMethodRow(id, updates);
      setPaymentMethods((current) =>
        current
          .map((item) => (item.id === id ? updated : item))
          .sort(byName),
      );
    },
    [],
  );

  const deletePaymentMethod = useCallback(async (id: string) => {
    await deletePaymentMethodRow(id);
    setPaymentMethods((current) => current.filter((item) => item.id !== id));
  }, []);

  const togglePaymentMethod = useCallback(
    async (id: string) => {
      const target = activeMethods.find((item) => item.id === id);
      if (!target) return;

      const updated = await updatePaymentMethodRow(id, {
        active: !target.active,
      });
      setPaymentMethods((current) =>
        current.map((item) => (item.id === id ? updated : item)),
      );
    },
    [activeMethods],
  );

  const value = useMemo(
    () => ({
      paymentMethods: activeMethods,
      loading,
      error,
      addPaymentMethod,
      updatePaymentMethod,
      deletePaymentMethod,
      togglePaymentMethod,
    }),
    [
      activeMethods,
      loading,
      error,
      addPaymentMethod,
      updatePaymentMethod,
      deletePaymentMethod,
      togglePaymentMethod,
    ],
  );

  return (
    <PaymentMethodContext.Provider value={value}>
      {children}
    </PaymentMethodContext.Provider>
  );
}
