import { supabase } from "../lib/supabase";
import type { Employee } from "../types/employees";

export type AttendanceStatus =
  | "Present"
  | "Absent"
  | "Late"
  | "Leave"
  | "Half Day";

export interface RfidCardMapping {
  id: string;
  companyId: string;
  employeeId: string;
  employeeNumber: string;
  cardUid: string;
  deviceLabel: string;
  active: boolean;
}

export interface AttendanceLogRecord {
  id?: string;
  companyId: string;
  employeeId: string;
  employeeNumber: string;
  attendanceDate: string;
  checkIn: string;
  checkOut: string;
  hoursWorked: number;
  overtime: number;
  status: AttendanceStatus;
  source: "rfid" | "manual";
  deviceId?: string;
  cardUid?: string;
  note?: string;
}

export interface DeviceApiHealth {
  ok: boolean;
  serverDate?: string;
  serverTime?: string;
  timezone?: string;
  employeeCount?: number;
  cardCount?: number;
  error?: string;
}

export interface DeviceScanEvent {
  id: string;
  uid: string;
  deviceId: string;
  employeeNumber?: string;
  employeeName?: string;
  action: "check_in" | "check_out" | "unknown" | "duplicate" | "already_out";
  statusCode: number;
  message: string;
  timestamp: string;
}

export interface DeviceAttendanceRecord {
  id: string;
  employeeNumber: string;
  name: string;
  department: string;
  position: string;
  date: string;
  checkIn: string;
  checkOut: string;
  hoursWorked: number;
  overtime: number;
  status: AttendanceStatus;
  deviceId?: string;
  cardUid?: string;
  note?: string;
}

const API_URL_STORAGE_KEY = "payroll_attendance_api_url";

export function normalizeRfidUid(uid: string): string {
  return uid.replace(/[^0-9a-fA-F]/g, "").toUpperCase();
}

export function getAttendanceApiBaseUrl(): string {
  try {
    const stored = localStorage.getItem(API_URL_STORAGE_KEY)?.trim();
    if (stored) return stored.replace(/\/+$/, "");
  } catch {
    // Ignore storage unavailability
  }
  const envUrl =
    (import.meta.env.VITE_ATTENDANCE_API_URL as string | undefined) ??
    "http://localhost:4000";
  return envUrl.trim().replace(/\/+$/, "");
}

export function setAttendanceApiBaseUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, "");
  try {
    if (cleaned) {
      localStorage.setItem(API_URL_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(API_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  return getAttendanceApiBaseUrl();
}

function apiHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    "ngrok-skip-browser-warning": "true",
    ...extra,
  };
}

/* ------------------------------------------------------------------ */
/* Supabase Queries (RFID Cards & Attendance Logs)                     */
/* ------------------------------------------------------------------ */

interface RfidCardRow {
  id: string;
  company_id: string;
  employee_id: string;
  employee_number: string;
  card_uid: string;
  device_label: string;
  active: boolean;
}

interface AttendanceLogRow {
  id: string;
  company_id: string;
  employee_id: string;
  employee_number: string;
  attendance_date: string;
  check_in: string;
  check_out: string;
  hours_worked: number | string;
  overtime: number | string;
  status: AttendanceStatus;
  source: "rfid" | "manual";
  device_id: string;
  card_uid: string;
  note: string;
}

const CARD_COLUMNS =
  "id, company_id, employee_id, employee_number, card_uid, device_label, active";
const LOG_COLUMNS = [
  "id",
  "company_id",
  "employee_id",
  "employee_number",
  "attendance_date",
  "check_in",
  "check_out",
  "hours_worked",
  "overtime",
  "status",
  "source",
  "device_id",
  "card_uid",
  "note",
].join(", ");

const mapCard = (row: RfidCardRow): RfidCardMapping => ({
  id:             row.id,
  companyId:      row.company_id,
  employeeId:     row.employee_id,
  employeeNumber: row.employee_number,
  cardUid:        row.card_uid,
  deviceLabel:    row.device_label ?? "wokwi-reader-1",
  active:         Boolean(row.active),
});

const mapLog = (row: AttendanceLogRow): AttendanceLogRecord => ({
  id:             row.id,
  companyId:      row.company_id,
  employeeId:     row.employee_id,
  employeeNumber: row.employee_number,
  attendanceDate: row.attendance_date,
  checkIn:        row.check_in ?? "-",
  checkOut:       row.check_out ?? "-",
  hoursWorked:    Number(row.hours_worked || 0),
  overtime:       Number(row.overtime || 0),
  status:         row.status,
  source:         row.source ?? "manual",
  deviceId:       row.device_id ?? "",
  cardUid:        row.card_uid ?? "",
  note:           row.note ?? "",
});

export async function fetchEmployeeRfidCards(
  companyId: string,
): Promise<RfidCardMapping[]> {
  const { data, error } = await supabase
    .from("employee_rfid_cards")
    .select(CARD_COLUMNS)
    .eq("company_id", companyId)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as RfidCardRow[]).map(mapCard);
}

export async function assignEmployeeRfidCard(params: {
  companyId: string;
  employee: Employee;
  cardUid: string;
  deviceLabel?: string;
}): Promise<RfidCardMapping> {
  const normalizedUid = normalizeRfidUid(params.cardUid);
  if (!normalizedUid) {
    throw new Error("Enter a valid hexadecimal RFID card UID (e.g. AABBCCDD).");
  }

  const { data, error } = await supabase
    .from("employee_rfid_cards")
    .upsert(
      {
        company_id:      params.companyId,
        employee_id:     params.employee.id,
        employee_number: params.employee.employeeNumber,
        card_uid:        normalizedUid,
        device_label:    (params.deviceLabel ?? "wokwi-reader-1").trim(),
        active:          true,
        updated_at:      new Date().toISOString(),
      },
      { onConflict: "company_id,card_uid" },
    )
    .select(CARD_COLUMNS)
    .single();

  if (error) throw new Error(error.message);

  // Best-effort push directly to live attendance_api
  try {
    await fetch(`${getAttendanceApiBaseUrl()}/api/cards`, {
      method:  "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body:    JSON.stringify({
        uid:            normalizedUid,
        employeeNumber: params.employee.employeeNumber,
      }),
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Offline device server will pick up on next sync
  }

  return mapCard(data as unknown as RfidCardRow);
}

export async function deleteEmployeeRfidCard(
  companyId: string,
  card: RfidCardMapping,
): Promise<void> {
  const { error } = await supabase
    .from("employee_rfid_cards")
    .delete()
    .eq("id", card.id)
    .eq("company_id", companyId);

  if (error) throw new Error(error.message);

  try {
    await fetch(
      `${getAttendanceApiBaseUrl()}/api/cards/${encodeURIComponent(card.cardUid)}`,
      {
        method:  "DELETE",
        headers: apiHeaders(),
        signal:  AbortSignal.timeout(2500),
      },
    );
  } catch {
    // Ignore if server offline
  }
}

export async function fetchAttendanceLogsByDate(
  companyId: string,
  date: string,
): Promise<AttendanceLogRecord[]> {
  const { data, error } = await supabase
    .from("attendance_logs")
    .select(LOG_COLUMNS)
    .eq("company_id", companyId)
    .eq("attendance_date", date);

  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as AttendanceLogRow[]).map(mapLog);
}

export async function fetchAttendanceLogsForEmployeeRange(
  companyId: string,
  employeeId: string,
  fromDate: string,
  toDate: string,
): Promise<AttendanceLogRecord[]> {
  let query = supabase
    .from("attendance_logs")
    .select(LOG_COLUMNS)
    .eq("company_id", companyId)
    .eq("employee_id", employeeId)
    .order("attendance_date", { ascending: true });

  if (fromDate) query = query.gte("attendance_date", fromDate);
  if (toDate) query = query.lte("attendance_date", toDate);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as AttendanceLogRow[]).map(mapLog);
}

export async function fetchAttendanceLogsForRange(
  companyId: string,
  fromDate: string,
  toDate: string,
): Promise<AttendanceLogRecord[]> {
  let query = supabase
    .from("attendance_logs")
    .select(LOG_COLUMNS)
    .eq("company_id", companyId)
    .order("attendance_date", { ascending: true });

  if (fromDate) query = query.gte("attendance_date", fromDate);
  if (toDate) query = query.lte("attendance_date", toDate);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as AttendanceLogRow[]).map(mapLog);
}

export async function upsertAttendanceLogRow(
  log: AttendanceLogRecord,
): Promise<AttendanceLogRecord> {
  const { data, error } = await supabase
    .from("attendance_logs")
    .upsert(
      {
        company_id:      log.companyId,
        employee_id:     log.employeeId,
        employee_number: log.employeeNumber,
        attendance_date: log.attendanceDate,
        check_in:        log.checkIn || "-",
        check_out:       log.checkOut || "-",
        hours_worked:    Math.max(0, Number(log.hoursWorked || 0)),
        overtime:        Math.max(0, Number(log.overtime || 0)),
        status:          log.status,
        source:          log.source,
        device_id:       log.deviceId ?? "",
        card_uid:        log.cardUid ?? "",
        note:            log.note ?? "",
        updated_at:      new Date().toISOString(),
      },
      { onConflict: "company_id,employee_id,attendance_date" },
    )
    .select(LOG_COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  return mapLog(data as unknown as AttendanceLogRow);
}

/* ------------------------------------------------------------------ */
/* Live Device API Calls (attendance_api + Wokwi ESP32 integration)     */
/* ------------------------------------------------------------------ */

export async function checkAttendanceApiHealth(): Promise<DeviceApiHealth> {
  try {
    const res = await fetch(`${getAttendanceApiBaseUrl()}/api/health`, {
      headers: apiHeaders(),
      signal:  AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      return { ok: false, error: `Server responded with ${res.status}` };
    }
    const body = (await res.json()) as DeviceApiHealth;
    return { ...body, ok: Boolean(body.ok) };
  } catch {
    return {
      ok:    false,
      error: "Attendance API is unreachable. Start attendance_api or verify URL.",
    };
  }
}

export async function syncEmployeesAndCardsToDeviceApi(params: {
  employees: Employee[];
  cards: RfidCardMapping[];
  lateAfter?: string;
  standardHours?: number;
  halfDayBelow?: number;
  lunchBreakMinutes?: number;
}): Promise<boolean> {
  const active = params.employees.filter((e) => e.status === "Active");
  try {
    const res = await fetch(`${getAttendanceApiBaseUrl()}/api/employees/sync`, {
      method:  "POST",
      headers: apiHeaders({ "Content-Type": "application/json" }),
      body:    JSON.stringify({
        employees: active.map((e) => ({
          employeeNumber: e.employeeNumber,
          name:           `${e.name} ${e.surname}`.trim(),
          department:     e.department,
          position:       e.jobTitle,
        })),
        cards: params.cards
          .filter((c) => c.active)
          .map((c) => ({
            uid:            c.cardUid,
            employeeNumber: c.employeeNumber,
          })),
        config: {
          lateAfter:         params.lateAfter,
          standardHours:     params.standardHours,
          halfDayBelow:      params.halfDayBelow,
          lunchBreakMinutes: params.lunchBreakMinutes,
        },
      }),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchDeviceAttendanceSnapshot(date: string): Promise<{
  ok: boolean;
  records: DeviceAttendanceRecord[];
  recentScans: DeviceScanEvent[];
}> {
  try {
    const [attRes, scanRes] = await Promise.all([
      fetch(
        `${getAttendanceApiBaseUrl()}/api/attendance?date=${encodeURIComponent(date)}`,
        {
          headers: apiHeaders(),
          signal:  AbortSignal.timeout(3000),
        },
      ),
      fetch(`${getAttendanceApiBaseUrl()}/api/scans/recent`, {
        headers: apiHeaders(),
        signal:  AbortSignal.timeout(3000),
      }).catch(() => null),
    ]);

    if (!attRes.ok) {
      return { ok: false, records: [], recentScans: [] };
    }

    const attJson = (await attRes.json()) as {
      records?: DeviceAttendanceRecord[];
    };
    const scanJson =
      scanRes && scanRes.ok
        ? ((await scanRes.json()) as { scans?: DeviceScanEvent[] })
        : { scans: [] };

    return {
      ok:          true,
      records:     attJson.records ?? [],
      recentScans: scanJson.scans ?? [],
    };
  } catch {
    return { ok: false, records: [], recentScans: [] };
  }
}

export async function triggerDeviceScanSimulation(
  uid: string,
  deviceKey?: string,
): Promise<{ ok: boolean; message: string }> {
  const cleanedUid = normalizeRfidUid(uid);
  if (!cleanedUid) {
    return { ok: false, message: "No RFID UID to scan." };
  }

  try {
    const headers = apiHeaders({ "Content-Type": "application/json" });
    if (deviceKey) {
      headers["X-Device-Key"] = deviceKey;
    }
    const res = await fetch(`${getAttendanceApiBaseUrl()}/api/attendance/scan`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        deviceId:  "web-simulator",
        uid:       cleanedUid,
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(3000),
    });
    const body = (await res.json()) as {
      ok?: boolean;
      action?: string;
      employee?: string;
      error?: string;
    };
    if (!res.ok || !body.ok) {
      return {
        ok:      false,
        message: body.error ?? `Scan returned HTTP ${res.status}`,
      };
    }
    return {
      ok:      true,
      message: `${body.action === "check_out" ? "Check-out" : "Check-in"} recorded for ${body.employee ?? cleanedUid}`,
    };
  } catch {
    return { ok: false, message: "Could not reach Attendance API." };
  }
}

export async function fetchDeviceSummaryRange(
  employeeNumber: string,
  fromDate: string,
  toDate: string,
): Promise<DeviceAttendanceRecord[] | null> {
  try {
    const res = await fetch(
      `${getAttendanceApiBaseUrl()}/api/attendance/summary?employeeNumber=${encodeURIComponent(
        employeeNumber,
      )}&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`,
      {
        headers: apiHeaders(),
        signal:  AbortSignal.timeout(3000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { records?: DeviceAttendanceRecord[] };
    return data.records ?? [];
  } catch {
    return null;
  }
}
