import { useCallback, useMemo, type ReactNode } from "react";
import {
  DeductionTypeContext,
  type CreateDeductionPayload,
  type DeductionTypeContextValue,
} from "./DeductionTypeContext";
import { useCompanyConfigList } from "../hooks/useCompanyConfigList";
import { deductionTypeService } from "../services/payrollConfig";

export function DeductionTypeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const {
    items: deductionTypes,
    loading,
    error,
    createItem,
    updateItem,
    deleteItem,
    toggleItem,
  } = useCompanyConfigList(
    deductionTypeService,
    "Failed to load deduction types.",
  );

  const createDeductionType = useCallback(
    (payload: CreateDeductionPayload) =>
      createItem({ ...payload, active: payload.active ?? true }),
    [createItem],
  );

  const value = useMemo<DeductionTypeContextValue>(
    () => ({
      deductionTypes,
      loading,
      error,
      createDeductionType,
      updateDeductionType: updateItem,
      deleteDeductionType: deleteItem,
      toggleDeductionType: toggleItem,
    }),
    [
      deductionTypes,
      loading,
      error,
      createDeductionType,
      updateItem,
      deleteItem,
      toggleItem,
    ],
  );

  return (
    <DeductionTypeContext.Provider value={value}>
      {children}
    </DeductionTypeContext.Provider>
  );
}
