import { useContext } from "react";
import { PayrollPeriodContext } from "../context/PayrollPeriodContext";

export function usePayrollPeriod() {
  const context = useContext(PayrollPeriodContext);

  if (!context) {
    throw new Error(
      "usePayrollPeriod must be used within a PayrollPeriodProvider",
    );
  }

  return context;
}
