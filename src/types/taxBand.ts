export interface TaxBand {
  category: number;
  min: number;
  max: number;
  percent: number;
  addAmount: number;
}

export interface IncomeTaxBandRecord extends TaxBand {
  id: string;
  companyId: string;
  payrollPeriodId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TaxScheduleSource = "period" | "general" | "default";

export interface ResolvedTaxSchedule {
  bands: TaxBand[];
  source: TaxScheduleSource;
}
