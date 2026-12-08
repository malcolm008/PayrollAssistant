import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ClockFading,
  FileText,
  Loader2,
  Search,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";

import { ROLES } from "../../data/roles";
import { useAuth } from "../../hooks/useAuth";
import { useEmployees } from "../../hooks/useEmployees";
import { useLeaveTypes } from "../../hooks/useLeaveTypes";
import { useTimeSettings, type TimeSettings } from "../../hooks/useTimeSettings";
import {
  canApproveTask,
  hasModuleAccess,
  isSystemAdmin,
} from "../../lib/permissions";
import { fetchCompanyApproversDirectory } from "../../services/approvingManagers";
import {
  createLeaveApplicationRow,
  fetchLeaveWorkspaceData,
  saveLeaveCalendarMonth,
  updateLeaveApplicationStatusRow,
} from "../../services/leave";
import type { CompanyApproverSummary } from "../../types/approvingManager";
import type { Employee } from "../../types/employees";
import type {
  CalendarDay,
  CalendarDayStatus,
  LeaveApplicationRecord,
  LeaveApplicationStatus,
  LeaveType,
} from "../../types/leave";

type LeaveOperation =
  | "calendar"
  | "approvers"
  | "application"
  | "outstanding"
  | null;

function getInitialMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function toLocalIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createDefaultCalendar(
  month: string,
  timeSettings?: TimeSettings,
): CalendarDay[] {
  const [year, monthNum] = month.split("-").map(Number);
  if (!year || !monthNum) return [];

  const totalDays = new Date(year, monthNum, 0).getDate();
  const workingDaysSet = new Set(
    timeSettings?.workingDays ?? [1, 2, 3, 4, 5],
  );
  const holidays = timeSettings?.holidays ?? [];

  const result: CalendarDay[] = [];

  for (let day = 1; day <= totalDays; day++) {
    const d = new Date(year, monthNum - 1, day);
    const weekday = d.getDay();
    const mm = String(monthNum).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    const date = `${year}-${mm}-${dd}`;
    const mmdd = `${mm}-${dd}`;

    const matchedHoliday = holidays.find(
      (h) => h.date === date || (h.repeatsYearly && h.date.slice(5) === mmdd),
    );

    if (matchedHoliday) {
      result.push({
        date,
        status: "holiday",
        label: matchedHoliday.name,
      });
    } else if (workingDaysSet.has(weekday)) {
      result.push({
        date,
        status: "working",
      });
    } else {
      result.push({
        date,
        status: "resting",
      });
    }
  }

  return result;
}

function calculateWorkingDays(
  fromDate: string,
  toDate: string,
  calendar: Record<string, CalendarDay[]>,
  timeSettings?: TimeSettings,
): number {
  if (!fromDate || !toDate) return 0;

  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return 0;
  }

  const workingDaysSet = new Set(
    timeSettings?.workingDays ?? [1, 2, 3, 4, 5],
  );
  const holidays = timeSettings?.holidays ?? [];

  let count = 0;
  const cursor = new Date(start);

  while (cursor <= end) {
    const dateString = toLocalIso(cursor);
    const month = dateString.slice(0, 7);
    const configuredDay = calendar[month]?.find(
      (day) => day.date === dateString,
    );

    if (configuredDay) {
      if (configuredDay.status === "working") {
        count++;
      }
    } else {
      const mmdd = dateString.slice(5);
      const isHoliday = holidays.some(
        (h) =>
          h.date === dateString ||
          (h.repeatsYearly && h.date.slice(5) === mmdd),
      );
      if (!isHoliday && workingDaysSet.has(cursor.getDay())) {
        count++;
      }
    }

    cursor.setDate(cursor.getDate() + 1);
  }

  return count;
}

export function DashboardLeaveWorkspace() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? "";
  const { employees } = useEmployees();
  const { leaveTypes } = useLeaveTypes();
  const { settings: timeSettings } = useTimeSettings();

  const [openOperation, setOpenOperation] = useState<LeaveOperation>(null);
  const [calendar, setCalendar] = useState<Record<string, CalendarDay[]>>({});
  const [applications, setApplications] = useState<LeaveApplicationRecord[]>(
    [],
  );
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const data = await fetchLeaveWorkspaceData(companyId);
        if (!cancelled) {
          setCalendar(data.calendar);
          setApplications(data.applications);
          setLoadError("");
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to load leave workspace data.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadedCompanyId(companyId);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const canManageLeave =
    isSystemAdmin(user) || hasModuleAccess(user, "leave", 2);
  const canApproveLeave = canApproveTask(user, "leave");

  const activeEmployees = useMemo(
    () =>
      employees
        .filter((e) => e.status === "Active")
        .sort(
          (a, b) =>
            a.surname.localeCompare(b.surname) || a.name.localeCompare(b.name),
        ),
    [employees],
  );

  const activeLeaveTypes = useMemo(
    () => leaveTypes.filter((t) => t.active),
    [leaveTypes],
  );

  const pendingCount = useMemo(
    () => applications.filter((a) => a.status === "Pending").length,
    [applications],
  );

  const handleSaveCalendar = async (month: string, days: CalendarDay[]) => {
    const saved = await saveLeaveCalendarMonth(
      companyId,
      month,
      days,
      user?.id,
    );
    setCalendar((current) => ({
      ...current,
      [month]: saved,
    }));
  };

  const handleCreateApplication = async (input: {
    employeeId: string;
    leaveTypeId?: string | null;
    leaveTypeName: string;
    deductFromBalance: boolean;
    fromDate: string;
    toDate: string;
    days: number;
    reason: string;
  }) => {
    const created = await createLeaveApplicationRow(companyId, input);
    setApplications((current) => [created, ...current]);
  };

  const handleReviewApplication = async (
    id: string,
    status: "Approved" | "Rejected" | "Cancelled",
    rejectionReason?: string,
  ) => {
    const updated = await updateLeaveApplicationStatusRow(
      companyId,
      id,
      status,
      {
        reviewedByName: user?.name,
        rejectionReason,
      },
    );
    setApplications((current) =>
      current.map((app) => (app.id === id ? updated : app)),
    );
  };

  return (
    <>
      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-text)]">
                Leave Operations
              </h2>

              <span className="rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
                4
              </span>

              {pendingCount > 0 && (
                <span className="rounded-full bg-[var(--color-warning)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-warning)]">
                  {pendingCount} pending
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Calendar setup, leave approvers, applications, and leave balances
            </p>
          </div>
        </div>

        {loadError && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
            <AlertCircle size={15} className="shrink-0" />
            {loadError}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <LeaveOperationButton
            title="Edit Calendar"
            description="Configure working days, rest days, and public holidays"
            icon={CalendarDays}
            onClick={() => setOpenOperation("calendar")}
          />

          <LeaveOperationButton
            title="Approving Managers"
            description="View authorized leave approvers"
            icon={Users}
            onClick={() => setOpenOperation("approvers")}
          />

          <LeaveOperationButton
            title="Apply for Leave"
            description="Submit employee leave requests"
            icon={FileText}
            onClick={() => setOpenOperation("application")}
          />

          <LeaveOperationButton
            title="Outstanding Leave"
            description="View balances and review pending leave"
            icon={ClockFading}
            onClick={() => setOpenOperation("outstanding")}
          />
        </div>
      </section>

      {openOperation === "calendar" && (
        <LeaveCalendarModal
          calendar={calendar}
          timeSettings={timeSettings}
          canEdit={canManageLeave}
          loading={loading}
          onClose={() => setOpenOperation(null)}
          onSave={async (month, days) => {
            await handleSaveCalendar(month, days);
            setOpenOperation(null);
          }}
        />
      )}

      {openOperation === "approvers" && (
        <LeaveApproversModal onClose={() => setOpenOperation(null)} />
      )}

      {openOperation === "application" && (
        <LeaveApplicationModal
          employees={activeEmployees}
          leaveTypes={activeLeaveTypes}
          calendar={calendar}
          timeSettings={timeSettings}
          applications={applications}
          canSubmit={canManageLeave}
          onClose={() => setOpenOperation(null)}
          onSubmit={async (input) => {
            await handleCreateApplication(input);
            setOpenOperation(null);
          }}
        />
      )}

      {openOperation === "outstanding" && (
        <OutstandingLeaveModal
          employees={activeEmployees}
          applications={applications}
          canApprove={canApproveLeave}
          canManage={canManageLeave}
          loading={loading}
          onReview={handleReviewApplication}
          onClose={() => setOpenOperation(null)}
        />
      )}
    </>
  );
}

/* =========================================================
   OPERATION BUTTON
========================================================= */

interface LeaveOperationButtonProps {
  title: string;
  description: string;
  icon: React.ElementType;
  onClick: () => void;
}

function LeaveOperationButton({
  title,
  description,
  icon: Icon,
  onClick,
}: LeaveOperationButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--color-brand)]/40 hover:bg-[var(--color-surface-hover)] hover:shadow-lg"
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-brand-soft)]">
        <Icon size={17} className="text-[var(--color-brand)]" />
      </div>

      <div className="mt-3">
        <h3 className="text-sm font-semibold text-[var(--color-text)]">
          {title}
        </h3>

        {description && (
          <p className="mt-1 text-[11px] leading-5 text-[var(--color-text-muted)]">
            {description}
          </p>
        )}
      </div>
    </button>
  );
}

/* =========================================================
   MODAL SHELL
========================================================= */

interface LeaveModalProps {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}

function LeaveModal({
  title,
  icon: Icon,
  children,
  onClose,
  wide = false,
}: LeaveModalProps) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        className={`max-h-[90vh] w-full overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl ${
          wide ? "max-w-4xl" : "max-w-2xl"
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-brand-soft)]">
              <Icon size={16} className="text-[var(--color-brand)]" />
            </div>

            <h2 className="text-sm font-semibold text-[var(--color-text)]">
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <X size={17} />
          </button>
        </div>

        <div className="max-h-[calc(90vh-90px)] overflow-y-auto p-5">
          {children}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   LEAVE CALENDAR MODAL
========================================================= */

interface LeaveCalendarModalProps {
  calendar: Record<string, CalendarDay[]>;
  timeSettings: TimeSettings;
  canEdit: boolean;
  loading: boolean;
  onClose: () => void;
  onSave: (month: string, days: CalendarDay[]) => Promise<void>;
}

function LeaveCalendarModal({
  calendar,
  timeSettings,
  canEdit,
  loading,
  onClose,
  onSave,
}: LeaveCalendarModalProps) {
  const initialMonth = getInitialMonth();

  const [month, setMonth] = useState(initialMonth);
  const [editedDays, setEditedDays] = useState<CalendarDay[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const days = useMemo(() => {
    if (editedDays) return editedDays;
    return calendar[month]?.length
      ? calendar[month]
      : createDefaultCalendar(month, timeSettings);
  }, [editedDays, calendar, month, timeSettings]);

  const handleMonthChange = (nextMonth: string) => {
    if (!nextMonth) return;
    setMonth(nextMonth);
    setEditedDays(null);
    setError("");
  };

  const resetToDefaults = () => {
    setEditedDays(createDefaultCalendar(month, timeSettings));
    setError("");
  };

  const workingDays = days.filter((day) => day.status === "working").length;
  const restingDays = days.filter((day) => day.status === "resting").length;
  const holidays = days.filter((day) => day.status === "holiday").length;

  const [yearNum, monthNum] = month.split("-").map(Number);
  const leadingBlanks = (new Date(yearNum, monthNum - 1, 1).getDay() + 6) % 7;

  const updateDay = (
    date: string,
    status: CalendarDayStatus,
    label?: string,
  ) => {
    setEditedDays((current) => {
      const base =
        current ??
        (calendar[month]?.length
          ? calendar[month]
          : createDefaultCalendar(month, timeSettings));

      return base.map((day) =>
        day.date === date
          ? {
              ...day,
              status,
              label: status === "holiday" ? (label ?? day.label) : undefined,
            }
          : day,
      );
    });
  };

  const handleSaveClick = async () => {
    if (!canEdit || saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave(month, days);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save leave calendar.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <LeaveModal
      title="Edit Leave Calendar"
      icon={CalendarDays}
      onClose={onClose}
      wide
    >
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2
            size={22}
            className="animate-spin text-[var(--color-text-muted)]"
          />
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  Calendar Month
                </label>

                <input
                  type="month"
                  value={month}
                  onChange={(event) => handleMonthChange(event.target.value)}
                  className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 py-2 text-sm text-[var(--color-text)] outline-none transition-colors focus:border-[var(--color-brand)]"
                />
              </div>

              {canEdit && (
                <button
                  type="button"
                  onClick={resetToDefaults}
                  className="rounded-xl border border-[var(--color-border)] px-3 py-2 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                >
                  Seed from Time Settings
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <CalendarStat label="Working" value={workingDays} />
              <CalendarStat label="Resting" value={restingDays} />
              <CalendarStat label="Holidays" value={holidays} />
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
              <div
                key={day}
                className="py-1 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]"
              >
                {day}
              </div>
            ))}

            {Array.from({ length: leadingBlanks }).map((_, idx) => (
              <div key={`blank-${idx}`} aria-hidden="true" />
            ))}

            {days.map((day) => (
              <CalendarDayEditor
                key={day.date}
                day={day}
                disabled={!canEdit || saving}
                onChange={updateDay}
              />
            ))}
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
              {error}
            </div>
          )}

          <div className="mt-6 flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-5">
            <span className="text-[11px] text-[var(--color-text-muted)]">
              {calendar[month]
                ? "Custom calendar saved for this month."
                : "Using defaults from company Time Settings."}
            </span>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="rounded-xl border border-[var(--color-border)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
              >
                {canEdit ? "Cancel" : "Close"}
              </button>

              {canEdit && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveClick}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-brand)] px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-[var(--color-brand-hover)] disabled:opacity-50"
                >
                  {saving && <Loader2 size={13} className="animate-spin" />}
                  Save Calendar
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </LeaveModal>
  );
}

interface CalendarDayEditorProps {
  day: CalendarDay;
  disabled?: boolean;
  onChange: (
    date: string,
    status: CalendarDayStatus,
    label?: string,
  ) => void;
}

function CalendarDayEditor({
  day,
  disabled,
  onChange,
}: CalendarDayEditorProps) {
  const [showHolidayInput, setShowHolidayInput] = useState(false);

  const dayNumber = Number(day.date.split("-")[2]);

  const statusClasses: Record<CalendarDayStatus, string> = {
    working: "border-[var(--color-success)]/30 bg-[var(--color-success)]/10",
    resting: "border-[var(--color-border)] bg-[var(--color-surface)]",
    holiday: "border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10",
  };

  return (
    <div
      className={`relative min-h-[82px] rounded-xl border p-2 ${statusClasses[day.status]}`}
    >
      <div className="flex items-start justify-between">
        <span className="text-xs font-semibold text-[var(--color-text)]">
          {dayNumber}
        </span>

        {day.status === "holiday" && (
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-warning)]" />
        )}
      </div>

      <select
        disabled={disabled}
        value={day.status}
        onChange={(event) => {
          const value = event.target.value as CalendarDayStatus;

          if (value === "holiday") {
            setShowHolidayInput(true);
            onChange(day.date, "holiday", day.label || "Holiday");
          } else {
            setShowHolidayInput(false);
            onChange(day.date, value);
          }
        }}
        className="mt-2 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-1.5 py-1 text-[10px] text-[var(--color-text)] outline-none disabled:opacity-60"
      >
        <option value="working">Working</option>
        <option value="resting">Resting</option>
        <option value="holiday">Holiday</option>
      </select>

      {day.label && !showHolidayInput && (
        <p className="mt-1 truncate text-[9px] text-[var(--color-warning)]">
          {day.label}
        </p>
      )}

      {showHolidayInput && !disabled && (
        <input
          autoFocus
          placeholder="Holiday name"
          defaultValue={day.label ?? ""}
          onBlur={(event) => {
            onChange(day.date, "holiday", event.target.value || "Holiday");
            setShowHolidayInput(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              onChange(
                day.date,
                "holiday",
                event.currentTarget.value || "Holiday",
              );
              setShowHolidayInput(false);
            } else if (event.key === "Escape") {
              setShowHolidayInput(false);
            }
          }}
          className="mt-1 w-full rounded border border-[var(--color-warning)]/40 bg-[var(--color-surface)] px-1 py-0.5 text-[10px] text-[var(--color-text)] outline-none"
        />
      )}
    </div>
  );
}

function CalendarStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 py-2">
      <p className="text-[9px] uppercase tracking-wider text-[var(--color-text-muted)]">
        {label}
      </p>

      <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--color-text)]">
        {value}
      </p>
    </div>
  );
}

/* =========================================================
   LEAVE APPROVERS MODAL
========================================================= */

interface LeaveApproversModalProps {
  onClose: () => void;
}

function LeaveApproversModal({ onClose }: LeaveApproversModalProps) {
  const { user } = useAuth();
  const canAdmin = isSystemAdmin(user);

  const [approvers, setApprovers] = useState<CompanyApproverSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setError(null);
      try {
        const rows = await fetchCompanyApproversDirectory("leave");
        if (!cancelled) {
          setApprovers(rows);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load leave approvers.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <LeaveModal title="Leave Approving Managers" icon={Users} onClose={onClose}>
      {loading && (
        <div className="flex items-center justify-center py-14">
          <Loader2
            size={22}
            className="animate-spin text-[var(--color-text-muted)]"
          />
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 p-4 text-xs text-[var(--color-danger)]">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="space-y-3">
          {approvers.length === 0 ? (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-6 text-center">
              <ShieldCheck
                size={24}
                className="mx-auto mb-2 text-[var(--color-text-muted)]"
              />
              <p className="text-xs font-medium text-[var(--color-text)]">
                No dedicated leave approvers assigned yet
              </p>
              <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                System Administrators can authorize leave approvers under System
                Administration → Approving Managers.
              </p>
            </div>
          ) : (
            approvers.map((approver) => (
              <div
                key={approver.id}
                className="flex items-center justify-between rounded-xl border border-[var(--color-brand)]/30 bg-[var(--color-brand-soft)] p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-brand)]/15">
                    <ShieldCheck
                      size={15}
                      className="text-[var(--color-brand)]"
                    />
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[var(--color-text)]">
                      {approver.fullName}
                    </p>

                    <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                      {ROLES[approver.role]?.label ?? approver.role}
                      {approver.notes ? ` · ${approver.notes}` : ""}
                    </p>
                  </div>
                </div>

                <span className="rounded-full bg-[var(--color-success)]/15 px-2.5 py-1 text-[10px] font-semibold text-[var(--color-success)]">
                  Authorized
                </span>
              </div>
            ))
          )}

          <p className="pt-2 text-[11px] text-[var(--color-text-muted)]">
            {canAdmin
              ? "Manage leave approvers under System Administration → Approving Managers."
              : "Leave approving managers are configured by System Administrator."}
          </p>
        </div>
      )}

      <div className="mt-6 flex justify-end border-t border-[var(--color-border)] pt-5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-[var(--color-border)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
        >
          Close
        </button>
      </div>
    </LeaveModal>
  );
}

/* =========================================================
   LEAVE APPLICATION MODAL
========================================================= */

interface LeaveApplicationModalProps {
  employees: Employee[];
  leaveTypes: LeaveType[];
  calendar: Record<string, CalendarDay[]>;
  timeSettings: TimeSettings;
  applications: LeaveApplicationRecord[];
  canSubmit: boolean;
  onClose: () => void;
  onSubmit: (input: {
    employeeId: string;
    leaveTypeId?: string | null;
    leaveTypeName: string;
    deductFromBalance: boolean;
    fromDate: string;
    toDate: string;
    days: number;
    reason: string;
  }) => Promise<void>;
}

function LeaveApplicationModal({
  employees,
  leaveTypes,
  calendar,
  timeSettings,
  applications,
  canSubmit,
  onClose,
  onSubmit,
}: LeaveApplicationModalProps) {
  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? "");
  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0]?.id ?? "");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selectedEmployee = useMemo(
    () => employees.find((item) => item.id === employeeId) ?? null,
    [employees, employeeId],
  );

  const selectedLeaveType = useMemo(
    () =>
      leaveTypes.find((item) => item.id === leaveTypeId) ??
      leaveTypes[0] ??
      null,
    [leaveTypes, leaveTypeId],
  );

  const employeeBalance = useMemo(() => {
    if (!selectedEmployee) return null;
    const entitlement = Number(selectedEmployee.leaveDaysEntitled || 0);
    const taken = applications
      .filter(
        (a) =>
          a.employeeId === selectedEmployee.id &&
          a.status === "Approved" &&
          a.deductFromBalance,
      )
      .reduce((sum, a) => sum + a.days, 0);
    const pending = applications
      .filter(
        (a) =>
          a.employeeId === selectedEmployee.id &&
          a.status === "Pending" &&
          a.deductFromBalance,
      )
      .reduce((sum, a) => sum + a.days, 0);
    return {
      entitlement,
      taken,
      pending,
      outstanding: entitlement - taken - pending,
    };
  }, [selectedEmployee, applications]);

  const days = useMemo(
    () => calculateWorkingDays(fromDate, toDate, calendar, timeSettings),
    [fromDate, toDate, calendar, timeSettings],
  );

  const handleSubmit = async () => {
    setError("");

    if (!selectedEmployee) {
      setError("Please select an employee.");
      return;
    }

    if (!selectedLeaveType) {
      setError(
        "No active leave types are configured. Add leave types under Payroll Configuration first.",
      );
      return;
    }

    if (!fromDate || !toDate) {
      setError("Please select the leave start and end dates.");
      return;
    }

    if (fromDate > toDate) {
      setError("The start date cannot be after the end date.");
      return;
    }

    if (days <= 0) {
      setError("The selected period does not contain any working days.");
      return;
    }

    if (
      selectedLeaveType.maxConsecutiveDays &&
      days > selectedLeaveType.maxConsecutiveDays
    ) {
      setError(
        `${selectedLeaveType.name} allows at most ${selectedLeaveType.maxConsecutiveDays} consecutive working day(s).`,
      );
      return;
    }

    if (
      selectedLeaveType.deductFromBalance &&
      employeeBalance &&
      days > employeeBalance.outstanding
    ) {
      setError(
        `Requested ${days} day(s) exceeds ${selectedEmployee.name}'s available balance of ${employeeBalance.outstanding} day(s).`,
      );
      return;
    }

    const overlaps = applications.some(
      (application) =>
        application.employeeId === selectedEmployee.id &&
        (application.status === "Pending" || application.status === "Approved") &&
        fromDate <= application.toDate &&
        toDate >= application.fromDate,
    );

    if (overlaps) {
      setError(
        "An active or pending leave application overlaps these dates for this employee.",
      );
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        employeeId: selectedEmployee.id,
        leaveTypeId: selectedLeaveType.id,
        leaveTypeName: selectedLeaveType.name,
        deductFromBalance: selectedLeaveType.deductFromBalance,
        fromDate,
        toDate,
        days,
        reason,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to submit leave application.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <LeaveModal title="Apply for Leave" icon={FileText} onClose={onClose}>
      {!canSubmit ? (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-5 text-xs text-[var(--color-text-secondary)]">
          Only HR Officers or System Administrators can submit leave
          applications here.
        </div>
      ) : employees.length === 0 ? (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-5 text-center text-xs text-[var(--color-text-secondary)]">
          No active employees found. Add active employees under Employees first.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Employee">
              <select
                disabled={saving}
                value={employeeId}
                onChange={(event) => setEmployeeId(event.target.value)}
                className="form-input"
              >
                <option value="">Select employee</option>

                {employees.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} {item.surname} — {item.employeeNumber}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Leave Type">
              <select
                disabled={saving}
                value={selectedLeaveType?.id ?? ""}
                onChange={(event) => setLeaveTypeId(event.target.value)}
                className="form-input"
              >
                {leaveTypes.length === 0 && (
                  <option value="">No active leave types</option>
                )}
                {leaveTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name} ({type.calculation})
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="From Date">
              <input
                type="date"
                disabled={saving}
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
                className="form-input"
              />
            </FormField>

            <FormField label="To Date">
              <input
                type="date"
                disabled={saving}
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
                className="form-input"
              />
            </FormField>

            <div className="sm:col-span-2">
              <FormField label="Reason">
                <textarea
                  disabled={saving}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={3}
                  className="form-input resize-none"
                />
              </FormField>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--color-brand)]/20 bg-[var(--color-brand-soft)] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                    Requested working days
                  </p>

                  <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--color-text)]">
                    {days}
                  </p>
                </div>

                <CalendarDays
                  size={22}
                  className="text-[var(--color-brand)]"
                />
              </div>
            </div>

            {employeeBalance && (
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4">
                <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  Available balance
                </p>

                <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--color-text)]">
                  {employeeBalance.outstanding} days
                </p>

                <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                  Entitled {employeeBalance.entitlement} · Taken{" "}
                  {employeeBalance.taken} · Pending {employeeBalance.pending}
                </p>
              </div>
            )}
          </div>

          {selectedLeaveType && !selectedLeaveType.deductFromBalance && (
            <p className="mt-3 text-[11px] text-[var(--color-text-muted)]">
              Note: {selectedLeaveType.name} does not deduct from the
              employee&apos;s annual leave balance.
            </p>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
              {error}
            </div>
          )}

          <div className="mt-6 flex justify-end gap-2 border-t border-[var(--color-border)] pt-5">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-xl border border-[var(--color-border)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-brand)] px-4 py-2 text-xs font-semibold text-black hover:bg-[var(--color-brand-hover)] disabled:opacity-50"
            >
              {saving && <Loader2 size={13} className="animate-spin" />}
              Submit Application
            </button>
          </div>
        </>
      )}
    </LeaveModal>
  );
}

/* =========================================================
   OUTSTANDING LEAVE & APPROVALS MODAL
========================================================= */

interface OutstandingLeaveModalProps {
  employees: Employee[];
  applications: LeaveApplicationRecord[];
  canApprove: boolean;
  canManage: boolean;
  loading: boolean;
  onReview: (
    id: string,
    status: "Approved" | "Rejected" | "Cancelled",
    rejectionReason?: string,
  ) => Promise<void>;
  onClose: () => void;
}

function OutstandingLeaveModal({
  employees,
  applications,
  canApprove,
  canManage,
  loading,
  onReview,
  onClose,
}: OutstandingLeaveModalProps) {
  const [tab, setTab] = useState<"balances" | "applications">("balances");
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState<
    "All" | LeaveApplicationStatus
  >("All");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [actionError, setActionError] = useState("");

  const employeeMap = useMemo(() => {
    const map = new Map<string, Employee>();
    for (const emp of employees) map.set(emp.id, emp);
    return map;
  }, [employees]);

  const departments = useMemo(
    () => [
      "All",
      ...new Set(employees.map((e) => e.department).filter(Boolean)),
    ],
    [employees],
  );

  const balances = useMemo(() => {
    const q = search.trim().toLowerCase();

    return employees
      .filter((emp) => {
        if (departmentFilter !== "All" && emp.department !== departmentFilter) {
          return false;
        }
        if (!q) return true;
        const fullName = `${emp.name} ${emp.surname}`.toLowerCase();
        return (
          fullName.includes(q) ||
          emp.employeeNumber.toLowerCase().includes(q) ||
          emp.department.toLowerCase().includes(q)
        );
      })
      .map((employee) => {
        const entitlement = Number(employee.leaveDaysEntitled || 0);
        const taken = applications
          .filter(
            (application) =>
              application.employeeId === employee.id &&
              application.status === "Approved" &&
              application.deductFromBalance,
          )
          .reduce((total, application) => total + application.days, 0);

        const pending = applications
          .filter(
            (application) =>
              application.employeeId === employee.id &&
              application.status === "Pending" &&
              application.deductFromBalance,
          )
          .reduce((total, application) => total + application.days, 0);

        const otherDays = applications
          .filter(
            (application) =>
              application.employeeId === employee.id &&
              application.status === "Approved" &&
              !application.deductFromBalance,
          )
          .reduce((total, application) => total + application.days, 0);

        return {
          ...employee,
          entitlement,
          taken,
          pending,
          otherDays,
          outstanding: entitlement - taken - pending,
        };
      });
  }, [employees, applications, search, departmentFilter]);

  const filteredApplications = useMemo(() => {
    const q = search.trim().toLowerCase();

    return applications.filter((app) => {
      if (statusFilter !== "All" && app.status !== statusFilter) return false;
      const emp = employeeMap.get(app.employeeId);
      if (
        departmentFilter !== "All" &&
        emp?.department !== departmentFilter
      ) {
        return false;
      }
      if (!q) return true;
      const empName = emp
        ? `${emp.name} ${emp.surname}`.toLowerCase()
        : "";
      return (
        empName.includes(q) ||
        (emp?.employeeNumber ?? "").toLowerCase().includes(q) ||
        app.leaveTypeName.toLowerCase().includes(q) ||
        app.reason.toLowerCase().includes(q)
      );
    });
  }, [applications, employeeMap, search, departmentFilter, statusFilter]);

  const pendingCount = useMemo(
    () => applications.filter((a) => a.status === "Pending").length,
    [applications],
  );

  const runReview = async (
    id: string,
    status: "Approved" | "Rejected" | "Cancelled",
    reasonText?: string,
  ) => {
    setBusyId(id);
    setActionError("");
    try {
      await onReview(id, status, reasonText);
      setRejectingId(null);
      setRejectionReason("");
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Failed to update leave application.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <LeaveModal
      title="Outstanding Leave & Applications"
      icon={Clock3}
      onClose={onClose}
      wide
    >
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2
            size={22}
            className="animate-spin text-[var(--color-text-muted)]"
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Tabs */}
          <div className="flex gap-6 border-b border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => setTab("balances")}
              className={`-mb-px border-b-2 pb-2.5 text-xs font-medium transition-colors sm:text-sm ${
                tab === "balances"
                  ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Employee Balances
            </button>

            <button
              type="button"
              onClick={() => setTab("applications")}
              className={`-mb-px border-b-2 pb-2.5 text-xs font-medium transition-colors sm:text-sm ${
                tab === "applications"
                  ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Applications &amp; Approvals
              {pendingCount > 0 && (
                <span className="ml-2 rounded-full bg-[var(--color-warning)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--color-warning)]">
                  {pendingCount}
                </span>
              )}
            </button>
          </div>

          {/* Filter bar */}
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee, number, department, or leave type..."
                className="form-input pl-9"
              />
            </div>

            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="form-input sm:w-48"
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d === "All" ? "All departments" : d}
                </option>
              ))}
            </select>

            {tab === "applications" && (
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as "All" | LeaveApplicationStatus,
                  )
                }
                className="form-input sm:w-40"
              >
                <option value="All">All statuses</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            )}
          </div>

          {actionError && (
            <div className="rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
              {actionError}
            </div>
          )}

          {tab === "balances" ? (
            <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)]">
                    <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Employee
                    </th>
                    <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Entitlement
                    </th>
                    <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Taken
                    </th>
                    <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Pending
                    </th>
                    <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Other Leave
                    </th>
                    <th className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      Outstanding
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {balances.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-12 text-center text-xs text-[var(--color-text-muted)]"
                      >
                        No matching active employees found.
                      </td>
                    </tr>
                  ) : (
                    balances.map((employee) => (
                      <tr
                        key={employee.id}
                        className="border-b border-[var(--color-border)] last:border-0"
                      >
                        <td className="px-4 py-3.5">
                          <p className="text-xs font-semibold text-[var(--color-text)]">
                            {employee.name} {employee.surname}
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                            {employee.employeeNumber}
                            {employee.department
                              ? ` · ${employee.department}`
                              : ""}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 text-xs tabular-nums text-[var(--color-text-secondary)]">
                          {employee.entitlement} days
                        </td>

                        <td className="px-4 py-3.5 text-xs tabular-nums text-[var(--color-text-secondary)]">
                          {employee.taken} days
                        </td>

                        <td className="px-4 py-3.5 text-xs tabular-nums text-[var(--color-warning)]">
                          {employee.pending} days
                        </td>

                        <td className="px-4 py-3.5 text-xs tabular-nums text-[var(--color-text-muted)]">
                          {employee.otherDays} days
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-semibold tabular-nums ${
                              employee.outstanding <= 0
                                ? "bg-[var(--color-danger)]/10 text-[var(--color-danger)]"
                                : employee.outstanding <= 5
                                  ? "bg-[var(--color-warning)]/15 text-[var(--color-warning)]"
                                  : "bg-[var(--color-success)]/10 text-[var(--color-success)]"
                            }`}
                          >
                            {employee.outstanding} days
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)]">
              {filteredApplications.length === 0 ? (
                <div className="px-4 py-12 text-center text-xs text-[var(--color-text-muted)]">
                  No matching leave applications found.
                </div>
              ) : (
                filteredApplications.map((app) => {
                  const emp = employeeMap.get(app.employeeId);
                  const isBusy = busyId === app.id;
                  const isRejecting = rejectingId === app.id;

                  return (
                    <div key={app.id} className="space-y-3 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-[var(--color-text)]">
                              {emp
                                ? `${emp.name} ${emp.surname}`
                                : "Employee"}
                            </span>
                            {emp && (
                              <span className="text-[10px] text-[var(--color-text-muted)]">
                                {emp.employeeNumber}
                                {emp.department ? ` · ${emp.department}` : ""}
                              </span>
                            )}
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                app.status === "Approved"
                                  ? "bg-[var(--color-success)]/10 text-[var(--color-success)]"
                                  : app.status === "Rejected"
                                    ? "bg-[var(--color-danger)]/10 text-[var(--color-danger)]"
                                    : app.status === "Cancelled"
                                      ? "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]"
                                      : "bg-[var(--color-warning)]/15 text-[var(--color-warning)]"
                              }`}
                            >
                              {app.status}
                            </span>
                          </div>

                          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                            {app.leaveTypeName} · {app.fromDate} → {app.toDate}{" "}
                            ({app.days} working day{app.days === 1 ? "" : "s"})
                            {!app.deductFromBalance && " · non-deducting"}
                          </p>

                          {app.reason && (
                            <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                              {app.reason}
                            </p>
                          )}

                          {app.reviewedByName && (
                            <p className="mt-1 text-[10px] text-[var(--color-text-muted)]">
                              Reviewed by {app.reviewedByName}
                              {app.rejectionReason
                                ? ` · ${app.rejectionReason}`
                                : ""}
                            </p>
                          )}
                        </div>

                        {app.status === "Pending" && (
                          <div className="flex flex-wrap gap-2">
                            {canApprove && (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => runReview(app.id, "Approved")}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-success)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                                >
                                  <CheckCircle2 size={13} />
                                  Approve
                                </button>

                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setRejectingId(isRejecting ? null : app.id);
                                    setRejectionReason("");
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-danger)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                                >
                                  <XCircle size={13} />
                                  Reject
                                </button>
                              </>
                            )}

                            {canManage && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => runReview(app.id, "Cancelled")}
                                className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {isRejecting && (
                        <div className="flex flex-col gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 sm:flex-row sm:items-center">
                          <input
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="Reason for rejection (optional)"
                            className="h-8 flex-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                runReview(app.id, "Rejected", rejectionReason)
                              }
                              className="h-8 rounded-md bg-[var(--color-danger)] px-3 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                            >
                              Confirm Reject
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(null);
                                setRejectionReason("");
                              }}
                              className="h-8 rounded-md border border-[var(--color-border)] px-3 text-xs text-[var(--color-text-secondary)]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          <div className="flex justify-end border-t border-[var(--color-border)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--color-border)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </LeaveModal>
  );
}

/* =========================================================
   FORM FIELD
========================================================= */

function FormField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
        {label}
      </span>

      {children}
    </label>
  );
}
