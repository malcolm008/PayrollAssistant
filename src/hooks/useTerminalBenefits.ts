import { useCallback, useEffect, useMemo, useState } from "react";

import { useAuth } from "./useAuth";
import {
  createTerminalBenefitRow,
  deleteTerminalBenefitRow,
  fetchTerminalBenefits,
  updateTerminalBenefitRow,
  type TerminalBenefit,
  type TerminalBenefitInput,
} from "../services/terminalBenefits";

export type { TerminalBenefit, TerminalBenefitInput };

export function useTerminalBenefits() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [benefits, setBenefits] = useState<TerminalBenefit[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchTerminalBenefits(companyId!);
        if (!cancelled) {
          setBenefits(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load terminal benefits.",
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
    () => (companyId ? benefits : []),
    [companyId, benefits],
  );

  const clean = useCallback(
    (input: TerminalBenefitInput, ignoreId?: string): TerminalBenefitInput => {
      const name = input.name.trim();

      if (!name) throw new Error("Enter a name.");

      const duplicate = activeList.some(
        (benefit) =>
          benefit.id !== ignoreId &&
          benefit.name.toLowerCase() === name.toLowerCase(),
      );

      if (duplicate) throw new Error(`"${name}" already exists.`);

      const existing = ignoreId
        ? activeList.find((benefit) => benefit.id === ignoreId)
        : undefined;

      return {
        picklistItemId:    input.picklistItemId ?? null,
        name,
        description:       input.description.trim(),
        calculationMethod: input.calculationMethod ?? existing?.calculationMethod ?? "manual",
        defaultValue:      input.defaultValue !== undefined ? Number(input.defaultValue || 0) : (existing?.defaultValue ?? 0),
        taxable:           input.taxable ?? existing?.taxable ?? true,
        pensionable:       input.pensionable ?? existing?.pensionable ?? false,
        active:            input.active,
      };
    },
    [activeList],
  );

  const addBenefit = useCallback(
    async (input: TerminalBenefitInput) => {
      if (!companyId) throw new Error("No active company selected.");
      const cleaned = clean(input);
      const created = await createTerminalBenefitRow(companyId, cleaned);
      setBenefits((current) => [...current, created]);
    },
    [companyId, clean],
  );

  const updateBenefit = useCallback(
    async (id: string, input: TerminalBenefitInput) => {
      if (!companyId) throw new Error("No active company selected.");
      const cleaned = clean(input, id);
      const updated = await updateTerminalBenefitRow(companyId, id, cleaned);
      setBenefits((current) =>
        current.map((benefit) => (benefit.id === id ? updated : benefit)),
      );
    },
    [companyId, clean],
  );

  const deleteBenefit = useCallback(
    async (id: string) => {
      if (!companyId) throw new Error("No active company selected.");
      await deleteTerminalBenefitRow(companyId, id);
      setBenefits((current) =>
        current.filter((benefit) => benefit.id !== id),
      );
    },
    [companyId],
  );

  const toggleBenefitStatus = useCallback(
    async (id: string) => {
      if (!companyId) throw new Error("No active company selected.");
      const target = activeList.find((benefit) => benefit.id === id);
      if (!target) return;

      const updated = await updateTerminalBenefitRow(companyId, id, {
        active: !target.active,
      });
      setBenefits((current) =>
        current.map((benefit) => (benefit.id === id ? updated : benefit)),
      );
    },
    [companyId, activeList],
  );

  return {
    benefits: activeList,
    loading,
    error,
    addBenefit,
    updateBenefit,
    deleteBenefit,
    toggleBenefitStatus,
  };
}
