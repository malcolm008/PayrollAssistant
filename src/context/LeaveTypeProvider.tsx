import { useMemo, type ReactNode } from "react";
import { LeaveTypeContext, type LeaveTypeContextValue } from "./LeaveTypeContext";
import { useCompanyConfigList } from "../hooks/useCompanyConfigList";
import { leaveTypeService } from "../services/payrollConfig";

export function LeaveTypeProvider({
  children,
}: {
  children: ReactNode;
}) {
  const {
    items: leaveTypes,
    loading,
    error,
    createItem,
    updateItem,
    deleteItem,
    toggleItem,
  } = useCompanyConfigList(leaveTypeService, "Failed to load leave types.");

  const value = useMemo<LeaveTypeContextValue>(
    () => ({
      leaveTypes,
      loading,
      error,
      createLeaveType: createItem,
      updateLeaveType: updateItem,
      deleteLeaveType: deleteItem,
      toggleLeaveType: toggleItem,
    }),
    [
      leaveTypes,
      loading,
      error,
      createItem,
      updateItem,
      deleteItem,
      toggleItem,
    ],
  );

  return (
    <LeaveTypeContext.Provider value={value}>
      {children}
    </LeaveTypeContext.Provider>
  );
}
