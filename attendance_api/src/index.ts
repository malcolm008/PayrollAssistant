import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";

type AttendanceStatus = "Present" | "Absent" | "Late" | "Leave" | "Half Day";

interface Employee {
  employeeNumber: string;
  name: string;
  department: string;
  position: string;
}

interface AttendanceRecord extends Employee {
  id: string;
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

interface RecentScanEvent {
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

interface ScanResult {
  status: number;
  body: Record<string, unknown>;
}

const PORT = Number(process.env.PORT ?? 4000);
const EXPECTED_DEVICE_KEY = process.env.DEVICE_KEY ?? process.env.API_KEY ?? "";
const TIMEZONE = process.env.APP_TIMEZONE ?? "Africa/Dar_es_Salaam";
const DUPLICATE_WINDOW_SECONDS = Number(process.env.DUPLICATE_WINDOW_SECONDS ?? 10);

const config = {
  lateAfter: process.env.LATE_AFTER ?? "08:15",
  standardHours: Number(process.env.STANDARD_HOURS ?? 8),
  halfDayBelow: Number(process.env.HALF_DAY_BELOW ?? 5),
  lunchBreakMinutes: Number(process.env.LUNCH_BREAK_MINUTES ?? 60),
};

const initialEmployees: Employee[] = [
  { employeeNumber: "EMP-0001", name: "John Mwangi", department: "Finance", position: "Accountant" },
  { employeeNumber: "EMP-0002", name: "Sarah Johnson", department: "Human Resources", position: "HR Manager" },
  { employeeNumber: "EMP-0003", name: "Michael Smith", department: "Information Technology", position: "Software Engineer" },
  { employeeNumber: "EMP-0004", name: "Amina Hassan", department: "Administration", position: "Administrator" },
  { employeeNumber: "EMP-0005", name: "David Mushi", department: "Operations", position: "Operations Officer" },
  { employeeNumber: "EMP-0006", name: "Grace Joseph", department: "Finance", position: "Finance Officer" },
];

const employees = new Map<string, Employee>(
  initialEmployees.map((e) => [e.employeeNumber, e]),
);

// card UID (uppercase hex, no separators) -> employee number
const cards = new Map<string, string>([
  ["AABBCCDD", "EMP-0001"],
  ["11223344", "EMP-0002"],
  ["55667788", "EMP-0003"],
  ["99AABBCC", "EMP-0004"],
  ["DDEEFF00", "EMP-0005"],
  ["01020304", "EMP-0006"],
]);

const records = new Map<string, AttendanceRecord>(); // key: "<date>:<employeeNumber>"
const lastScan = new Map<string, number>(); // employeeNumber -> epoch ms
const recentScans: RecentScanEvent[] = [];

let nextId = 1;
const makeId = () => `ATT-${String(nextId++).padStart(3, "0")}`;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const normalizeUid = (uid: string) =>
  uid.replace(/[^0-9a-fA-F]/g, "").toUpperCase();

const round1 = (n: number) => Math.round(n * 10) / 10;

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 0;
};

function parseScanTimestamp(rawTimestamp: unknown): Date {
  if (typeof rawTimestamp === "string" && rawTimestamp.trim()) {
    const parsed = new Date(rawTimestamp.trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

function formatDateTimeParts(d = new Date()): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  const hour = get("hour") === "24" ? "00" : get("hour");
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${hour}:${get("minute")}`,
  };
}

function recordScanEvent(event: Omit<RecentScanEvent, "id">) {
  recentScans.unshift({
    id: crypto.randomUUID(),
    ...event,
  });
  if (recentScans.length > 25) {
    recentScans.length = 25;
  }
}

/** Full register for a date: real records plus "Absent" rows for everyone else. */
function registerFor(date: string): AttendanceRecord[] {
  return Array.from(employees.values()).map(
    (emp) =>
      records.get(`${date}:${emp.employeeNumber}`) ?? {
        ...emp,
        id: `ABS-${date}-${emp.employeeNumber}`,
        date,
        checkIn: "-",
        checkOut: "-",
        hoursWorked: 0,
        overtime: 0,
        status: "Absent",
        note: "No attendance recorded",
      },
  );
}

/* ------------------------------------------------------------------ */
/* Core scan logic: first scan of the day = check in, second = out     */
/* ------------------------------------------------------------------ */

function processScan(
  rawUid: unknown,
  deviceId: string,
  rawTimestamp?: unknown,
): ScanResult {
  const uid = typeof rawUid === "string" ? normalizeUid(rawUid) : "";
  const scanDate = parseScanTimestamp(rawTimestamp);
  const { date, time } = formatDateTimeParts(scanDate);

  if (!uid) {
    return {
      status: 400,
      body: { ok: false, error: "uid / card_uid is required" },
    };
  }

  const employeeNumber = cards.get(uid);
  const employee = employeeNumber ? employees.get(employeeNumber) : undefined;
  if (!employee) {
    recordScanEvent({
      uid,
      deviceId,
      action: "unknown",
      statusCode: 404,
      message: "Unknown RFID card",
      timestamp: scanDate.toISOString(),
    });
    console.log(
      `[scan] UNKNOWN card ${uid} from ${deviceId} -> assign in Attendance page or POST /api/cards`,
    );
    return {
      status: 404,
      body: { ok: false, error: "Unknown card", uid, card_uid: uid },
    };
  }

  const nowMs = Date.now();
  const last = lastScan.get(employee.employeeNumber);
  if (last !== undefined && nowMs - last < DUPLICATE_WINDOW_SECONDS * 1000) {
    recordScanEvent({
      uid,
      deviceId,
      employeeNumber: employee.employeeNumber,
      employeeName: employee.name,
      action: "duplicate",
      statusCode: 429,
      message: "Duplicate scan ignored (debounce)",
      timestamp: scanDate.toISOString(),
    });
    return {
      status: 429,
      body: {
        ok: false,
        error: "Duplicate scan, please wait",
        employee: employee.name,
      },
    };
  }

  const key = `${date}:${employee.employeeNumber}`;
  const existing = records.get(key);

  // --- first scan of the day: check in ---
  if (!existing) {
    const late = toMinutes(time) > toMinutes(config.lateAfter);
    const record: AttendanceRecord = {
      ...employee,
      id: makeId(),
      date,
      checkIn: time,
      checkOut: "-",
      hoursWorked: 0,
      overtime: 0,
      status: late ? "Late" : "Present",
      deviceId,
      cardUid: uid,
      note: late ? `Arrived at ${time}` : undefined,
    };
    records.set(key, record);
    lastScan.set(employee.employeeNumber, nowMs);

    recordScanEvent({
      uid,
      deviceId,
      employeeNumber: employee.employeeNumber,
      employeeName: employee.name,
      action: "check_in",
      statusCode: 200,
      message: `Checked in at ${time} (${record.status})`,
      timestamp: scanDate.toISOString(),
    });

    console.log(
      `[scan] CHECK-IN  ${employee.name} (${employee.employeeNumber}) at ${time} (${record.status}) via ${deviceId}`,
    );
    return {
      status: 200,
      body: { ok: true, action: "check_in", employee: employee.name, record },
    };
  }

  // --- already completed for today ---
  if (existing.checkOut !== "-") {
    recordScanEvent({
      uid,
      deviceId,
      employeeNumber: employee.employeeNumber,
      employeeName: employee.name,
      action: "already_out",
      statusCode: 409,
      message: `Already checked out at ${existing.checkOut}`,
      timestamp: scanDate.toISOString(),
    });
    return {
      status: 409,
      body: {
        ok: false,
        error: "Already checked out today",
        employee: employee.name,
        record: existing,
      },
    };
  }

  // --- second scan: check out ---
  const spanHours = Math.max(
    0,
    (toMinutes(time) - toMinutes(existing.checkIn)) / 60,
  );
  const lunchHours = spanHours > 5 ? config.lunchBreakMinutes / 60 : 0;
  const hours = round1(Math.max(0, spanHours - lunchHours));

  existing.checkOut = time;
  existing.hoursWorked = hours;
  existing.overtime = round1(Math.max(0, hours - config.standardHours));
  existing.deviceId = deviceId;
  existing.cardUid = uid;
  if (hours < config.halfDayBelow) {
    existing.status = "Half Day";
  }

  lastScan.set(employee.employeeNumber, nowMs);

  recordScanEvent({
    uid,
    deviceId,
    employeeNumber: employee.employeeNumber,
    employeeName: employee.name,
    action: "check_out",
    statusCode: 200,
    message: `Checked out at ${time} (${hours}h)`,
    timestamp: scanDate.toISOString(),
  });

  console.log(
    `[scan] CHECK-OUT ${employee.name} (${employee.employeeNumber}) at ${time}, ${hours}h (${existing.status}) via ${deviceId}`,
  );
  return {
    status: 200,
    body: { ok: true, action: "check_out", employee: employee.name, record: existing },
  };
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */

const corsOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((s) => s.trim())
  : ["http://localhost:5173", "http://localhost:4173", "http://127.0.0.1:5173"];

const app = express();
app.use(
  cors({
    origin: corsOrigins.includes("*") ? true : corsOrigins,
    allowedHeaders: [
      "Content-Type",
      "X-Device-Key",
      "X-Api-Key",
      "ngrok-skip-browser-warning",
    ],
  }),
);
app.use(express.json());
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl}`);
  next();
});

// Optional shared secret for the device. Supports X-Device-Key (Wokwi sketch) & X-Api-Key.
function requireDeviceKey(req: Request, res: Response, next: NextFunction) {
  if (EXPECTED_DEVICE_KEY) {
    const supplied =
      req.header("x-device-key") ?? req.header("x-api-key") ?? "";
    if (supplied !== EXPECTED_DEVICE_KEY) {
      res.status(401).json({ ok: false, error: "Invalid or missing device key" });
      return;
    }
  }
  next();
}

app.get("/api/health", (_req, res) => {
  const { date, time } = formatDateTimeParts();
  res.json({
    ok: true,
    serverDate: date,
    serverTime: time,
    timezone: TIMEZONE,
    employeeCount: employees.size,
    cardCount: cards.size,
    config,
  });
});

// Called by Wokwi ESP32 ({ deviceId, uid, timestamp }) or legacy { device_id, card_uid }
app.post("/api/attendance/scan", requireDeviceKey, (req, res) => {
  const rawDeviceId = req.body?.deviceId ?? req.body?.device_id;
  const deviceId =
    typeof rawDeviceId === "string" && rawDeviceId.trim()
      ? rawDeviceId.trim()
      : "wokwi-reader-1";
  const rawUid = req.body?.uid ?? req.body?.card_uid ?? req.body?.cardUid;
  const result = processScan(rawUid, deviceId, req.body?.timestamp);
  res.status(result.status).json(result.body);
});

// Used by the frontend: full register for a date (default today)
app.get("/api/attendance", (req, res) => {
  const q = req.query.date;
  const date =
    typeof q === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q)
      ? q
      : formatDateTimeParts().date;
  res.json({ date, records: registerFor(date) });
});

// Aggregated summary for a date range & optional employeeNumber (for Payroll Input sync)
app.get("/api/attendance/summary", (req, res) => {
  const today = formatDateTimeParts().date;
  const from =
    typeof req.query.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.from)
      ? req.query.from
      : today;
  const to =
    typeof req.query.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.to)
      ? req.query.to
      : today;
  const employeeNumber =
    typeof req.query.employeeNumber === "string"
      ? req.query.employeeNumber.trim().toLowerCase()
      : "";

  const matched = Array.from(records.values()).filter((rec) => {
    if (rec.date < from || rec.date > to) return false;
    if (employeeNumber && rec.employeeNumber.toLowerCase() !== employeeNumber) {
      return false;
    }
    return true;
  });

  res.json({ from, to, records: matched });
});

app.get("/api/scans/recent", (_req, res) => {
  res.json({ scans: recentScans });
});

app.get("/api/employees", (_req, res) => {
  res.json(
    Array.from(employees.values()).map((e) => ({
      ...e,
      cards: [...cards.entries()]
        .filter(([, num]) => num === e.employeeNumber)
        .map(([uid]) => uid),
    })),
  );
});

// Sync active company employees, RFID cards, and attendance rules from the web app
app.post("/api/employees/sync", (req, res) => {
  const incomingEmployees = Array.isArray(req.body?.employees)
    ? (req.body.employees as Employee[])
    : [];

  if (incomingEmployees.length > 0) {
    employees.clear();
    for (const emp of incomingEmployees) {
      if (emp?.employeeNumber && emp?.name) {
        employees.set(emp.employeeNumber, {
          employeeNumber: emp.employeeNumber,
          name: emp.name,
          department: emp.department ?? "",
          position: emp.position ?? "",
        });
      }
    }
  }

  const incomingCards = Array.isArray(req.body?.cards)
    ? (req.body.cards as Array<{ uid?: string; card_uid?: string; employeeNumber?: string; employee_number?: string }>)
    : [];

  for (const c of incomingCards) {
    const uid = normalizeUid(String(c.uid ?? c.card_uid ?? ""));
    const empNo = String(c.employeeNumber ?? c.employee_number ?? "").trim();
    if (uid && empNo && employees.has(empNo)) {
      cards.set(uid, empNo);
    }
  }

  if (req.body?.config && typeof req.body.config === "object") {
    const c = req.body.config as Partial<typeof config>;
    if (typeof c.lateAfter === "string" && /^\d{2}:\d{2}$/.test(c.lateAfter)) {
      config.lateAfter = c.lateAfter;
    }
    if (typeof c.standardHours === "number" && c.standardHours > 0) {
      config.standardHours = c.standardHours;
    }
    if (typeof c.halfDayBelow === "number" && c.halfDayBelow >= 0) {
      config.halfDayBelow = c.halfDayBelow;
    }
    if (typeof c.lunchBreakMinutes === "number" && c.lunchBreakMinutes >= 0) {
      config.lunchBreakMinutes = c.lunchBreakMinutes;
    }
  }

  res.json({
    ok: true,
    employeeCount: employees.size,
    cardCount: cards.size,
    config,
  });
});

app.get("/api/cards", (_req, res) => {
  res.json({
    cards: [...cards.entries()].map(([uid, employeeNumber]) => ({
      uid,
      employeeNumber,
      employeeName: employees.get(employeeNumber)?.name ?? "",
    })),
  });
});

// Link a card UID to an employee (accepts { uid, employeeNumber } and { card_uid, employee_number })
app.post("/api/cards", (req, res) => {
  const rawUid = req.body?.uid ?? req.body?.card_uid ?? req.body?.cardUid;
  const rawEmp = req.body?.employeeNumber ?? req.body?.employee_number;
  const uid = typeof rawUid === "string" ? normalizeUid(rawUid) : "";
  const employeeNumber = typeof rawEmp === "string" ? rawEmp.trim() : "";

  if (!uid || !employeeNumber || !employees.has(employeeNumber)) {
    res.status(400).json({
      ok: false,
      error: "Valid uid and employeeNumber are required (sync employees first).",
    });
    return;
  }

  cards.set(uid, employeeNumber);
  res.json({
    ok: true,
    uid,
    card_uid: uid,
    employeeNumber,
    employee_number: employeeNumber,
  });
});

app.delete("/api/cards/:uid", (req, res) => {
  const uid = normalizeUid(req.params.uid ?? "");
  const existed = cards.delete(uid);
  res.json({ ok: true, deleted: existed, uid });
});

// Dev helper: wipe all attendance records so you can test from scratch
app.delete("/api/attendance", (_req, res) => {
  const count = records.size;
  records.clear();
  lastScan.clear();
  recentScans.length = 0;
  res.json({ ok: true, cleared: count });
});

// Dev helper: scan from the browser address bar, e.g. /api/dev/scan/AABBCCDD
if (process.env.NODE_ENV !== "production") {
  app.get("/api/dev/scan/:uid", (req, res) => {
    const result = processScan(req.params.uid, "browser-test");
    res.status(result.status).json(result.body);
  });
}

// Error handler (bad JSON etc.)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  void _next;
  if (err instanceof SyntaxError) {
    res.status(400).json({ ok: false, error: "Invalid JSON body" });
    return;
  }
  console.error(err);
  res.status(500).json({ ok: false, error: "Server error" });
});

app.listen(PORT, () => {
  const { date, time } = formatDateTimeParts();
  console.log(`Attendance API listening on http://localhost:${PORT}`);
  console.log(`Server time: ${date} ${time} (${TIMEZONE}), late after ${config.lateAfter}`);
  console.log(
    EXPECTED_DEVICE_KEY
      ? "Device key required (X-Device-Key / X-Api-Key) for /api/attendance/scan"
      : "No device key set (dev testing mode)",
  );
});