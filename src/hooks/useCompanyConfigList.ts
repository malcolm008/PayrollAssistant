import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "./useAuth";

export interface CompanyConfigService<Model extends { id: string }, Draft> {
  list: (companyId: string) => Promise<Model[]>;
  create: (companyId: string, input: Draft) => Promise<Model>;
  update: (id: string, updates: Partial<Draft>) => Promise<Model>;
  remove: (id: string) => Promise<void>;
}

const byCode = <T extends { code: string }>(a: T, b: T) =>
  a.code.localeCompare(b.code);

/**
 * Shared hook for company-scoped configuration type tables.
 * Handles initial Supabase load, loading state, and CRUD state updates.
 */
export function useCompanyConfigList<
  Model extends { id: string; code: string; active: boolean },
  Draft,
>(
  service: CompanyConfigService<Model, Draft>,
  loadErrorMessage: string,
) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [items, setItems] = useState<Model[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await service.list(companyId!);
        if (!cancelled) {
          setItems(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : loadErrorMessage);
        }
      } finally {
        if (!cancelled) setLoadedCompanyId(companyId);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId, service, loadErrorMessage]);

  const activeItems = useMemo(
    () => (companyId ? items : []),
    [companyId, items],
  );

  const createItem = useCallback(
    async (input: Draft) => {
      if (!companyId) throw new Error("No active company selected.");
      const created = await service.create(companyId, input);
      setItems((current) => [...current, created].sort(byCode));
      return created;
    },
    [companyId, service],
  );

  const updateItem = useCallback(
    async (id: string, updates: Partial<Draft>) => {
      const updated = await service.update(id, updates);
      setItems((current) =>
        current
          .map((item) => (item.id === id ? updated : item))
          .sort(byCode),
      );
    },
    [service],
  );

  const deleteItem = useCallback(
    async (id: string) => {
      await service.remove(id);
      setItems((current) => current.filter((item) => item.id !== id));
    },
    [service],
  );

  const toggleItem = useCallback(
    async (id: string) => {
      const target = activeItems.find((item) => item.id === id);
      if (!target) return;

      const updated = await service.update(id, {
        active: !target.active,
      } as unknown as Partial<Draft>);

      setItems((current) =>
        current.map((item) => (item.id === id ? updated : item)),
      );
    },
    [activeItems, service],
  );

  return {
    items: activeItems,
    loading,
    error,
    createItem,
    updateItem,
    deleteItem,
    toggleItem,
  };
}
