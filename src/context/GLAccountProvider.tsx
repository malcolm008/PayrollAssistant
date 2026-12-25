import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  type ReactNode,
} from "react";

import { useAuth } from "../hooks/useAuth";
import type { GLAccount } from "../types/glAccount";
import { GLAccountContext } from "./GLAccountContext";
import {
  fetchGLAccounts,
  createGLAccount,
  updateGLAccountRow,
  deleteGLAccountRow,
} from "../services/financeSetup";
import { GL_ACCOUNTS_UPDATED_EVENT } from "../services/glJournal";

const byAccountNumber = (a: GLAccount, b: GLAccount) =>
  a.accountNumber.localeCompare(b.accountNumber);

export function GLAccountProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [accounts, setAccounts] = useState<GLAccount[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchGLAccounts(companyId!);
        if (!cancelled) {
          setAccounts(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load GL accounts.",
          );
        }
      } finally {
        if (!cancelled) setLoadedCompanyId(companyId);
      }
    }

    load();

    const handleRefresh = () => {
      void load();
    };
    window.addEventListener(GL_ACCOUNTS_UPDATED_EVENT, handleRefresh);

    return () => {
      cancelled = true;
      window.removeEventListener(GL_ACCOUNTS_UPDATED_EVENT, handleRefresh);
    };
  }, [companyId]);

  const activeAccounts = useMemo(
    () => (companyId ? accounts : []),
    [companyId, accounts],
  );

  const addAccount = useCallback(
    async (account: Omit<GLAccount, "id">) => {
      if (!companyId) throw new Error("No active company selected.");
      const created = await createGLAccount(companyId, account);
      setAccounts((current) => [...current, created].sort(byAccountNumber));
    },
    [companyId],
  );

  const updateAccount = useCallback(
    async (id: string, account: Omit<GLAccount, "id">) => {
      const updated = await updateGLAccountRow(id, account);
      setAccounts((current) =>
        current
          .map((item) => (item.id === id ? updated : item))
          .sort(byAccountNumber),
      );
    },
    [],
  );

  const deleteAccount = useCallback(async (id: string) => {
    await deleteGLAccountRow(id);
    setAccounts((current) => current.filter((item) => item.id !== id));
  }, []);

  const toggleAccountStatus = useCallback(
    async (id: string) => {
      const target = activeAccounts.find((item) => item.id === id);
      if (!target) return;

      const updated = await updateGLAccountRow(id, { active: !target.active });
      setAccounts((current) =>
        current.map((item) => (item.id === id ? updated : item)),
      );
    },
    [activeAccounts],
  );

  const value = useMemo(
    () => ({
      accounts: activeAccounts,
      loading,
      error,
      addAccount,
      updateAccount,
      deleteAccount,
      toggleAccountStatus,
    }),
    [
      activeAccounts,
      loading,
      error,
      addAccount,
      updateAccount,
      deleteAccount,
      toggleAccountStatus,
    ],
  );

  return (
    <GLAccountContext.Provider value={value}>
      {children}
    </GLAccountContext.Provider>
  );
}
