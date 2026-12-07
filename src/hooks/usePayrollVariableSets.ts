import { useCallback, useEffect, useMemo, useState } from "react";

import { useAuth } from "./useAuth";
import {
  createPayrollVariableRow,
  deletePayrollVariableSetRow,
  fetchPayrollVariableSets,
  updatePayrollVariableSetRow,
  type PayrollVariable,
  type PayrollVariableInput,
  type VariableKind,
} from "../services/payrollVariables";

export type { VariableKind, PayrollVariable, PayrollVariableInput };

export function usePayrollVariableSets() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [items, setItems] = useState<PayrollVariable[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchPayrollVariableSets(companyId!);
        if (!cancelled) {
          setItems(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load deduction variables.",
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

  const activeItems = useMemo(
    () => (companyId ? items : []),
    [companyId, items],
  );

  const variablesOf = useCallback(
    (kind: VariableKind) =>
      activeItems
        .filter((item) => item.kind === kind)
        .map((item, position) => ({ ...item, index: position + 1 })),
    [activeItems],
  );

  const validate = useCallback(
    (
      kind: VariableKind,
      input: PayrollVariableInput,
      ignoreId?: string,
    ) => {
      const name = input.name.trim();
      if (!name) throw new Error("Enter a name.");

      const duplicate = activeItems.some(
        (item) =>
          item.kind === kind &&
          item.id !== ignoreId &&
          item.name.toLowerCase() === name.toLowerCase(),
      );
      if (duplicate) throw new Error(`"${name}" already exists.`);

      return name;
    },
    [activeItems],
  );

  const addVariable = useCallback(
    async (kind: VariableKind, input: PayrollVariableInput) => {
      if (!companyId) throw new Error("No active company selected.");
      validate(kind, input);

      const created = await createPayrollVariableRow(companyId, kind, input);
      setItems((current) => [...current, created]);
    },
    [companyId, validate],
  );

  const updateVariable = useCallback(
    async (id: string, input: PayrollVariableInput) => {
      const target = activeItems.find((item) => item.id === id);
      if (!target) return;

      validate(target.kind, input, id);

      const updated = await updatePayrollVariableSetRow(id, input);
      setItems((current) =>
        current.map((item) => (item.id === id ? updated : item)),
      );
    },
    [activeItems, validate],
  );

  const deleteVariable = useCallback(async (id: string) => {
    await deletePayrollVariableSetRow(id);
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  return {
    loading,
    error,
    variablesOf,
    addVariable,
    updateVariable,
    deleteVariable,
  };
}
