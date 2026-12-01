import { useCallback, useMemo, type ReactNode } from "react";
import {
  AllowanceTypeContext,
  type AllowanceTypeContextValue,
  type CreateAllowancePayload,
} from "./AllowanceTypeContext";
import { useCompanyConfigList } from "../hooks/useCompanyConfigList";
import { allowanceTypeService } from "../services/payrollConfig";

export function AllowanceTypeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const {
    items: allowanceTypes,
    loading,
    error,
    createItem,
    updateItem,
    deleteItem,
    toggleItem,
  } = useCompanyConfigList(
    allowanceTypeService,
    "Failed to load allowance types.",
  );

  const createAllowanceType = useCallback(
    (payload: CreateAllowancePayload) =>
      createItem({ ...payload, active: payload.active ?? true }),
    [createItem],
  );

  const value = useMemo<AllowanceTypeContextValue>(
    () => ({
      allowanceTypes,
      loading,
      error,
      createAllowanceType,
      updateAllowanceType: updateItem,
      deleteAllowanceType: deleteItem,
      toggleAllowanceType: toggleItem,
    }),
    [
      allowanceTypes,
      loading,
      error,
      createAllowanceType,
      updateItem,
      deleteItem,
      toggleItem,
    ],
  );

  return (
    <AllowanceTypeContext.Provider value={value}>
      {children}
    </AllowanceTypeContext.Provider>
  );
}
