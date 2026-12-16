import { supabase } from "../lib/supabase";
import { logSystemNotification } from "./notificationLogger";
import type { BroadcastRecord } from "../types/payslipBroadcast";

interface PayslipBroadcastRow {
  id: string;
  company_id: string;
  payroll_period_id: string | null;
  payroll_period_name: string;
  message: string;
  recipient_count: number;
  status: "Sent";
  sent_by_name: string;
  sent_at: string;
}

const COLUMNS = [
  "id",
  "company_id",
  "payroll_period_id",
  "payroll_period_name",
  "message",
  "recipient_count",
  "status",
  "sent_by_name",
  "sent_at",
].join(", ");

function mapRow(row: PayslipBroadcastRow): BroadcastRecord {
  return {
    id:              row.id,
    companyId:       row.company_id,
    payrollPeriodId: row.payroll_period_id ?? null,
    payrollPeriod:   row.payroll_period_name,
    message:         row.message,
    recipientCount:  Number(row.recipient_count || 0),
    status:          row.status,
    sentByName:      row.sent_by_name ?? "",
    sentAt:          row.sent_at,
  };
}

export async function fetchPayslipBroadcasts(
  companyId: string,
): Promise<BroadcastRecord[]> {
  const { data, error } = await supabase
    .from("payslip_broadcasts")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .order("sent_at", { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as PayslipBroadcastRow[]).map(mapRow);
}

export async function createPayslipBroadcast(params: {
  companyId: string;
  payrollPeriodId: string | null;
  payrollPeriodName: string;
  message: string;
  recipientCount: number;
  sentByName?: string;
}): Promise<BroadcastRecord> {
  const trimmed = params.message.trim();
  if (!trimmed) throw new Error("Please enter a broadcast message.");
  if (trimmed.length > 500) {
    throw new Error("Broadcast message cannot exceed 500 characters.");
  }
  if (!params.payrollPeriodName.trim()) {
    throw new Error("Please select a payroll period.");
  }

  const { data, error } = await supabase
    .from("payslip_broadcasts")
    .insert({
      company_id:          params.companyId,
      payroll_period_id:   params.payrollPeriodId,
      payroll_period_name: params.payrollPeriodName.trim(),
      message:             trimmed,
      recipient_count:     Math.max(0, Math.round(params.recipientCount)),
      sent_by_name:        (params.sentByName ?? "").trim(),
      sent_at:             new Date().toISOString(),
    })
    .select(COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  const record = mapRow(data as unknown as PayslipBroadcastRow);
  void logSystemNotification({
    companyId: params.companyId,
    category: "payroll",
    severity: "info",
    title: "Payslip Broadcast Sent",
    message: `Sent notice for ${params.payrollPeriodName} to ${record.recipientCount} recipient(s).`,
    actionPath: "/dashboard",
    actorName: params.sentByName,
  });
  return record;
}
