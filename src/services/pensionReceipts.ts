import { supabase } from "../lib/supabase";
import type {
  PensionReceipt,
  PensionReceiptFormValues,
} from "../types/pension";

interface PensionReceiptRow {
  id: string;
  company_id: string;
  payroll_period_id: string;
  payroll_period_name: string;
  nssf_receipt_number: string;
  nssf_receipt_date: string | null;
  psssf_receipt_number: string;
  psssf_receipt_date: string | null;
  company_pf_receipt_number: string;
  company_pf_receipt_date: string | null;
  updated_at: string;
}

const COLUMNS = [
  "id",
  "company_id",
  "payroll_period_id",
  "payroll_period_name",
  "nssf_receipt_number",
  "nssf_receipt_date",
  "psssf_receipt_number",
  "psssf_receipt_date",
  "company_pf_receipt_number",
  "company_pf_receipt_date",
  "updated_at",
].join(", ");

function mapRow(row: PensionReceiptRow): PensionReceipt {
  return {
    id:                     row.id,
    companyId:              row.company_id,
    payrollPeriodId:        row.payroll_period_id,
    payrollPeriod:          row.payroll_period_name,
    nssfReceiptNumber:      row.nssf_receipt_number ?? "",
    nssfReceiptDate:        row.nssf_receipt_date ?? "",
    psssfReceiptNumber:     row.psssf_receipt_number ?? "",
    psssfReceiptDate:       row.psssf_receipt_date ?? "",
    companyPFReceiptNumber: row.company_pf_receipt_number ?? "",
    companyPFReceiptDate:   row.company_pf_receipt_date ?? "",
    updatedAt:              row.updated_at,
  };
}

export async function fetchPensionReceipts(
  companyId: string,
): Promise<PensionReceipt[]> {
  const { data, error } = await supabase
    .from("pension_receipts")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .order("updated_at", { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as PensionReceiptRow[]).map(mapRow);
}

export async function upsertPensionReceipt(params: {
  companyId: string;
  payrollPeriodId: string;
  payrollPeriodName: string;
  form: PensionReceiptFormValues;
}): Promise<PensionReceipt> {
  if (!params.payrollPeriodId) {
    throw new Error("Please select a payroll period before saving.");
  }

  const { form } = params;
  const { data, error } = await supabase
    .from("pension_receipts")
    .upsert(
      {
        company_id:                params.companyId,
        payroll_period_id:         params.payrollPeriodId,
        payroll_period_name:       params.payrollPeriodName.trim(),
        nssf_receipt_number:       form.nssfReceiptNumber.trim(),
        nssf_receipt_date:         form.nssfReceiptDate || null,
        psssf_receipt_number:      form.psssfReceiptNumber.trim(),
        psssf_receipt_date:        form.psssfReceiptDate || null,
        company_pf_receipt_number: form.companyPFReceiptNumber.trim(),
        company_pf_receipt_date:   form.companyPFReceiptDate || null,
        updated_at:                new Date().toISOString(),
      },
      { onConflict: "company_id,payroll_period_id" },
    )
    .select(COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  return mapRow(data as unknown as PensionReceiptRow);
}
