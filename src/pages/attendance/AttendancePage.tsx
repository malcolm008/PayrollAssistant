import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Radio,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { useAuth } from "../../hooks/useAuth";
import { useEmployees } from "../../hooks/useEmployees";
import { useTimeSettings } from "../../hooks/useTimeSettings";
import { hasModuleAccess, isSystemAdmin } from "../../lib/permissions";
import {
  assignEmployeeRfidCard,
  checkAttendanceApiHealth,
  deleteEmployeeRfidCard,
  fetchAttendanceLogsByDate,
  fetchDeviceAttendanceSnapshot,
  fetchEmployeeRfidCards,
  getAttendanceApiBaseUrl,
  normalizeRfidUid,
  setAttendanceApiBaseUrl,
  syncEmployeesAndCardsToDeviceApi,
  triggerDeviceScanSimulation,
  upsertAttendanceLogRow,
  type AttendanceLogRecord,
  type AttendanceStatus,
  type DeviceApiHealth,
  type DeviceScanEvent,
  type RfidCardMapping,
} from "../../services/attendance";

interface AttendanceViewRecord {
  id: string;
  employeeId: string;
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
  source: "rfid" | "manual";
  deviceId?: string;
  cardUid?: string;
  note?: string;
}

const AXIS_START = 6 * 60;
const AXIS_END = 20 * 60;
const TICKS = [6, 8, 10, 12, 14, 16, 18, 20];

const STATUS_LABEL: Record<AttendanceStatus, string> = {
  Present: "Present",
  Late: "Late",
  "Half Day": "Half day",
  Absent: "Absent",
  Leave: "On leave",
};

const STATUS_COLOR: Record<AttendanceStatus, string> = {
  Present: "var(--color-brand)",
  Late: "var(--color-warning)",
  "Half Day": "var(--color-info)",
  Absent: "var(--color-danger)",
  Leave: "var(--color-secondary)",
};

const BAR_KEY: { label: string; color: string; faded?: boolean }[] = [
  { label: "Present", color: STATUS_COLOR.Present },
  { label: "Late", color: STATUS_COLOR.Late },
  { label: "Half day", color: STATUS_COLOR["Half Day"] },
  { label: "Overtime", color: "var(--color-secondary)" },
  { label: "No check-out yet", color: STATUS_COLOR.Present, faded: true },
];

const isAway = (status: AttendanceStatus) =>
  status === "Absent" || status === "Leave";

const toMinutes = (time: string) => {
  if (!/^\d{2}:\d{2}$/.test(time)) return null;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const minutesToTime = (totalMins: number) => {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMins));
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}:${m}`;
};

const toPercent = (minutes: number) =>
  Math.min(
    100,
    Math.max(0, ((minutes - AXIS_START) / (AXIS_END - AXIS_START)) * 100),
  );

const formatHours = (hours: number) => `${hours.toFixed(1)}h`;

const parseDate = (iso: string) => new Date(`${iso}T00:00:00`);

const toISO = (date: Date) => {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

const shiftDate = (iso: string, days: number) => {
  const date = parseDate(iso);
  date.setDate(date.getDate() + days);
  return toISO(date);
};

const formatDateTitle = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseDate(iso));

function calculateHoursWithSettings(
  checkIn: string,
  checkOut: string,
  status: AttendanceStatus,
  standardHours: number,
  lunchBreakMinutes: number,
) {
  const start = toMinutes(checkIn);
  const end = toMinutes(checkOut);

  if (isAway(status) || start === null || end === null || end <= start) {
    return { hoursWorked: 0, overtime: 0 };
  }

  const span = (end - start) / 60;
  const lunch =
    span > 5 && status !== "Half Day" ? lunchBreakMinutes / 60 : 0;
  const hoursWorked = Math.max(0, span - lunch);
  const overtime = Math.max(0, hoursWorked - standardHours);

  return {
    hoursWorked: Math.round(hoursWorked * 10) / 10,
    overtime: Math.round(overtime * 10) / 10,
  };
}

/* =========================================================
   PAGE
========================================================= */

export function AttendancePage() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? "";
  const canManage =
    isSystemAdmin(user) || hasModuleAccess(user, "attendance", 2);

  const { employees } = useEmployees();
  const { settings: timeSettings } = useTimeSettings();

  const activeEmployees = useMemo(
    () =>
      employees
        .filter((e) => e.status === "Active")
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name) || a.surname.localeCompare(b.surname),
        ),
    [employees],
  );

  const workStart = timeSettings.workStart || "08:00";
  const workEnd = timeSettings.workEnd || "17:00";
  const standardHours = timeSettings.standardHoursPerDay || 8;
  const lunchBreakMinutes = timeSettings.lunchBreakMinutes ?? 60;
  const lateAfterTime = useMemo(() => {
    const startMins = toMinutes(workStart) ?? 8 * 60;
    return minutesToTime(startMins + (timeSettings.lateGraceMinutes ?? 15));
  }, [workStart, timeSettings.lateGraceMinutes]);

  const [date, setDate] = useState(() => toISO(new Date()));
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("All");
  const [status, setStatus] = useState("All");
  const [openId, setOpenId] = useState<string | null>(null);

  // Supabase + Device API state
  const [dbLogs, setDbLogs] = useState<AttendanceLogRecord[]>([]);
  const [cards, setCards] = useState<RfidCardMapping[]>([]);
  const [deviceHealth, setDeviceHealth] = useState<DeviceApiHealth>({ ok: false });
  const [recentScans, setRecentScans] = useState<DeviceScanEvent[]>([]);
  const [liveSync, setLiveSync] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Modals
  const [showCardsModal, setShowCardsModal] = useState(false);
  const [prefillCardUid, setPrefillCardUid] = useState("");
  const [showApiUrlModal, setShowApiUrlModal] = useState(false);
  const [apiUrlDraft, setApiUrlDraft] = useState(getAttendanceApiBaseUrl);

  const fetchAndMerge = useCallback(
    async (pushRosterToDevice: boolean) => {
      if (!companyId) return;

      const [logs, cardRows, health] = await Promise.all([
        fetchAttendanceLogsByDate(companyId, date),
        fetchEmployeeRfidCards(companyId),
        checkAttendanceApiHealth(),
      ]);

      let mergedLogs = logs;
      let nextScans: DeviceScanEvent[] = [];

      if (health.ok) {
        if (pushRosterToDevice && activeEmployees.length > 0) {
          await syncEmployeesAndCardsToDeviceApi({
            employees: activeEmployees,
            cards: cardRows,
            lateAfter: lateAfterTime,
            standardHours,
            halfDayBelow: timeSettings.halfDayBelowHours,
            lunchBreakMinutes,
          });
        }

        const deviceSnap = await fetchDeviceAttendanceSnapshot(date);
        nextScans = deviceSnap.recentScans;

        if (deviceSnap.ok && deviceSnap.records.length > 0) {
          const empByNumber = new Map(
            activeEmployees.map((e) => [e.employeeNumber.toLowerCase(), e]),
          );
          const dbByEmpId = new Map(logs.map((l) => [l.employeeId, l]));
          const updates: Promise<AttendanceLogRecord>[] = [];

          for (const dRec of deviceSnap.records) {
            if (dRec.checkIn === "-" && dRec.status === "Absent") continue;
            const matchedEmp = empByNumber.get(
              dRec.employeeNumber.toLowerCase(),
            );
            if (!matchedEmp) continue;

            const existingDb = dbByEmpId.get(matchedEmp.id);
            const changed =
              !existingDb ||
              (existingDb.source === "rfid" &&
                (existingDb.checkIn !== dRec.checkIn ||
                  existingDb.checkOut !== dRec.checkOut ||
                  existingDb.status !== dRec.status ||
                  existingDb.hoursWorked !== dRec.hoursWorked));

            if (changed && existingDb?.source !== "manual") {
              updates.push(
                upsertAttendanceLogRow({
                  companyId,
                  employeeId: matchedEmp.id,
                  employeeNumber: matchedEmp.employeeNumber,
                  attendanceDate: date,
                  checkIn: dRec.checkIn,
                  checkOut: dRec.checkOut,
                  hoursWorked: dRec.hoursWorked,
                  overtime: dRec.overtime,
                  status: dRec.status,
                  source: "rfid",
                  deviceId: dRec.deviceId ?? "wokwi-reader-1",
                  cardUid: dRec.cardUid ?? "",
                  note: dRec.note ?? "",
                }),
              );
            }
          }

          if (updates.length > 0) {
            const saved = await Promise.all(updates);
            const savedMap = new Map(saved.map((s) => [s.employeeId, s]));
            mergedLogs = [
              ...logs.filter((l) => !savedMap.has(l.employeeId)),
              ...saved,
            ];
          }
        }
      }

      return { cardRows, health, nextScans, mergedLogs };
    },
    [
      companyId,
      date,
      activeEmployees,
      lateAfterTime,
      standardHours,
      timeSettings.halfDayBelowHours,
      lunchBreakMinutes,
    ],
  );

  const refreshAll = useCallback(
    async (pushRosterToDevice = false) => {
      if (!companyId) return;
      setSyncing(true);
      try {
        const res = await fetchAndMerge(pushRosterToDevice);
        if (res) {
          setCards(res.cardRows);
          setDeviceHealth(res.health);
          if (res.health.ok) setRecentScans(res.nextScans);
          setDbLogs(res.mergedLogs);
          setError("");
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load attendance data.",
        );
      } finally {
        setSyncing(false);
      }
    },
    [companyId, fetchAndMerge],
  );

  // Initial load + date change load (pushes company employee roster & card mappings to attendance_api)
  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;

    async function load() {
      try {
        const res = await fetchAndMerge(true);
        if (!cancelled && res) {
          setCards(res.cardRows);
          setDeviceHealth(res.health);
          if (res.health.ok) setRecentScans(res.nextScans);
          setDbLogs(res.mergedLogs);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load attendance data.",
          );
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId, fetchAndMerge]);

  // Live 4-second polling while Wokwi device API is online
  useEffect(() => {
    if (!liveSync || !deviceHealth.ok || !companyId) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetchAndMerge(false);
        if (!cancelled && res) {
          setCards(res.cardRows);
          setDeviceHealth(res.health);
          if (res.health.ok) setRecentScans(res.nextScans);
          setDbLogs(res.mergedLogs);
        }
      } catch {
        // Silent retry on next interval
      }
    }, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [liveSync, deviceHealth.ok, companyId, fetchAndMerge]);

  // Combine active employees with saved/scanned attendance logs for selected date
  const attendance = useMemo<AttendanceViewRecord[]>(() => {
    const logByEmp = new Map(dbLogs.map((l) => [l.employeeId, l]));
    return activeEmployees.map((emp) => {
      const log = logByEmp.get(emp.id);
      if (log) {
        return {
          id: log.id ?? `${date}-${emp.id}`,
          employeeId: emp.id,
          employeeNumber: emp.employeeNumber,
          name: `${emp.name} ${emp.surname}`.trim(),
          department: emp.department || "Unassigned",
          position: emp.jobTitle || emp.employmentType || "",
          date,
          checkIn: log.checkIn,
          checkOut: log.checkOut,
          hoursWorked: log.hoursWorked,
          overtime: log.overtime,
          status: log.status,
          source: log.source,
          deviceId: log.deviceId,
          cardUid: log.cardUid,
          note: log.note || undefined,
        };
      }

      return {
        id: `ABS-${date}-${emp.id}`,
        employeeId: emp.id,
        employeeNumber: emp.employeeNumber,
        name: `${emp.name} ${emp.surname}`.trim(),
        department: emp.department || "Unassigned",
        position: emp.jobTitle || emp.employmentType || "",
        date,
        checkIn: "-",
        checkOut: "-",
        hoursWorked: 0,
        overtime: 0,
        status: "Absent",
        source: "manual",
        note: "No attendance recorded",
      };
    });
  }, [activeEmployees, dbLogs, date]);

  const unknownRecentScan = useMemo(
    () =>
      recentScans.find(
        (scan) =>
          scan.action === "unknown" &&
          !cards.some((c) => c.cardUid === normalizeRfidUid(scan.uid)),
      ) ?? null,
    [recentScans, cards],
  );

  const departments = useMemo(
    () => ["All", ...new Set(attendance.map((record) => record.department))],
    [attendance],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();

    return attendance.filter((record) => {
      const matchesSearch =
        !query ||
        record.name.toLowerCase().includes(query) ||
        record.employeeNumber.toLowerCase().includes(query) ||
        record.department.toLowerCase().includes(query);

      const matchesDepartment =
        department === "All" || record.department === department;

      const matchesStatus = status === "All" || record.status === status;

      return matchesSearch && matchesDepartment && matchesStatus;
    });
  }, [attendance, search, department, status]);

  const checkedIn = useMemo(
    () =>
      filtered
        .filter((record) => !isAway(record.status))
        .sort(
          (a, b) =>
            (toMinutes(a.checkIn) ?? Infinity) -
            (toMinutes(b.checkIn) ?? Infinity),
        ),
    [filtered],
  );

  const notIn = useMemo(
    () =>
      filtered
        .filter((record) => isAway(record.status))
        .sort((a, b) => a.status.localeCompare(b.status)),
    [filtered],
  );

  const hasFilters =
    search.trim() !== "" || department !== "All" || status !== "All";

  const clearFilters = () => {
    setSearch("");
    setDepartment("All");
    setStatus("All");
  };

  const counts = {
    late: attendance.filter((r) => r.status === "Late").length,
    absent: attendance.filter((r) => r.status === "Absent").length,
    leave: attendance.filter((r) => r.status === "Leave").length,
    isIn: attendance.filter((r) => !isAway(r.status)).length,
  };

  const markAbsentPresent = async () => {
    if (!canManage || !companyId) return;
    const absentRows = attendance.filter((r) => r.status === "Absent");
    if (absentRows.length === 0) return;

    try {
      const saved = await Promise.all(
        absentRows.map((rec) =>
          upsertAttendanceLogRow({
            companyId,
            employeeId: rec.employeeId,
            employeeNumber: rec.employeeNumber,
            attendanceDate: date,
            checkIn: workStart,
            checkOut: "-",
            hoursWorked: 0,
            overtime: 0,
            status: "Present",
            source: "manual",
            note: "Marked present in register",
          }),
        ),
      );
      const savedIds = new Set(saved.map((s) => s.employeeId));
      setDbLogs((curr) => [
        ...curr.filter((l) => !savedIds.has(l.employeeId)),
        ...saved,
      ]);
      setNotice(`Marked ${saved.length} absent employee(s) present.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to update absent records.",
      );
    }
  };

  const saveRecord = async (updated: AttendanceViewRecord) => {
    if (!canManage || !companyId) return;
    try {
      const saved = await upsertAttendanceLogRow({
        companyId,
        employeeId: updated.employeeId,
        employeeNumber: updated.employeeNumber,
        attendanceDate: date,
        checkIn: updated.checkIn,
        checkOut: updated.checkOut,
        hoursWorked: updated.hoursWorked,
        overtime: updated.overtime,
        status: updated.status,
        source: "manual",
        note: updated.note ?? "",
      });
      setDbLogs((curr) => [
        ...curr.filter((l) => l.employeeId !== saved.employeeId),
        saved,
      ]);
      setOpenId(null);
      setNotice(`Updated attendance for ${updated.name}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save attendance row.",
      );
    }
  };

  const toggle = (id: string) =>
    setOpenId((current) => (current === id ? null : id));

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text)]">
            Attendance &amp; RFID Scanner
          </h1>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDate((current) => shiftDate(current, -1))}
              aria-label="Previous day"
              className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
            >
              <ChevronLeft size={17} />
            </button>

            <p className="min-w-[15rem] text-center text-sm font-medium text-[var(--color-text)]">
              {formatDateTitle(date)}
            </p>

            <button
              type="button"
              onClick={() => setDate((current) => shiftDate(current, 1))}
              aria-label="Next day"
              className="flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
            >
              <ChevronRight size={17} />
            </button>

            <Input
              type="date"
              aria-label="Go to date"
              value={date}
              onChange={(event) => {
                if (event.target.value) setDate(event.target.value);
              }}
              className="w-40"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            onClick={() => {
              setPrefillCardUid("");
              setShowCardsModal(true);
            }}
          >
            <CreditCard size={14} />
            RFID Cards ({cards.length})
          </Button>

          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            onClick={() => refreshAll(true)}
            disabled={syncing}
          >
            <RefreshCw size={14} className={syncing ? "animate-spin" : ""} />
            Sync Devices
          </Button>

          {canManage && (
            <Button
              variant="secondary"
              className="h-8 px-3 text-xs"
              onClick={markAbsentPresent}
              disabled={counts.absent === 0}
            >
              Mark absentees present
            </Button>
          )}
        </div>
      </header>

      {/* Wokwi / ESP32 Device Status Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              deviceHealth.ok
                ? "bg-[var(--color-success)]/15 text-[var(--color-success)]"
                : "bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]"
            }`}
          >
            {deviceHealth.ok ? <Wifi size={17} /> : <WifiOff size={17} />}
          </div>

          <div className="text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[var(--color-text)]">
                Wokwi ESP32 Attendance API:{" "}
                {deviceHealth.ok ? "Connected" : "Offline"}
              </span>
              {deviceHealth.ok && (
                <span className="rounded-full bg-[var(--color-success)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-success)]">
                  {deviceHealth.serverTime} · {deviceHealth.cardCount ?? 0}{" "}
                  card(s) loaded
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
              Endpoint:{" "}
              <span className="font-mono text-[var(--color-text-secondary)]">
                {getAttendanceApiBaseUrl()}/api/attendance/scan
              </span>
              {!deviceHealth.ok && deviceHealth.error
                ? ` — ${deviceHealth.error}`
                : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLiveSync((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              liveSync
                ? "border-[var(--color-brand)]/40 bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                : "border-[var(--color-border)] text-[var(--color-text-secondary)]"
            }`}
          >
            <Radio size={13} className={liveSync && deviceHealth.ok ? "animate-pulse" : ""} />
            {liveSync ? "Live Poll On" : "Live Poll Off"}
          </button>

          <Button
            variant="secondary"
            className="h-8 px-3 text-xs"
            onClick={() => {
              setApiUrlDraft(getAttendanceApiBaseUrl());
              setShowApiUrlModal(true);
            }}
          >
            <Settings2 size={13} />
            API URL
          </Button>
        </div>
      </div>

      {/* Unknown Wokwi RFID Card Alert */}
      {unknownRecentScan && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--color-warning)]/40 bg-[var(--color-warning)]/10 px-4 py-3 text-xs sm:flex-row sm:items-center">
          <div>
            <p className="font-semibold text-[var(--color-warning)]">
              Unassigned RFID Card Scanned: {unknownRecentScan.uid}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
              Scanned by {unknownRecentScan.deviceId} at{" "}
              {new Date(unknownRecentScan.timestamp).toLocaleTimeString()}.
              Assign this UID to an employee so future taps record check-in/out.
            </p>
          </div>
          {canManage && (
            <Button
              className="h-8 px-3 text-xs"
              onClick={() => {
                setPrefillCardUid(unknownRecentScan.uid);
                setShowCardsModal(true);
              }}
            >
              Assign UID {unknownRecentScan.uid}
            </Button>
          )}
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-4 py-2.5 text-xs text-[var(--color-success)]">
          {notice}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-2.5 text-xs text-[var(--color-danger)]">
          {error}
        </div>
      )}

      {/* Summary Counts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
            Checked In
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--color-text)]">
            {counts.isIn}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
            Late Arrivals
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--color-warning)]">
            {counts.late}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
            Absent
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--color-danger)]">
            {counts.absent}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
            On Leave
          </p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--color-text-secondary)]">
            {counts.leave}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative sm:w-72">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
          />

          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, number or department"
            className="pl-9"
          />
        </div>

        <FilterSelect
          label="Department"
          allLabel="All departments"
          value={department}
          options={departments.map((value) => ({ value, label: value }))}
          onChange={setDepartment}
          className="sm:w-48"
        />

        <FilterSelect
          label="Status"
          allLabel="Any status"
          value={status}
          options={(Object.keys(STATUS_LABEL) as AttendanceStatus[]).map(
            (value) => ({ value, label: STATUS_LABEL[value] }),
          )}
          onChange={setStatus}
          className="sm:w-40"
        />

        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="text-sm font-medium text-[var(--color-brand)] hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Checked in: timeline */}
      {checkedIn.length > 0 && (
        <section className="mt-6">
          <h2 className="flex items-baseline justify-between px-3 text-sm font-semibold text-[var(--color-brand)]">
            <span>Checked in</span>
            <span className="text-xs font-normal tabular-nums text-[var(--color-text-muted)]">
              {checkedIn.length}
            </span>
          </h2>

          {/* Hour scale */}
          <div className="mt-4 hidden gap-x-4 px-3 sm:grid sm:grid-cols-[12rem_minmax(0,1fr)_9.5rem]">
            <span />

            <div className="relative mx-3 h-5" aria-hidden="true">
              {TICKS.map((hour) => (
                <span
                  key={hour}
                  className="absolute top-0 -translate-x-1/2 text-xs tabular-nums text-[var(--color-text-muted)]"
                  style={{ left: `${toPercent(hour * 60)}%` }}
                >
                  {String(hour).padStart(2, "0")}
                </span>
              ))}
            </div>

            <span />
          </div>

          <ul>
            {checkedIn.map((record) => (
              <li key={record.id}>
                <button
                  type="button"
                  onClick={() => toggle(record.id)}
                  aria-expanded={openId === record.id}
                  className="grid w-full gap-x-4 gap-y-2 px-3 py-2.5 text-left transition-colors hover:bg-[var(--color-surface-hover)] sm:grid-cols-[12rem_minmax(0,1fr)_9.5rem] sm:items-center"
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 truncate text-sm font-medium text-[var(--color-text)]">
                      <span className="truncate">{record.name}</span>
                      {record.source === "rfid" && (
                        <span className="rounded bg-[var(--color-brand-soft)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--color-brand)]">
                          RFID
                        </span>
                      )}
                    </span>

                    <span className="block truncate text-xs text-[var(--color-text-secondary)]">
                      {record.employeeNumber}
                      {record.status !== "Present" && (
                        <span
                          className="ml-2 font-medium"
                          style={{ color: STATUS_COLOR[record.status] }}
                        >
                          {STATUS_LABEL[record.status]}
                        </span>
                      )}
                    </span>
                  </span>

                  <Track
                    record={record}
                    workStart={workStart}
                    workEnd={workEnd}
                  />

                  <span className="text-xs tabular-nums sm:text-right">
                    {toMinutes(record.checkIn) === null ? (
                      <span className="text-[var(--color-text-muted)]">
                        No times recorded
                      </span>
                    ) : (
                      <>
                        <span className="block text-[var(--color-text)]">
                          {record.checkIn} to{" "}
                          {toMinutes(record.checkOut) === null
                            ? "…"
                            : record.checkOut}
                        </span>

                        <span className="block text-[var(--color-text-muted)]">
                          {formatHours(record.hoursWorked)}
                          {record.overtime > 0 && (
                            <span className="ml-1.5 text-[var(--color-secondary)]">
                              +{formatHours(record.overtime)} overtime
                            </span>
                          )}
                        </span>
                      </>
                    )}
                  </span>
                </button>

                {openId === record.id && (
                  <RecordEditor
                    record={record}
                    standardHours={standardHours}
                    lunchBreakMinutes={lunchBreakMinutes}
                    canEdit={canManage}
                    onSave={saveRecord}
                    onCancel={() => setOpenId(null)}
                  />
                )}
              </li>
            ))}
          </ul>

          <div className="mt-8">
            <ul
              aria-label="Key to the timeline colors"
              className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 px-3 text-xs text-[var(--color-text-secondary)]"
            >
              {BAR_KEY.map((item) => (
                <li key={item.label} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-5 rounded-[2px]"
                    style={{
                      background: item.color,
                      opacity: item.faded ? 0.45 : 1,
                    }}
                  />
                  {item.label}
                </li>
              ))}

              <li className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-4 w-5 border-x border-[var(--color-border-strong)] bg-[var(--color-brand-soft)]"
                />
                Working day, {workStart} to {workEnd} (late after {lateAfterTime})
              </li>
            </ul>
          </div>
        </section>
      )}

      {/* Not in */}
      {notIn.length > 0 && (
        <section className="mt-10">
          <h2 className="flex items-baseline justify-between px-3 text-sm font-semibold text-[var(--color-danger)]/75">
            <span>Not in</span>
            <span className="text-xs font-normal tabular-nums text-[var(--color-text-muted)]">
              {notIn.length}
            </span>
          </h2>

          <ul className="mt-2">
            {notIn.map((record) => (
              <li key={record.id}>
                <button
                  type="button"
                  onClick={() => toggle(record.id)}
                  aria-expanded={openId === record.id}
                  className="grid w-full gap-x-4 gap-y-1 px-3 py-2.5 text-left transition-colors hover:bg-[var(--color-surface-hover)] sm:grid-cols-[12rem_minmax(0,1fr)]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-[var(--color-text)]">
                      {record.name}
                    </span>

                    <span className="block truncate text-xs text-[var(--color-text-secondary)]">
                      {record.employeeNumber} · {record.department}
                    </span>
                  </span>

                  <span className="text-sm">
                    <span
                      className="font-medium"
                      style={{ color: STATUS_COLOR[record.status] }}
                    >
                      {STATUS_LABEL[record.status]}
                    </span>

                    {record.note && (
                      <span className="block text-xs text-[var(--color-text-secondary)]">
                        {record.note}
                      </span>
                    )}
                  </span>
                </button>

                {openId === record.id && (
                  <RecordEditor
                    record={record}
                    standardHours={standardHours}
                    lunchBreakMinutes={lunchBreakMinutes}
                    canEdit={canManage}
                    onSave={saveRecord}
                    onCancel={() => setOpenId(null)}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Nothing to show */}
      {checkedIn.length === 0 && notIn.length === 0 && (
        <div className="py-20 text-center">
          <p className="text-sm font-medium text-[var(--color-text)]">
            {activeEmployees.length === 0
              ? "No active employees found"
              : "No one matches these filters"}
          </p>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 text-sm font-medium text-[var(--color-brand)] hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* RFID Cards Manager Modal */}
      {showCardsModal && (
        <RfidCardsModal
          companyId={companyId}
          employees={activeEmployees}
          cards={cards}
          recentScans={recentScans}
          initialUid={prefillCardUid}
          canManage={canManage}
          deviceOnline={deviceHealth.ok}
          onAssigned={async () => {
            await refreshAll(true);
          }}
          onClose={() => setShowCardsModal(false)}
        />
      )}

      {/* Configure Device API URL Modal */}
      {showApiUrlModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowApiUrlModal(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-6 shadow-2xl">
            <h3 className="text-sm font-semibold text-[var(--color-text)]">
              Attendance API URL
            </h3>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Point to your local <code className="text-[var(--color-brand)]">attendance_api</code> server (default{" "}
              <code>http://localhost:4000</code>) or your active ngrok tunnel URL.
            </p>
            <Input
              className="mt-4"
              value={apiUrlDraft}
              onChange={(e) => setApiUrlDraft(e.target.value)}
              placeholder="http://localhost:4000"
            />
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setShowApiUrlModal(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setAttendanceApiBaseUrl(apiUrlDraft);
                  setShowApiUrlModal(false);
                  refreshAll(true);
                }}
              >
                Save &amp; Connect
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   RFID CARDS MODAL
========================================================= */

function RfidCardsModal({
  companyId,
  employees,
  cards,
  recentScans,
  initialUid,
  canManage,
  deviceOnline,
  onAssigned,
  onClose,
}: {
  companyId: string;
  employees: ReturnType<typeof useEmployees>["employees"];
  cards: RfidCardMapping[];
  recentScans: DeviceScanEvent[];
  initialUid: string;
  canManage: boolean;
  deviceOnline: boolean;
  onAssigned: () => Promise<void>;
  onClose: () => void;
}) {
  const [selectedEmpId, setSelectedEmpId] = useState(employees[0]?.id ?? "");
  const [cardUid, setCardUid] = useState(initialUid);
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const empMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees],
  );

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || saving || !companyId) return;
    const emp = empMap.get(selectedEmpId);
    if (!emp) {
      setErrMsg("Select an employee.");
      return;
    }

    setSaving(true);
    setErrMsg("");
    setStatusMsg("");
    try {
      const assigned = await assignEmployeeRfidCard({
        companyId,
        employee: emp,
        cardUid,
      });
      setStatusMsg(
        `Assigned RFID UID ${assigned.cardUid} to ${emp.name} ${emp.surname}.`,
      );
      setCardUid("");
      await onAssigned();
    } catch (err) {
      setErrMsg(
        err instanceof Error ? err.message : "Failed to assign RFID card.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (card: RfidCardMapping) => {
    if (!canManage || !companyId) return;
    setErrMsg("");
    try {
      await deleteEmployeeRfidCard(companyId, card);
      await onAssigned();
    } catch (err) {
      setErrMsg(
        err instanceof Error ? err.message : "Failed to remove RFID card.",
      );
    }
  };

  const handleTestScan = async (uid: string) => {
    setErrMsg("");
    const res = await triggerDeviceScanSimulation(uid);
    if (res.ok) {
      setStatusMsg(res.message);
      await onAssigned();
    } else {
      setErrMsg(res.message);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
              <CreditCard size={17} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-text)]">
                Employee RFID Card Registry
              </h2>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Link MFRC522 / Wokwi card UIDs to employees
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close RFID cards modal"
            className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)]"
          >
            <X size={17} />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {canManage && (
            <form
              onSubmit={handleAssign}
              className="grid gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 sm:grid-cols-[1fr_1fr_auto]"
            >
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  Employee
                </span>
                <select
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="form-input"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} {emp.surname} ({emp.employeeNumber})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                  RFID Card UID (Hex)
                </span>
                <Input
                  value={cardUid}
                  onChange={(e) => setCardUid(e.target.value)}
                  placeholder="e.g. AABBCCDD"
                />
              </label>

              <div className="flex items-end">
                <Button type="submit" disabled={saving || !cardUid.trim()}>
                  Link Card
                </Button>
              </div>
            </form>
          )}

          {errMsg && (
            <p className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-2.5 text-xs text-[var(--color-danger)]">
              {errMsg}
            </p>
          )}

          {statusMsg && (
            <p className="rounded-xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-4 py-2.5 text-xs text-[var(--color-success)]">
              {statusMsg}
            </p>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              Assigned Cards ({cards.length})
            </h3>
            {cards.length === 0 ? (
              <p className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-6 text-center text-xs text-[var(--color-text-muted)]">
                No RFID cards linked yet. Link your Wokwi MFRC522 UID above.
              </p>
            ) : (
              <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)]">
                {cards.map((card) => {
                  const emp = empMap.get(card.employeeId);
                  return (
                    <div
                      key={card.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-[var(--color-brand)]">
                          {card.cardUid}
                        </span>
                        <span className="ml-2 font-medium text-[var(--color-text)]">
                          {emp
                            ? `${emp.name} ${emp.surname}`
                            : card.employeeNumber}
                        </span>
                        <span className="ml-2 text-[11px] text-[var(--color-text-muted)]">
                          ({card.employeeNumber})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {deviceOnline && canManage && (
                          <Button
                            variant="secondary"
                            className="h-8 px-3 text-xs"
                            onClick={() => handleTestScan(card.cardUid)}
                          >
                            Test Tap
                          </Button>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleDelete(card)}
                            aria-label={`Remove card ${card.cardUid}`}
                            className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-danger)]"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {recentScans.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Recent Device Scan Feed
              </h3>
              <div className="max-h-40 divide-y divide-[var(--color-border)] overflow-y-auto rounded-xl border border-[var(--color-border)] text-xs">
                {recentScans.slice(0, 8).map((scan) => (
                  <div
                    key={scan.id}
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <div>
                      <span className="font-mono text-[var(--color-brand)]">
                        {scan.uid}
                      </span>{" "}
                      <span className="text-[var(--color-text-secondary)]">
                        {scan.employeeName
                          ? `· ${scan.employeeName} — ${scan.message}`
                          : `· ${scan.message}`}
                      </span>
                    </div>
                    {scan.action === "unknown" && canManage && (
                      <button
                        type="button"
                        onClick={() => setCardUid(scan.uid)}
                        className="text-[11px] font-medium text-[var(--color-brand)] hover:underline"
                      >
                        Use UID
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   TIMELINE TRACK
========================================================= */

function Track({
  record,
  workStart,
  workEnd,
}: {
  record: AttendanceViewRecord;
  workStart: string;
  workEnd: string;
}) {
  const start = toMinutes(record.checkIn);
  const end = toMinutes(record.checkOut);
  const workStartMins = toMinutes(workStart) ?? 0;
  const workEndMins = toMinutes(workEnd) ?? 0;

  const color = STATUS_COLOR[record.status];

  let main: { left: number; width: number } | null = null;
  let overtime: { left: number; width: number } | null = null;

  if (start !== null) {
    const mainEnd = Math.max(
      start,
      end === null ? workEndMins : Math.min(end, workEndMins),
    );

    main = {
      left: toPercent(start),
      width: Math.max(0.8, toPercent(mainEnd) - toPercent(start)),
    };

    if (end !== null && end > workEndMins) {
      const overtimeStart = Math.max(start, workEndMins);
      overtime = {
        left: toPercent(overtimeStart),
        width: Math.max(0.8, toPercent(end) - toPercent(overtimeStart)),
      };
    }
  }

  return (
    <span className="relative mx-3 block h-6" aria-hidden="true">
      <span
        className="absolute inset-y-0 bg-[var(--color-brand-soft)]"
        style={{
          left: `${toPercent(workStartMins)}%`,
          width: `${Math.max(0, toPercent(workEndMins) - toPercent(workStartMins))}%`,
        }}
      />

      {TICKS.map((hour) => (
        <span
          key={hour}
          className="absolute inset-y-0 w-px bg-[var(--color-border)]"
          style={{ left: `${toPercent(hour * 60)}%` }}
        />
      ))}

      {main && (
        <span
          className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-[2px]"
          style={{
            left: `${main.left}%`,
            width: `${main.width}%`,
            background: color,
            opacity: end === null ? 0.45 : 1,
          }}
        />
      )}

      {overtime && (
        <span
          className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-[2px] bg-[var(--color-secondary)]"
          style={{
            left: `${overtime.left}%`,
            width: `${overtime.width}%`,
          }}
        />
      )}
    </span>
  );
}

/* =========================================================
   INLINE EDITOR
========================================================= */

function RecordEditor({
  record,
  standardHours,
  lunchBreakMinutes,
  canEdit,
  onSave,
  onCancel,
}: {
  record: AttendanceViewRecord;
  standardHours: number;
  lunchBreakMinutes: number;
  canEdit: boolean;
  onSave: (updated: AttendanceViewRecord) => void;
  onCancel: () => void;
}) {
  const [status, setStatus] = useState<AttendanceStatus>(record.status);
  const [checkIn, setCheckIn] = useState(
    record.checkIn === "-" ? "" : record.checkIn,
  );
  const [checkOut, setCheckOut] = useState(
    record.checkOut === "-" ? "" : record.checkOut,
  );
  const [note, setNote] = useState(record.note ?? "");
  const [error, setError] = useState("");

  const away = isAway(status);

  const save = () => {
    const start = toMinutes(checkIn);
    const end = toMinutes(checkOut);

    if (!away && start !== null && end !== null && end < start) {
      setError("Check out can't be before check in.");
      return;
    }

    const { hoursWorked, overtime } = calculateHoursWithSettings(
      checkIn,
      checkOut,
      status,
      standardHours,
      lunchBreakMinutes,
    );

    onSave({
      ...record,
      status,
      checkIn: away ? "-" : checkIn || "-",
      checkOut: away ? "-" : checkOut || "-",
      hoursWorked,
      overtime,
      source: "manual",
      note: note.trim() || undefined,
    });
  };

  return (
    <div className="mx-3 mb-4 mt-1 border-l-2 border-[var(--color-brand)] bg-[var(--color-surface-raised)] p-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="space-y-2">
          <span className="block text-xs font-medium text-[var(--color-text-secondary)]">
            Status
          </span>

          <FilterSelect
            label="Status"
            value={status}
            options={(Object.keys(STATUS_LABEL) as AttendanceStatus[]).map(
              (value) => ({ value, label: STATUS_LABEL[value] }),
            )}
            onChange={(value) => setStatus(value as AttendanceStatus)}
          />
        </label>

        <label className="space-y-2">
          <span className="block text-xs font-medium text-[var(--color-text-secondary)]">
            Check in
          </span>

          <Input
            type="time"
            value={checkIn}
            disabled={away || !canEdit}
            onChange={(event) => setCheckIn(event.target.value)}
          />
        </label>

        <label className="space-y-2">
          <span className="block text-xs font-medium text-[var(--color-text-secondary)]">
            Check out
          </span>

          <Input
            type="time"
            value={checkOut}
            disabled={away || !canEdit}
            onChange={(event) => setCheckOut(event.target.value)}
          />
        </label>
      </div>

      <label className="mt-4 block space-y-2">
        <span className="block text-xs font-medium text-[var(--color-text-secondary)]">
          Note
        </span>

        <textarea
          disabled={!canEdit}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          className="w-full resize-none rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-text)] outline-none transition-colors focus:border-[var(--color-brand)]"
        />
      </label>

      {error && (
        <p
          role="alert"
          className="mt-4 border-l-2 border-[var(--color-danger)] pl-3 text-sm text-[var(--color-danger)]"
        >
          {error}
        </p>
      )}

      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          {canEdit ? "Cancel" : "Close"}
        </Button>

        {canEdit && (
          <Button type="button" onClick={save}>
            Save
          </Button>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   FILTER SELECT
========================================================= */

function FilterSelect({
  label,
  allLabel,
  value,
  options,
  onChange,
  className = "",
}: {
  label: string;
  allLabel?: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full appearance-none truncate rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] pl-3 pr-8 text-sm text-[var(--color-text)] outline-none transition-colors focus:border-[var(--color-brand)]"
      >
        {allLabel && <option value="All">{allLabel}</option>}

        {options
          .filter((option) => option.value !== "All")
          .map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
      </select>

      <ChevronDown
        size={14}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
      />
    </div>
  );
}
