import { defaultBands } from "../data/taxBand";
import { supabase } from "../lib/supabase";
import type {
  IncomeTaxBandRecord,
  ResolvedTaxSchedule,
  TaxBand,
} from "../types/taxBand";

interface IncomeTaxBandRow {
  id: string;
  company_id: string;
  payroll_period_id: string | null;
  category: number;
  min_amount: number | string;
  max_amount: number | string;
  percent: number | string;
  add_amount: number | string;
  created_at: string;
  updated_at: string;
}

const COLUMNS = [
  "id",
  "company_id",
  "payroll_period_id",
  "category",
  "min_amount",
  "max_amount",
  "percent",
  "add_amount",
  "created_at",
  "updated_at",
].join(", ");

function mapRow(row: IncomeTaxBandRow): IncomeTaxBandRecord {
  return {
    id:              row.id,
    companyId:       row.company_id,
    payrollPeriodId: row.payroll_period_id,
    category:        Number(row.category),
    min:             Number(row.min_amount ?? 0),
    max:             Number(row.max_amount ?? 0),
    percent:         Number(row.percent ?? 0),
    addAmount:       Number(row.add_amount ?? 0),
    createdAt:       row.created_at,
    updatedAt:       row.updated_at,
  };
}

function toTaxBand(record: IncomeTaxBandRecord): TaxBand {
  return {
    category:  record.category,
    min:       record.min,
    max:       record.max,
    percent:   record.percent,
    addAmount: record.addAmount,
  };
}

/**
 * Fetch all saved income tax band records (both general and period-specific)
 * for the company.
 */
export async function fetchIncomeTaxBands(
  companyId: string,
): Promise<IncomeTaxBandRecord[]> {
  const { data, error } = await supabase
    .from("income_tax_bands")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .order("category", { ascending: true });

  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as IncomeTaxBandRow[]).map(mapRow);
}

/**
 * Atomically save bands for either All Payroll Periods (payrollPeriodId = null)
 * or a specific payroll period. Passing an empty array clears that scope.
 */
export async function saveIncomeTaxBands(
  payrollPeriodId: string | null,
  bands: TaxBand[],
): Promise<IncomeTaxBandRecord[]> {
  const normalized = bands.map((band, index) => ({
    category:  index + 1,
    min:       Number(band.min || 0),
    max:       Number(band.max || 0),
    percent:   Number(band.percent || 0),
    addAmount: Number(band.addAmount || 0),
  }));

  const { data, error } = await supabase.rpc("replace_income_tax_bands", {
    p_payroll_period_id: payrollPeriodId,
    p_bands: normalized,
  });

  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as IncomeTaxBandRow[]).map(mapRow);
}

/**
 * Resolve the effective tax bands for a given payroll period:
 *   1. Period-specific bands if configured for that period
 *   2. Otherwise General (all-period) bands if configured
 *   3. Otherwise built-in default PAYE bands
 */
export function resolveTaxBandsForPeriod(
  allBands: IncomeTaxBandRecord[],
  payrollPeriodId?: string | null,
): ResolvedTaxSchedule {
  if (payrollPeriodId) {
    const periodRows = allBands
      .filter((row) => row.payrollPeriodId === payrollPeriodId)
      .sort((a, b) => a.category - b.category);

    if (periodRows.length > 0) {
      return {
        bands: periodRows.map(toTaxBand),
        source: "period",
      };
    }
  }

  const generalRows = allBands
    .filter((row) => row.payrollPeriodId === null)
    .sort((a, b) => a.category - b.category);

  if (generalRows.length > 0) {
    return {
      bands: generalRows.map(toTaxBand),
      source: "general",
    };
  }

  return {
    bands: defaultBands,
    source: "default",
  };
}
