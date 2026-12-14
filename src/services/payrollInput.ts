import { supabase } from "../lib/supabase";
import {
  fetchAttendanceLogsForEmployeeRange,
  fetchDeviceSummaryRange,
  type AttendanceStatus,
} from "./attendance";
import type { Holiday } from "./timeSettings";
import type {
  AttendanceInputSource,
  BankAccountType,
  EmployeePayrollProfile,
  EmployeePeriodPayrollInput,
  PaymentStatus,
} from "../types/payrollInput";

interface PayrollProfileRow {
  id: string;
  company_id: string;
  employee_id: string;
  basic_salary: number | string;
  currency: string;
  entitled_house_allowance: boolean;
  paid_overtime: boolean;
  pension_member: boolean;
  pension_scheme: string;
  pension_number: string;
  trade_union_member: boolean;
  payment_method_id: string | null;
  company_bank_account_id: string | null;
  account_type: BankAccountType;
  bank_account_number: string;
  payment_status: PaymentStatus;
  permanent_values: Record<string, number> | null;
  pf_member: boolean;
  pf_employee_percent: number | string;
  pf_employer_percent: number | string;
  pf_membership_number: string;
  updated_at: string;
}

interface PeriodInputRow {
  id: string;
  company_id: string;
  employee_id: string;
  payroll_period_id: string | null;
  temporary_values: Record<string, number> | null;
  other_temporary_values: Record<string, number> | null;
  deduction_values: Record<string, number> | null;
  bill_values: Record<string, number> | null;
  advance_values: Record<string, number> | null;
  attendance_source: AttendanceInputSource;
  days_worked: number;
  days_absent: number;
  days_late: number;
  leave_days: number;
  regular_hours: number | string;
  normal_overtime_hours: number | string;
  holiday_overtime_hours: number | string;
  attendance_notes: string;
  notes: string;
  updated_at: string;
}

const PROFILE_COLUMNS = [
  "id",
  "company_id",
  "employee_id",
  "basic_salary",
  "currency",
  "entitled_house_allowance",
  "paid_overtime",
  "pension_member",
  "pension_scheme",
  "pension_number",
  "trade_union_member",
  "payment_method_id",
  "company_bank_account_id",
  "account_type",
  "bank_account_number",
  "payment_status",
  "permanent_values",
  "pf_member",
  "pf_employee_percent",
  "pf_employer_percent",
  "pf_membership_number",
  "updated_at",
].join(", ");

const PERIOD_INPUT_COLUMNS = [
  "id",
  "company_id",
  "employee_id",
  "payroll_period_id",
  "temporary_values",
  "other_temporary_values",
  "deduction_values",
  "bill_values",
  "advance_values",
  "attendance_source",
  "days_worked",
  "days_absent",
  "days_late",
  "leave_days",
  "regular_hours",
  "normal_overtime_hours",
  "holiday_overtime_hours",
  "attendance_notes",
  "notes",
  "updated_at",
].join(", ");

function normalizeMap(
  raw: Record<string, number> | null | undefined,
): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    const num = Number(v);
    if (Number.isFinite(num) && num !== 0) {
      result[k] = num;
    }
  }
  return result;
}

function mapProfileRow(row: PayrollProfileRow): EmployeePayrollProfile {
  return {
    id:                     row.id,
    companyId:              row.company_id,
    employeeId:             row.employee_id,
    basicSalary:            Number(row.basic_salary ?? 0),
    currency:               row.currency ?? "TZS",
    entitledHouseAllowance: Boolean(row.entitled_house_allowance),
    paidOvertime:           Boolean(row.paid_overtime),
    pensionMember:          Boolean(row.pension_member),
    pensionScheme:          row.pension_scheme ?? "",
    pensionNumber:          row.pension_number ?? "",
    tradeUnionMember:       Boolean(row.trade_union_member),
    paymentMethodId:        row.payment_method_id ?? null,
    companyBankAccountId:   row.company_bank_account_id ?? null,
    accountType:            row.account_type ?? "Savings",
    bankAccountNumber:      row.bank_account_number ?? "",
    paymentStatus:          row.payment_status ?? "Active",
    permanentValues:        normalizeMap(row.permanent_values),
    pfMember:               Boolean(row.pf_member),
    pfEmployeePercent:      Number(row.pf_employee_percent ?? 0),
    pfEmployerPercent:      Number(row.pf_employer_percent ?? 0),
    pfMembershipNumber:     row.pf_membership_number ?? "",
    updatedAt:              row.updated_at,
  };
}

function mapPeriodInputRow(row: PeriodInputRow): EmployeePeriodPayrollInput {
  return {
    id:                   row.id,
    companyId:            row.company_id,
    employeeId:           row.employee_id,
    payrollPeriodId:      row.payroll_period_id ?? null,
    temporaryValues:      normalizeMap(row.temporary_values),
    otherTemporaryValues: normalizeMap(row.other_temporary_values),
    deductionValues:      normalizeMap(row.deduction_values),
    billValues:           normalizeMap(row.bill_values),
    advanceValues:        normalizeMap(row.advance_values),
    attendanceSource:     row.attendance_source ?? "manual",
    daysWorked:           Number(row.days_worked ?? 0),
    daysAbsent:           Number(row.days_absent ?? 0),
    daysLate:             Number(row.days_late ?? 0),
    leaveDays:            Number(row.leave_days ?? 0),
    regularHours:         Number(row.regular_hours ?? 0),
    normalOvertimeHours:  Number(row.normal_overtime_hours ?? 0),
    holidayOvertimeHours: Number(row.holiday_overtime_hours ?? 0),
    attendanceNotes:      row.attendance_notes ?? "",
    notes:                row.notes ?? "",
    updatedAt:            row.updated_at,
  };
}

export async function fetchPayrollInputsSnapshot(
  companyId: string,
  payrollPeriodId: string | null,
): Promise<{
  profiles: EmployeePayrollProfile[];
  periodInputs: EmployeePeriodPayrollInput[];
}> {
  const periodQuery = payrollPeriodId
    ? supabase
        .from("employee_period_payroll_inputs")
        .select(PERIOD_INPUT_COLUMNS)
        .eq("company_id", companyId)
        .eq("payroll_period_id", payrollPeriodId)
    : supabase
        .from("employee_period_payroll_inputs")
        .select(PERIOD_INPUT_COLUMNS)
        .eq("company_id", companyId)
        .is("payroll_period_id", null);

  const [profilesRes, periodRes] = await Promise.all([
    supabase
      .from("employee_payroll_profiles")
      .select(PROFILE_COLUMNS)
      .eq("company_id", companyId),
    periodQuery,
  ]);

  if (profilesRes.error) throw new Error(profilesRes.error.message);
  if (periodRes.error) throw new Error(periodRes.error.message);

  return {
    profiles: ((profilesRes.data ?? []) as unknown as PayrollProfileRow[]).map(
      mapProfileRow,
    ),
    periodInputs: ((periodRes.data ?? []) as unknown as PeriodInputRow[]).map(
      mapPeriodInputRow,
    ),
  };
}

export async function saveEmployeePayrollInput(params: {
  companyId: string;
  employeeId: string;
  payrollPeriodId: string | null;
  profile: EmployeePayrollProfile;
  periodInput: EmployeePeriodPayrollInput;
}): Promise<{
  profile: EmployeePayrollProfile;
  periodInput: EmployeePeriodPayrollInput;
}> {
  const { companyId, employeeId, payrollPeriodId, profile, periodInput } =
    params;

  // 1. Upsert permanent payroll profile
  const profilePayload = {
    company_id:               companyId,
    employee_id:              employeeId,
    basic_salary:             Math.max(0, Number(profile.basicSalary || 0)),
    currency:                 profile.currency || "TZS",
    entitled_house_allowance: profile.entitledHouseAllowance,
    paid_overtime:            profile.paidOvertime,
    pension_member:           profile.pensionMember,
    pension_scheme:           profile.pensionMember ? profile.pensionScheme.trim() : "",
    pension_number:           profile.pensionMember ? profile.pensionNumber.trim() : "",
    trade_union_member:       profile.tradeUnionMember,
    payment_method_id:        profile.paymentMethodId || null,
    company_bank_account_id:  profile.companyBankAccountId || null,
    account_type:             profile.accountType,
    bank_account_number:      profile.bankAccountNumber.trim(),
    payment_status:           profile.paymentStatus,
    permanent_values:         normalizeMap(profile.permanentValues),
    pf_member:                profile.pfMember,
    pf_employee_percent:      profile.pfMember
      ? Math.min(100, Math.max(0, Number(profile.pfEmployeePercent || 0)))
      : 0,
    pf_employer_percent:      profile.pfMember
      ? Math.min(100, Math.max(0, Number(profile.pfEmployerPercent || 0)))
      : 0,
    pf_membership_number:     profile.pfMember ? profile.pfMembershipNumber.trim() : "",
    updated_at:               new Date().toISOString(),
  };

  const { data: savedProfile, error: profileError } = await supabase
    .from("employee_payroll_profiles")
    .upsert(profilePayload, { onConflict: "company_id,employee_id" })
    .select(PROFILE_COLUMNS)
    .single();

  if (profileError) throw new Error(profileError.message);

  // 2. Sync basic salary / currency / paid_overtime to employee record for consistency
  await supabase
    .from("employees")
    .update({
      salary:        profilePayload.basic_salary,
      currency:      profilePayload.currency,
      paid_overtime: profilePayload.paid_overtime,
      updated_at:    new Date().toISOString(),
    })
    .eq("id", employeeId)
    .eq("company_id", companyId);

  // 3. Upsert period-specific payroll input (handles NULL payroll_period_id safely)
  const existingPeriodLookup = payrollPeriodId
    ? await supabase
        .from("employee_period_payroll_inputs")
        .select("id")
        .eq("company_id", companyId)
        .eq("employee_id", employeeId)
        .eq("payroll_period_id", payrollPeriodId)
        .maybeSingle()
    : await supabase
        .from("employee_period_payroll_inputs")
        .select("id")
        .eq("company_id", companyId)
        .eq("employee_id", employeeId)
        .is("payroll_period_id", null)
        .maybeSingle();

  if (existingPeriodLookup.error) {
    throw new Error(existingPeriodLookup.error.message);
  }

  const periodPayload = {
    company_id:             companyId,
    employee_id:            employeeId,
    payroll_period_id:      payrollPeriodId,
    temporary_values:       normalizeMap(periodInput.temporaryValues),
    other_temporary_values: normalizeMap(periodInput.otherTemporaryValues),
    deduction_values:       normalizeMap(periodInput.deductionValues),
    bill_values:            normalizeMap(periodInput.billValues),
    advance_values:         normalizeMap(periodInput.advanceValues),
    attendance_source:      periodInput.attendanceSource,
    days_worked:            Math.max(0, Math.round(Number(periodInput.daysWorked || 0))),
    days_absent:            Math.max(0, Math.round(Number(periodInput.daysAbsent || 0))),
    days_late:              Math.max(0, Math.round(Number(periodInput.daysLate || 0))),
    leave_days:             Math.max(0, Math.round(Number(periodInput.leaveDays || 0))),
    regular_hours:          Math.max(0, Number(periodInput.regularHours || 0)),
    normal_overtime_hours:  Math.max(0, Number(periodInput.normalOvertimeHours || 0)),
    holiday_overtime_hours: Math.max(0, Number(periodInput.holidayOvertimeHours || 0)),
    attendance_notes:       periodInput.attendanceNotes.trim(),
    notes:                  periodInput.notes.trim(),
    updated_at:             new Date().toISOString(),
  };

  const existingId = (existingPeriodLookup.data as { id?: string } | null)?.id;

  const periodResult = existingId
    ? await supabase
        .from("employee_period_payroll_inputs")
        .update(periodPayload)
        .eq("id", existingId)
        .select(PERIOD_INPUT_COLUMNS)
        .single()
    : await supabase
        .from("employee_period_payroll_inputs")
        .insert(periodPayload)
        .select(PERIOD_INPUT_COLUMNS)
        .single();

  if (periodResult.error) throw new Error(periodResult.error.message);

  return {
    profile: mapProfileRow(savedProfile as unknown as PayrollProfileRow),
    periodInput: mapPeriodInputRow(
      periodResult.data as unknown as PeriodInputRow,
    ),
  };
}

export interface IntegratedAttendanceSummary {
  daysWorked: number;
  daysAbsent: number;
  daysLate: number;
  leaveDays: number;
  regularHours: number;
  normalOvertimeHours: number;
  holidayOvertimeHours: number;
  note: string;
}

function isDateHoliday(isoDate: string, holidays: Holiday[]): boolean {
  const mmdd = isoDate.slice(5);
  return holidays.some((h) => {
    const hd = String(h.date ?? "").trim().slice(0, 10);
    return hd === isoDate || (Boolean(h.repeatsYearly) && hd.slice(5) === mmdd);
  });
}

/**
 * Pull attendance analysis for the selected payroll period from both
 * Supabase attendance_logs and the live Wokwi/RFID Attendance API.
 * Falls back gracefully so the payroll officer can enter values manually.
 */
export async function fetchAttendanceAnalysisForEmployee(params: {
  companyId: string;
  employeeId: string;
  employeeNumber: string;
  fromDate?: string;
  toDate?: string;
  holidays?: Holiday[];
}): Promise<
  | { ok: true; summary: IntegratedAttendanceSummary }
  | { ok: false; error: string }
> {
  const today = new Date().toISOString().slice(0, 10);
  const fromDate = params.fromDate || today;
  const toDate = params.toDate || today;
  const holidays = params.holidays ?? [];

  const [dbLogs, deviceLogs] = await Promise.all([
    fetchAttendanceLogsForEmployeeRange(
      params.companyId,
      params.employeeId,
      fromDate,
      toDate,
    ).catch(() => []),
    fetchDeviceSummaryRange(params.employeeNumber, fromDate, toDate),
  ]);

  const byDate = new Map<
    string,
    { hoursWorked: number; overtime: number; status: AttendanceStatus }
  >();

  for (const log of dbLogs) {
    byDate.set(log.attendanceDate, {
      hoursWorked: Number(log.hoursWorked || 0),
      overtime:    Number(log.overtime || 0),
      status:      log.status,
    });
  }

  if (deviceLogs) {
    for (const d of deviceLogs) {
      if (d.status === "Absent" && d.checkIn === "-") continue;
      byDate.set(d.date, {
        hoursWorked: Number(d.hoursWorked || 0),
        overtime:    Number(d.overtime || 0),
        status:      d.status,
      });
    }
  }

  if (byDate.size === 0) {
    return {
      ok: false,
      error:
        deviceLogs === null
          ? "Attendance API is offline and no saved attendance logs exist for this period. Enter values manually."
          : `No attendance records found for ${params.employeeNumber} between ${fromDate} and ${toDate}. Enter values manually.`,
    };
  }

  let daysWorked = 0;
  let daysAbsent = 0;
  let daysLate = 0;
  let leaveDays = 0;
  let totalHours = 0;
  let normalOvertimeHours = 0;
  let holidayOvertimeHours = 0;

  for (const [isoDate, rec] of byDate.entries()) {
    if (rec.status === "Present" || rec.status === "Half Day") {
      daysWorked += 1;
    } else if (rec.status === "Late") {
      daysWorked += 1;
      daysLate += 1;
    } else if (rec.status === "Absent") {
      daysAbsent += 1;
    } else if (rec.status === "Leave") {
      leaveDays += 1;
    }

    const hrs = Number(rec.hoursWorked || 0);
    const ot = Number(rec.overtime || 0);
    totalHours += hrs;

    if (isDateHoliday(isoDate, holidays)) {
      // Hours/overtime worked on a holiday count as holiday overtime
      holidayOvertimeHours += ot > 0 ? ot : hrs;
    } else {
      normalOvertimeHours += ot;
    }
  }

  const regularHours = Math.max(
    0,
    totalHours - normalOvertimeHours - holidayOvertimeHours,
  );

  return {
    ok: true,
    summary: {
      daysWorked,
      daysAbsent,
      daysLate,
      leaveDays,
      regularHours: Math.round(regularHours * 10) / 10,
      normalOvertimeHours: Math.round(normalOvertimeHours * 10) / 10,
      holidayOvertimeHours: Math.round(holidayOvertimeHours * 10) / 10,
      note: `Synced ${byDate.size} day(s) (${fromDate} to ${toDate})${
        deviceLogs !== null ? " via live RFID API + Attendance logs" : " via Attendance logs"
      }.`,
    },
  };
}
