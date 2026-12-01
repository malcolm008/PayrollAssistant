import { useMemo, type ReactNode } from "react";
import { LoanTypeContext, type LoanTypeContextValue } from "./LoanTypeContext";
import { useCompanyConfigList } from "../hooks/useCompanyConfigList";
import { loanTypeService } from "../services/payrollConfig";

export function LoanTypeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const {
    items: loanTypes,
    loading,
    error,
    createItem,
    updateItem,
    deleteItem,
    toggleItem,
  } = useCompanyConfigList(loanTypeService, "Failed to load loan types.");

  const value = useMemo<LoanTypeContextValue>(
    () => ({
      loanTypes,
      loading,
      error,
      createLoanType: createItem,
      updateLoanType: updateItem,
      deleteLoanType: deleteItem,
      toggleLoanType: toggleItem,
    }),
    [
      loanTypes,
      loading,
      error,
      createItem,
      updateItem,
      deleteItem,
      toggleItem,
    ],
  );

  return (
    <LoanTypeContext.Provider value={value}>
      {children}
    </LoanTypeContext.Provider>
  );
}
