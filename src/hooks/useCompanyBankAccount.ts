import { useCallback, useEffect, useState } from "react";

import { useAuth } from "./useAuth";
import {
  fetchCompanyBankAccounts,
  createCompanyBankAccount,
  updateCompanyBankAccount,
  deleteCompanyBankAccount,
  type CompanyBankAccount,
  type CompanyBankAccountInput,
} from "../services/financeSetup";

export type { CompanyBankAccount, CompanyBankAccountInput };

const byBankAndAccount = (a: CompanyBankAccount, b: CompanyBankAccount) =>
  a.bankName.localeCompare(b.bankName) ||
  a.accountNumber.localeCompare(b.accountNumber);

export function useCompanyBankAccounts() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [accounts, setAccounts] = useState<CompanyBankAccount[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const rows = await fetchCompanyBankAccounts(companyId!);
        if (!cancelled) {
          setAccounts(rows);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load company bank accounts.",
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

  const validate = useCallback(
    (input: CompanyBankAccountInput, ignoreId?: string): CompanyBankAccountInput => {
      const cleaned: CompanyBankAccountInput = {
        accountNumber: input.accountNumber.trim(),
        bankName:      input.bankName.trim(),
        branch:        input.branch.trim(),
        address:       input.address.trim(),
        accountName:   input.accountName.trim(),
        currency:      input.currency,
      };

      if (!cleaned.bankName) throw new Error("Enter the bank name.");
      if (!cleaned.accountName) throw new Error("Enter the account name.");
      if (!cleaned.accountNumber) throw new Error("Enter the account number.");

      const duplicate = accounts.some(
        (account) =>
          account.id !== ignoreId &&
          account.accountNumber.toLowerCase() === cleaned.accountNumber.toLowerCase() &&
          account.bankName.toLowerCase() === cleaned.bankName.toLowerCase(),
      );

      if (duplicate) {
        throw new Error(
          `Account ${cleaned.accountNumber} at ${cleaned.bankName} is already recorded.`,
        );
      }

      return cleaned;
    },
    [accounts],
  );

  const addAccount = useCallback(
    async (input: CompanyBankAccountInput) => {
      if (!companyId) throw new Error("No active company selected.");
      const cleaned = validate(input);
      const created = await createCompanyBankAccount(companyId, cleaned);
      setAccounts((current) => [...current, created].sort(byBankAndAccount));
    },
    [companyId, validate],
  );

  const updateAccount = useCallback(
    async (id: string, input: CompanyBankAccountInput) => {
      const cleaned = validate(input, id);
      const updated = await updateCompanyBankAccount(id, cleaned);
      setAccounts((current) =>
        current
          .map((account) => (account.id === id ? updated : account))
          .sort(byBankAndAccount),
      );
    },
    [validate],
  );

  const deleteAccount = useCallback(async (id: string) => {
    await deleteCompanyBankAccount(id);
    setAccounts((current) => current.filter((account) => account.id !== id));
  }, []);

  return {
    accounts,
    loading,
    error,
    addAccount,
    updateAccount,
    deleteAccount,
  };
}
