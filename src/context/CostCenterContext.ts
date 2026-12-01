import { createContext } from "react";
import type { CostCenter } from "../types/costCenter";

export interface CostCenterContextValue {
  costCenters: CostCenter[];
  loading: boolean;
  error: string;

  addCostCenter: (costCenter: Omit<CostCenter, "id">) => Promise<void>;
  updateCostCenter: (id: string, costCenter: Omit<CostCenter, "id">) => Promise<void>;
  deleteCostCenter: (id: string) => Promise<void>;
  toggleCostCenterStatus: (id: string) => Promise<void>;
}

export const CostCenterContext = createContext<CostCenterContextValue | undefined>(undefined);
