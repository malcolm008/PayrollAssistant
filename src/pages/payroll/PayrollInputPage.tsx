import {
  AlertCircle,
  Banknote,
  BriefcaseBusiness,
  CalendarClock,
  CheckCircle2,
  Clock,
  Landmark,
  Loader2,
  PiggyBank,
  Receipt,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  UserCheck,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Field, FormError, inputClass } from "../../components/ui/RecordModal";
import { useAdvances } from "../../hooks/useAdvances";
import { useAuth } from "../../hooks/useAuth";
import { useCompanyBankAccounts } from "../../hooks/useCompanyBankAccount";
import { useEmployees } from "../../hooks/useEmployees";
import { usePaymentMethods } from "../../hooks/usePaymentMethod";
import { usePaymentVaribles } from "../../hooks/usePaymentVariables";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import { usePayrollVariableSets } from "../../hooks/usePayrollVariableSets";
import { useTimeSettings } from "../../hooks/useTimeSettings";
import { hasModuleAccess } from "../../lib/permissions";
import {
  fetchAttendanceAnalysisForEmployee,
  fetchPayrollInputsSnapshot,
  saveEmployeePayrollInput,
} from "../../services/payrollInput";
import type { Employee } from "../../types/employees";
import {
  OTHER_TEMPORARY_TREATMENTS,
  OTHER_TEMPORARY_TREATMENT_MAP,
} from "../../types/paymentVariables";
import {
  createDefaultPayrollProfile,
  createDefaultPeriodInput,
  type BankAccountType,
  type EmployeePayrollProfile,
  type EmployeePeriodPayrollInput,
  type PaymentStatus,
} from "../../types/payrollInput";

type InputSection =
  | "permanent"
  | "temporary"
  | "deductions"
  | "provident"
  | "attendance";

const SECTION_TABS: { id: InputSection; label: string }[] = [
  { id: "permanent", label: "Permanent Payments" },
  { id: "temporary", label: "Temporary & Other" },
  { id: "deductions", label: "Deductions, Bills & Advances" },
  { id: "provident", label: "Provident Fund" },
  { id: "attendance", label: "Attendance Analysis" },
];

const CURRENCIES = ["TZS", "USD", "EUR", "GBP", "KES"];

const PENSION_SCHEMES = ["", "NSSF", "PSSSF", "ZSSF", "Other"];

function formatMoney(value: number, currency = "TZS") {
  try {
    return new Intl.NumberFormat("en-TZ", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(value || 0);
  } catch {
    return `${currency} ${(value || 0).toLocaleString()}`;
  }
}

function sumValues(
  map: Record<string, number>,
  allowedIds?: Set<string>,
): number {
  let total = 0;
  for (const [id, val] of Object.entries(map)) {
    if (allowedIds && !allowedIds.has(id)) continue;
    total += Number(val || 0);
  }
  return total;
}

export function PayrollInputPage() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? "";
  const canEdit = hasModuleAccess(user, "payroll", 3);

  const { employees, loading: employeesLoading } = useEmployees();
  const { periods, activePeriod } = usePayrollPeriod();

  const [selectedPeriodId, setSelectedPeriodId] = useState<string | null>(null);
  const effectivePeriodId = selectedPeriodId ?? activePeriod?.id ?? null;
  const effectivePeriod = useMemo(
    () => periods.find((p) => p.id === effectivePeriodId) ?? null,
    [periods, effectivePeriodId],
  );

  const [profiles, setProfiles] = useState<EmployeePayrollProfile[]>([]);
  const [periodInputs, setPeriodInputs] = useState<
    EmployeePeriodPayrollInput[]
  >([]);
  const [loadingSnapshot, setLoadingSnapshot] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");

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

  const departments = useMemo(
    () => [
      "All",
      ...new Set(activeEmployees.map((e) => e.department).filter(Boolean)),
    ],
    [activeEmployees],
  );

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeEmployees.filter((emp) => {
      const matchesDept =
        departmentFilter === "All" || emp.department === departmentFilter;
      if (!matchesDept) return false;
      if (!q) return true;
      const fullName = `${emp.name} ${emp.surname}`.toLowerCase();
      return (
        fullName.includes(q) ||
        emp.employeeNumber.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q) ||
        emp.jobTitle.toLowerCase().includes(q)
      );
    });
  }, [activeEmployees, search, departmentFilter]);

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      setLoadingSnapshot(true);
      setLoadError("");
      try {
        const snapshot = await fetchPayrollInputsSnapshot(
          companyId,
          effectivePeriodId,
        );
        if (!cancelled) {
          setProfiles(snapshot.profiles);
          setPeriodInputs(snapshot.periodInputs);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to load payroll input data.",
          );
        }
      } finally {
        if (!cancelled) setLoadingSnapshot(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId, effectivePeriodId, refreshTick]);

  const resolvedEmployee = useMemo(
    () =>
      activeEmployees.find((e) => e.id === selectedEmployeeId) ??
      filteredEmployees[0] ??
      activeEmployees[0] ??
      null,
    [activeEmployees, filteredEmployees, selectedEmployeeId],
  );

  const configuredEmployeeIds = useMemo(
    () => new Set(profiles.map((p) => p.employeeId)),
    [profiles],
  );

  const handleSaved = useCallback(
    (saved: {
      profile: EmployeePayrollProfile;
      periodInput: EmployeePeriodPayrollInput;
    }) => {
      setProfiles((current) => [
        ...current.filter((p) => p.employeeId !== saved.profile.employeeId),
        saved.profile,
      ]);
      setPeriodInputs((current) => [
        ...current.filter(
          (i) => i.employeeId !== saved.periodInput.employeeId,
        ),
        saved.periodInput,
      ]);
    },
    [],
  );

  const isPeriodLocked = effectivePeriod?.status === "Locked";

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 pb-12">
      {/* Page Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
            <span>Payroll</span>
            <span>/</span>
            <span className="text-[var(--color-brand)]">Payroll Input</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">
            Payroll Input
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs">
            <Clock size={14} className="text-[var(--color-brand)]" />
            <span className="text-[var(--color-text-muted)]">Period:</span>
            {periods.length > 0 ? (
              <select
                value={effectivePeriodId ?? ""}
                onChange={(e) => setSelectedPeriodId(e.target.value || null)}
                className="bg-transparent font-semibold text-[var(--color-text)] outline-none"
              >
                {periods.map((p) => (
                  <option
                    key={p.id}
                    value={p.id}
                    className="bg-[var(--color-surface)] text-[var(--color-text)]"
                  >
                    {p.name}
                    {activePeriod?.id === p.id ? " (Active)" : ""}
                    {p.status !== "Open" ? ` · ${p.status}` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <span className="font-semibold text-[var(--color-text)]">
                General (No period set)
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <RefreshCw size={13} />
            Refresh
          </button>
        </div>
      </header>

      {loadError && <FormError message={loadError} />}

      {isPeriodLocked && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 px-4 py-3 text-xs text-[var(--color-warning)]">
          <AlertCircle size={15} className="shrink-0" />
          This payroll period is locked. Payroll inputs are read-only.
        </div>
      )}

      {employeesLoading || loadingSnapshot ? (
        <div className="flex items-center justify-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] py-20">
          <Loader2
            size={24}
            className="animate-spin text-[var(--color-text-muted)]"
          />
        </div>
      ) : activeEmployees.length === 0 ? (
        <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-16 text-center">
          <UserCheck
            size={28}
            className="mx-auto mb-3 text-[var(--color-text-muted)]"
          />
          <p className="text-sm font-semibold text-[var(--color-text)]">
            No active recorded employees found
          </p>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Add active employees under the Employees module first before entering
            payroll data.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
          {/* Left: Active Employee Selector */}
          <aside className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 lg:sticky lg:top-6 lg:self-start">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Active Employees ({activeEmployees.length})
              </h2>
              <span className="text-[11px] text-[var(--color-brand)]">
                {configuredEmployeeIds.size} configured
              </span>
            </div>

            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or number…"
                className="h-9 pl-9 text-xs"
              />
            </div>

            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
            >
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept === "All" ? "All departments" : dept}
                </option>
              ))}
            </select>

            <div className="max-h-[480px] space-y-1 overflow-y-auto pr-1">
              {filteredEmployees.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
                  No matching active employees.
                </p>
              ) : (
                filteredEmployees.map((emp) => {
                  const isSelected = resolvedEmployee?.id === emp.id;
                  const isConfigured = configuredEmployeeIds.has(emp.id);

                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => setSelectedEmployeeId(emp.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        isSelected
                          ? "border-[var(--color-brand)]/40 bg-[var(--color-brand-soft)]"
                          : "border-transparent hover:bg-[var(--color-surface-hover)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`truncate text-xs ${
                            isSelected ? "font-semibold" : "font-medium"
                          } text-[var(--color-text)]`}
                        >
                          {emp.name} {emp.surname}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[var(--color-text-muted)]">
                          {emp.employeeNumber}
                          {emp.department ? ` · ${emp.department}` : ""}
                        </p>
                      </div>

                      <span
                        title={
                          isConfigured
                            ? "Payroll profile saved"
                            : "Not yet configured"
                        }
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          isConfigured
                            ? "bg-[var(--color-success)]"
                            : "bg-[var(--color-border-strong)]"
                        }`}
                      />
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right: Employee Generalized Info + Input Form */}
          {resolvedEmployee && (
            <PayrollInputEditor
              key={`${resolvedEmployee.id}:${effectivePeriodId ?? "none"}`}
              companyId={companyId}
              employee={resolvedEmployee}
              payrollPeriodId={effectivePeriodId}
              periodName={effectivePeriod?.name ?? "General"}
              periodStartDate={effectivePeriod?.startDate}
              periodEndDate={effectivePeriod?.endDate}
              canEdit={canEdit && !isPeriodLocked}
              initialProfile={
                profiles.find((p) => p.employeeId === resolvedEmployee.id) ??
                createDefaultPayrollProfile(companyId, resolvedEmployee.id, {
                  basicSalary: resolvedEmployee.salary,
                  currency: resolvedEmployee.currency,
                  paidOvertime: resolvedEmployee.paidOvertime,
                })
              }
              initialPeriodInput={
                periodInputs.find(
                  (i) => i.employeeId === resolvedEmployee.id,
                ) ??
                createDefaultPeriodInput(
                  companyId,
                  resolvedEmployee.id,
                  effectivePeriodId,
                )
              }
              onSaved={handleSaved}
            />
          )}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   EDITOR WORKSPACE (Keyed per employee + period)
========================================================= */

interface PayrollInputEditorProps {
  companyId: string;
  employee: Employee;
  payrollPeriodId: string | null;
  periodName: string;
  periodStartDate?: string;
  periodEndDate?: string;
  canEdit: boolean;
  initialProfile: EmployeePayrollProfile;
  initialPeriodInput: EmployeePeriodPayrollInput;
  onSaved: (saved: {
    profile: EmployeePayrollProfile;
    periodInput: EmployeePeriodPayrollInput;
  }) => void;
}

function PayrollInputEditor({
  companyId,
  employee,
  payrollPeriodId,
  periodName,
  periodStartDate,
  periodEndDate,
  canEdit,
  initialProfile,
  initialPeriodInput,
  onSaved,
}: PayrollInputEditorProps) {
  const { paymentVariables } = usePaymentVaribles();
  const { variablesOf } = usePayrollVariableSets();
  const { paymentMethods } = usePaymentMethods();
  const { accounts: companyBankAccounts } = useCompanyBankAccounts();
  const { advances } = useAdvances();
  const { settings: timeSettings } = useTimeSettings();

  const [profile, setProfile] =
    useState<EmployeePayrollProfile>(initialProfile);
  const [periodInput, setPeriodInput] =
    useState<EmployeePeriodPayrollInput>(initialPeriodInput);
  const [activeTab, setActiveTab] = useState<InputSection>("permanent");

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [syncingAttendance, setSyncingAttendance] = useState(false);
  const [attendanceNotice, setAttendanceNotice] = useState("");

  // Dynamic active variables by category
  const permanentVars = useMemo(
    () =>
      paymentVariables.filter(
        (v) => v.active && v.category === "Permanent",
      ),
    [paymentVariables],
  );
  const temporaryVars = useMemo(
    () =>
      paymentVariables.filter(
        (v) => v.active && v.category === "Temporary",
      ),
    [paymentVariables],
  );
  const otherTempVars = useMemo(
    () =>
      paymentVariables.filter(
        (v) => v.active && v.category === "Other Temporary",
      ),
    [paymentVariables],
  );

  const deductionVars = variablesOf("deduction").filter((v) => v.active);
  const billVars = variablesOf("bill").filter((v) => v.active);
  const advanceVars = variablesOf("advance").filter((v) => v.active);

  const activePaymentMethods = useMemo(
    () =>
      paymentMethods.filter(
        (m) => m.active || m.id === profile.paymentMethodId,
      ),
    [paymentMethods, profile.paymentMethodId],
  );

  // Active/Approved advances for this employee
  const employeeAdvances = useMemo(() => {
    const fullName = `${employee.name} ${employee.surname}`.toLowerCase();
    return advances.filter(
      (adv) =>
        ["Approved", "Paid", "Partially Recovered"].includes(adv.status) &&
        ((employee.employeeNumber &&
          adv.employeeNumber.toLowerCase() ===
            employee.employeeNumber.toLowerCase()) ||
          adv.employeeName.toLowerCase() === fullName),
    );
  }, [advances, employee]);

  const dirty =
    JSON.stringify(profile) !== JSON.stringify(initialProfile) ||
    JSON.stringify(periodInput) !== JSON.stringify(initialPeriodInput);

  const setP = <K extends keyof EmployeePayrollProfile>(
    key: K,
    value: EmployeePayrollProfile[K],
  ) => {
    setProfile((curr) => ({ ...curr, [key]: value }));
    setSaveMessage("");
    setSaveError("");
  };

  const setPI = <K extends keyof EmployeePeriodPayrollInput>(
    key: K,
    value: EmployeePeriodPayrollInput[K],
  ) => {
    setPeriodInput((curr) => ({ ...curr, [key]: value }));
    setSaveMessage("");
    setSaveError("");
  };

  const setMapAmount = (
    setter: (next: Record<string, number>) => void,
    currentMap: Record<string, number>,
    varId: string,
    raw: string,
  ) => {
    const val = Number(raw);
    setter({
      ...currentMap,
      [varId]: Number.isFinite(val) && val >= 0 ? val : 0,
    });
  };

  // Calculations for summary
  const permanentTotal = sumValues(
    profile.permanentValues,
    new Set(permanentVars.map((v) => v.id)),
  );
  const temporaryTotal = sumValues(
    periodInput.temporaryValues,
    new Set(temporaryVars.map((v) => v.id)),
  );

  const otherTempTotals = useMemo(() => {
    const sums = {
      taxable_no_pension: 0,
      pension_non_taxable: 0,
      non_taxable_no_pension: 0,
      total: 0,
    };
    for (const v of otherTempVars) {
      const amount = Number(periodInput.otherTemporaryValues[v.id] || 0);
      if (v.treatment) {
        sums[v.treatment] += amount;
      }
      sums.total += amount;
    }
    return sums;
  }, [otherTempVars, periodInput.otherTemporaryValues]);

  // Estimated overtime from attendance analysis & company time settings
  const hourlyRate = useMemo(() => {
    const days = Math.max(1, timeSettings.fixedDaysPerMonth || 26);
    const hrs = Math.max(1, timeSettings.standardHoursPerDay || 8);
    return profile.basicSalary > 0 ? profile.basicSalary / (days * hrs) : 0;
  }, [profile.basicSalary, timeSettings]);

  const estimatedOvertimeAmount = useMemo(() => {
    if (!profile.paidOvertime || !timeSettings.overtimeEnabled) return 0;
    const normalRate = timeSettings.overtimeRateWorkday || 1.5;
    const holidayRate = timeSettings.overtimeRateHoliday || 2;
    return Math.round(
      periodInput.normalOvertimeHours * hourlyRate * normalRate +
        periodInput.holidayOvertimeHours * hourlyRate * holidayRate,
    );
  }, [
    profile.paidOvertime,
    periodInput.normalOvertimeHours,
    periodInput.holidayOvertimeHours,
    hourlyRate,
    timeSettings,
  ]);

  const deductionsTotal = sumValues(
    periodInput.deductionValues,
    new Set(deductionVars.map((v) => v.id)),
  );
  const billsTotal = sumValues(
    periodInput.billValues,
    new Set(billVars.map((v) => v.id)),
  );
  const advancesTotal = sumValues(
    periodInput.advanceValues,
    new Set(advanceVars.map((v) => v.id)),
  );

  const pfEmployeeAmount = profile.pfMember
    ? Math.round((profile.basicSalary * (profile.pfEmployeePercent || 0)) / 100)
    : 0;
  const pfEmployerAmount = profile.pfMember
    ? Math.round((profile.basicSalary * (profile.pfEmployerPercent || 0)) / 100)
    : 0;

  const grossEarnings =
    profile.basicSalary +
    permanentTotal +
    temporaryTotal +
    otherTempTotals.total +
    estimatedOvertimeAmount;

  const totalInputDeductions =
    deductionsTotal + billsTotal + advancesTotal + pfEmployeeAmount;

  const estimatedNetBeforeTax = grossEarnings - totalInputDeductions;

  const handleSyncAttendance = async () => {
    if (syncingAttendance) return;
    setSyncingAttendance(true);
    setAttendanceNotice("");

    const result = await fetchAttendanceAnalysisForEmployee({
      companyId,
      employeeId: employee.id,
      employeeNumber: employee.employeeNumber,
      fromDate: periodStartDate,
      toDate: periodEndDate,
      holidays: timeSettings.holidays,
    });

    if (result.ok) {
      setPeriodInput((curr) => ({
        ...curr,
        attendanceSource: "integrated",
        daysWorked: result.summary.daysWorked,
        daysAbsent: result.summary.daysAbsent,
        daysLate: result.summary.daysLate,
        leaveDays: result.summary.leaveDays,
        regularHours: result.summary.regularHours,
        normalOvertimeHours: result.summary.normalOvertimeHours,
        holidayOvertimeHours: result.summary.holidayOvertimeHours,
        attendanceNotes: curr.attendanceNotes || result.summary.note,
      }));
      setAttendanceNotice(result.summary.note);
    } else {
      setPeriodInput((curr) => ({ ...curr, attendanceSource: "manual" }));
      setAttendanceNotice(result.error);
    }

    setSyncingAttendance(false);
  };

  const handleSave = async () => {
    if (!canEdit || saving) return;
    setSaving(true);
    setSaveError("");
    setSaveMessage("");

    try {
      const saved = await saveEmployeePayrollInput({
        companyId,
        employeeId: employee.id,
        payrollPeriodId,
        profile,
        periodInput,
      });
      setProfile(saved.profile);
      setPeriodInput(saved.periodInput);
      onSaved(saved);
      setSaveMessage(
        `Saved payroll input for ${employee.name} ${employee.surname} (${periodName}).`,
      );
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Failed to save payroll input.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setProfile(initialProfile);
    setPeriodInput(initialPeriodInput);
    setSaveError("");
    setSaveMessage("");
  };

  const currency = profile.currency || "TZS";

  return (
    <div className="space-y-6">
      {/* Generalized Employee Summary Header */}
      <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-sm font-bold text-[var(--color-brand)]">
              {`${employee.name[0] ?? ""}${employee.surname[0] ?? ""}`.toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[var(--color-text)]">
                {employee.name} {employee.surname}
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                <span className="font-mono text-[var(--color-brand)]">
                  {employee.employeeNumber}
                </span>
                {" · "}
                {periodName}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-success)]/10 px-3 py-1 text-[11px] font-semibold text-[var(--color-success)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-success)]" />
            {employee.status}
          </span>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-[var(--color-border)] pt-4 text-xs sm:grid-cols-4">
          <MetaItem
            label="Employment Date"
            value={employee.employmentDate || "Not set"}
          />
          <MetaItem
            label="Employment Type"
            value={employee.employmentType || "—"}
          />
          <MetaItem label="Department" value={employee.department || "—"} />
          <MetaItem label="Job Title" value={employee.jobTitle || "—"} />
        </dl>
      </section>

      {/* Main Grid: Sectioned Editor + Live Summary Rail */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          {/* Section Navigation */}
          <div
            role="tablist"
            className="flex gap-2 overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5"
          >
            {SECTION_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-[var(--color-brand)] text-black"
                      : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* ── 1. PERMANENT PAYMENTS ──────────────────────────── */}
          {activeTab === "permanent" && (
            <div className="space-y-5">
              {/* Base Pay & Entitlements */}
              <Panel
                icon={BriefcaseBusiness}
                title="Base Pay & Statutory Memberships"
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Currency">
                    <select
                      disabled={!canEdit}
                      value={profile.currency}
                      onChange={(e) => setP("currency", e.target.value)}
                      className={inputClass}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Basic Salary">
                    <Input
                      type="number"
                      min="0"
                      disabled={!canEdit}
                      value={profile.basicSalary || ""}
                      onChange={(e) =>
                        setP("basicSalary", Math.max(0, Number(e.target.value) || 0))
                      }
                      placeholder="0"
                    />
                  </Field>

                  <Field label="Payment Status">
                    <select
                      disabled={!canEdit}
                      value={profile.paymentStatus}
                      onChange={(e) =>
                        setP("paymentStatus", e.target.value as PaymentStatus)
                      }
                      className={inputClass}
                    >
                      <option value="Active">Active</option>
                      <option value="On Hold">On Hold</option>
                      <option value="Suspended">Suspended</option>
                    </select>
                  </Field>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <ToggleCard
                    label="Entitled for House Allowance?"
                    checked={profile.entitledHouseAllowance}
                    disabled={!canEdit}
                    onChange={(v) => setP("entitledHouseAllowance", v)}
                  />
                  <ToggleCard
                    label="Paid Overtime?"
                    checked={profile.paidOvertime}
                    disabled={!canEdit}
                    onChange={(v) => setP("paidOvertime", v)}
                  />
                  <ToggleCard
                    label="Trade Union Member?"
                    checked={profile.tradeUnionMember}
                    disabled={!canEdit}
                    onChange={(v) => setP("tradeUnionMember", v)}
                  />
                </div>

                <div className="mt-4 grid gap-4 border-t border-[var(--color-border)] pt-4 sm:grid-cols-3">
                  <ToggleCard
                    label="Pension Membership?"
                    checked={profile.pensionMember}
                    disabled={!canEdit}
                    onChange={(v) => setP("pensionMember", v)}
                  />

                  <Field label="Pension Scheme">
                    <select
                      disabled={!canEdit || !profile.pensionMember}
                      value={profile.pensionScheme}
                      onChange={(e) => setP("pensionScheme", e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Select scheme</option>
                      {PENSION_SCHEMES.filter(Boolean).map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Pension Number">
                    <Input
                      disabled={!canEdit || !profile.pensionMember}
                      value={profile.pensionNumber}
                      onChange={(e) => setP("pensionNumber", e.target.value)}
                      placeholder="e.g. NSSF-123456"
                    />
                  </Field>
                </div>
              </Panel>

              {/* Payment Method & Bank Information */}
              <Panel icon={Landmark} title="Payment Method & Bank Information">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Payment Method">
                    <select
                      disabled={!canEdit}
                      value={profile.paymentMethodId ?? ""}
                      onChange={(e) =>
                        setP("paymentMethodId", e.target.value || null)
                      }
                      className={inputClass}
                    >
                      <option value="">Select payment method</option>
                      {activePaymentMethods.map((method) => (
                        <option key={method.id} value={method.id}>
                          {method.name} ({method.type.replace("_", " ")})
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Company Bank Account">
                    <select
                      disabled={!canEdit}
                      value={profile.companyBankAccountId ?? ""}
                      onChange={(e) =>
                        setP("companyBankAccountId", e.target.value || null)
                      }
                      className={inputClass}
                    >
                      <option value="">Select company bank</option>
                      {companyBankAccounts.map((bank) => (
                        <option key={bank.id} value={bank.id}>
                          {bank.bankName} — {bank.accountName} (
                          {bank.accountNumber}) · {bank.currency}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Account Type">
                    <select
                      disabled={!canEdit}
                      value={profile.accountType}
                      onChange={(e) =>
                        setP("accountType", e.target.value as BankAccountType)
                      }
                      className={inputClass}
                    >
                      <option value="Savings">Savings</option>
                      <option value="Current">Current</option>
                    </select>
                  </Field>

                  <Field label="Employee Bank Account Number">
                    <Input
                      disabled={!canEdit}
                      value={profile.bankAccountNumber}
                      onChange={(e) =>
                        setP("bankAccountNumber", e.target.value)
                      }
                      placeholder="Account number"
                    />
                  </Field>
                </div>
              </Panel>

              {/* Dynamic Permanent Payment Variables */}
              <Panel
                icon={Wallet}
                title="Permanent Payment Variables"
              >
                {permanentVars.length === 0 ? (
                  <EmptyHint message="No active Permanent payment variables configured yet." />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {permanentVars.map((variable) => (
                      <Field key={variable.id} label={variable.name}>
                        <Input
                          type="number"
                          min="0"
                          disabled={!canEdit}
                          value={profile.permanentValues[variable.id] || ""}
                          onChange={(e) =>
                            setMapAmount(
                              (next) => setP("permanentValues", next),
                              profile.permanentValues,
                              variable.id,
                              e.target.value,
                            )
                          }
                          placeholder="0"
                        />
                      </Field>
                    ))}
                  </div>
                )}
              </Panel>
            </div>
          )}

          {/* ── 2. TEMPORARY & OTHER CATEGORIZED PAYMENTS ──────── */}
          {activeTab === "temporary" && (
            <div className="space-y-5">
              <Panel
                icon={Banknote}
                title="Temporary Payments"
                subtitle={`Period-specific earnings for ${periodName} drawn from Temporary payment variables.`}
              >
                {temporaryVars.length === 0 ? (
                  <EmptyHint message="No active Temporary payment variables configured yet." />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {temporaryVars.map((variable) => (
                      <Field key={variable.id} label={variable.name}>
                        <Input
                          type="number"
                          min="0"
                          disabled={!canEdit}
                          value={
                            periodInput.temporaryValues[variable.id] || ""
                          }
                          onChange={(e) =>
                            setMapAmount(
                              (next) => setPI("temporaryValues", next),
                              periodInput.temporaryValues,
                              variable.id,
                              e.target.value,
                            )
                          }
                          placeholder="0"
                        />
                      </Field>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel
                icon={Wallet}
                title="Other Temporary Payments (Tax & Pension Categorized)"
                subtitle="Grouped by income tax (PAYE) and pension treatment."
              >
                {otherTempVars.length === 0 ? (
                  <EmptyHint message="No active Other Temporary payment variables configured yet." />
                ) : (
                  <div className="space-y-5">
                    {OTHER_TEMPORARY_TREATMENTS.map((group) => {
                      const items = otherTempVars.filter(
                        (v) => v.treatment === group.id,
                      );
                      if (items.length === 0) return null;

                      return (
                        <div
                          key={group.id}
                          className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4"
                        >
                          <div className="mb-3">
                            <span className="rounded-md bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
                              {group.label}
                            </span>
                            <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                              {group.description}
                            </p>
                          </div>

                          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {items.map((variable) => (
                              <Field key={variable.id} label={variable.name}>
                                <Input
                                  type="number"
                                  min="0"
                                  disabled={!canEdit}
                                  value={
                                    periodInput.otherTemporaryValues[
                                      variable.id
                                    ] || ""
                                  }
                                  onChange={(e) =>
                                    setMapAmount(
                                      (next) =>
                                        setPI("otherTemporaryValues", next),
                                      periodInput.otherTemporaryValues,
                                      variable.id,
                                      e.target.value,
                                    )
                                  }
                                  placeholder="0"
                                />
                              </Field>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Panel>
            </div>
          )}

          {/* ── 3. DEDUCTIONS (DEDUCTIONS, BILLS, ADVANCES) ───── */}
          {activeTab === "deductions" && (
            <div className="space-y-5">
              <Panel
                icon={Receipt}
                title="Deductions"
                subtitle="Drawn from System Administration → Deductions Variables (Deductions)."
              >
                {deductionVars.length === 0 ? (
                  <EmptyHint message="No deduction variables configured yet." />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {deductionVars.map((variable) => (
                      <Field
                        key={variable.id}
                        label={variable.name}
                        hint={variable.category}
                      >
                        <Input
                          type="number"
                          min="0"
                          disabled={!canEdit}
                          value={
                            periodInput.deductionValues[variable.id] || ""
                          }
                          onChange={(e) =>
                            setMapAmount(
                              (next) => setPI("deductionValues", next),
                              periodInput.deductionValues,
                              variable.id,
                              e.target.value,
                            )
                          }
                          placeholder="0"
                        />
                      </Field>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel
                icon={Receipt}
                title="Bills"
                subtitle="Drawn from System Administration → Deductions Variables (Bills)."
              >
                {billVars.length === 0 ? (
                  <EmptyHint message="No bill variables configured yet." />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {billVars.map((variable) => (
                      <Field
                        key={variable.id}
                        label={variable.name}
                        hint={variable.category}
                      >
                        <Input
                          type="number"
                          min="0"
                          disabled={!canEdit}
                          value={periodInput.billValues[variable.id] || ""}
                          onChange={(e) =>
                            setMapAmount(
                              (next) => setPI("billValues", next),
                              periodInput.billValues,
                              variable.id,
                              e.target.value,
                            )
                          }
                          placeholder="0"
                        />
                      </Field>
                    ))}
                  </div>
                )}
              </Panel>

              <Panel
                icon={Receipt}
                title="Advances"
                subtitle="Drawn from System Administration → Deductions Variables (Advances)."
              >
                {advanceVars.length === 0 ? (
                  <EmptyHint message="No advance variables configured yet." />
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {advanceVars.map((variable) => (
                      <Field
                        key={variable.id}
                        label={variable.name}
                        hint={variable.category}
                      >
                        <Input
                          type="number"
                          min="0"
                          disabled={!canEdit}
                          value={
                            periodInput.advanceValues[variable.id] || ""
                          }
                          onChange={(e) =>
                            setMapAmount(
                              (next) => setPI("advanceValues", next),
                              periodInput.advanceValues,
                              variable.id,
                              e.target.value,
                            )
                          }
                          placeholder="0"
                        />
                      </Field>
                    ))}
                  </div>
                )}

                {employeeAdvances.length > 0 && (
                  <div className="mt-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                    <p className="mb-2 text-xs font-semibold text-[var(--color-text)]">
                      Active Employee Advance Ledger Reference
                    </p>
                    <ul className="space-y-1.5 text-xs text-[var(--color-text-secondary)]">
                      {employeeAdvances.map((adv) => (
                        <li
                          key={adv.id}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <span>
                            <span className="font-mono text-[var(--color-brand)]">
                              {adv.advanceCode}
                            </span>{" "}
                            · {adv.type} ({adv.status})
                          </span>
                          <span className="tabular-nums">
                            Installment: {formatMoney(adv.installmentAmount, currency)}{" "}
                            · Outstanding:{" "}
                            {formatMoney(
                              Math.max(adv.amount - adv.recovered, 0),
                              currency,
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Panel>
            </div>
          )}

          {/* ── 4. COMPANY PROVIDENT FUND ─────────────────────── */}
          {activeTab === "provident" && (
            <Panel
              icon={PiggyBank}
              title="Company Provident Fund"
              subtitle="Employee and employer contribution percentages are calculated against Basic Salary."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <ToggleCard
                  label="Company Provident Fund Member?"
                  checked={profile.pfMember}
                  disabled={!canEdit}
                  onChange={(v) => setP("pfMember", v)}
                />

                <Field label="Membership Number">
                  <Input
                    disabled={!canEdit || !profile.pfMember}
                    value={profile.pfMembershipNumber}
                    onChange={(e) => setP("pfMembershipNumber", e.target.value)}
                    placeholder="e.g. PF-00042"
                  />
                </Field>

                <Field
                  label="Employee Contribution (%)"
                  hint={
                    profile.pfMember
                      ? `Estimated: ${formatMoney(pfEmployeeAmount, currency)}`
                      : undefined
                  }
                >
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    disabled={!canEdit || !profile.pfMember}
                    value={profile.pfEmployeePercent || ""}
                    onChange={(e) =>
                      setP(
                        "pfEmployeePercent",
                        Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      )
                    }
                    placeholder="0"
                  />
                </Field>

                <Field
                  label="Employer Contribution (%)"
                  hint={
                    profile.pfMember
                      ? `Estimated: ${formatMoney(pfEmployerAmount, currency)}`
                      : undefined
                  }
                >
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    disabled={!canEdit || !profile.pfMember}
                    value={profile.pfEmployerPercent || ""}
                    onChange={(e) =>
                      setP(
                        "pfEmployerPercent",
                        Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      )
                    }
                    placeholder="0"
                  />
                </Field>
              </div>
            </Panel>
          )}

          {/* ── 5. ATTENDANCE & OVERTIME ANALYSIS ─────────────── */}
          {activeTab === "attendance" && (
            <Panel
              icon={CalendarClock}
              title="Attendance & Overtime Analysis"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[var(--color-text-muted)]">Mode:</span>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setPI("attendanceSource", "integrated")}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      periodInput.attendanceSource === "integrated"
                        ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    Integrated System
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setPI("attendanceSource", "manual")}
                    className={`rounded-md px-2.5 py-1 font-medium ${
                      periodInput.attendanceSource === "manual"
                        ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    Manual Input
                  </button>
                </div>

                {canEdit && (
                  <Button
                    type="button"
                    variant="secondary"
                    loading={syncingAttendance}
                    onClick={handleSyncAttendance}
                  >
                    <RefreshCw size={14} />
                    Sync from Attendance
                  </Button>
                )}
              </div>

              {attendanceNotice && (
                <div className="mb-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-xs text-[var(--color-text-secondary)]">
                  {attendanceNotice}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Days Worked">
                  <Input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    value={periodInput.daysWorked || ""}
                    onChange={(e) =>
                      setPI(
                        "daysWorked",
                        Math.max(0, Math.round(Number(e.target.value) || 0)),
                      )
                    }
                    placeholder="0"
                  />
                </Field>

                <Field label="Days Absent">
                  <Input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    value={periodInput.daysAbsent || ""}
                    onChange={(e) =>
                      setPI(
                        "daysAbsent",
                        Math.max(0, Math.round(Number(e.target.value) || 0)),
                      )
                    }
                    placeholder="0"
                  />
                </Field>

                <Field label="Days Late">
                  <Input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    value={periodInput.daysLate || ""}
                    onChange={(e) =>
                      setPI(
                        "daysLate",
                        Math.max(0, Math.round(Number(e.target.value) || 0)),
                      )
                    }
                    placeholder="0"
                  />
                </Field>

                <Field label="Leave Days">
                  <Input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    value={periodInput.leaveDays || ""}
                    onChange={(e) =>
                      setPI(
                        "leaveDays",
                        Math.max(0, Math.round(Number(e.target.value) || 0)),
                      )
                    }
                    placeholder="0"
                  />
                </Field>

                <Field label="Regular Hours">
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    disabled={!canEdit}
                    value={periodInput.regularHours || ""}
                    onChange={(e) =>
                      setPI(
                        "regularHours",
                        Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    placeholder="0"
                  />
                </Field>

                <Field
                  label="Normal Overtime Hours"
                  hint={`Rate ×${timeSettings.overtimeRateWorkday || 1.5}`}
                >
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    disabled={!canEdit}
                    value={periodInput.normalOvertimeHours || ""}
                    onChange={(e) =>
                      setPI(
                        "normalOvertimeHours",
                        Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    placeholder="0"
                  />
                </Field>

                <Field
                  label="Sunday / Holiday OT Hours"
                  hint={`Rate ×${timeSettings.overtimeRateHoliday || 2}`}
                >
                  <Input
                    type="number"
                    min="0"
                    step="0.5"
                    disabled={!canEdit}
                    value={periodInput.holidayOvertimeHours || ""}
                    onChange={(e) =>
                      setPI(
                        "holidayOvertimeHours",
                        Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    placeholder="0"
                  />
                </Field>

                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    Estimated Overtime Pay
                  </p>
                  <p className="mt-1 text-base font-semibold tabular-nums text-[var(--color-text)]">
                    {profile.paidOvertime
                      ? formatMoney(estimatedOvertimeAmount, currency)
                      : "Overtime unpaid"}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <Field label="Attendance / Payroll Notes">
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={periodInput.attendanceNotes}
                    onChange={(e) => setPI("attendanceNotes", e.target.value)}
                    placeholder="Optional remarks on attendance adjustments or overtime approval…"
                    className={`${inputClass} h-auto resize-none py-2.5`}
                  />
                </Field>
              </div>
            </Panel>
          )}
        </div>

        {/* Right: Live Input Summary & Actions */}
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
            <h3 className="text-sm font-semibold text-[var(--color-text)]">
              Input Summary
            </h3>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              {periodName}
            </p>

            <dl className="mt-4 space-y-2.5 border-t border-[var(--color-border)] pt-4 text-xs">
              <SummaryRow
                label="Basic Salary"
                value={formatMoney(profile.basicSalary, currency)}
              />
              <SummaryRow
                label="Permanent Variables"
                value={formatMoney(permanentTotal, currency)}
              />
              <SummaryRow
                label="Temporary Variables"
                value={formatMoney(temporaryTotal, currency)}
              />
              <SummaryRow
                label="Other Temporary"
                value={formatMoney(otherTempTotals.total, currency)}
              />
              <SummaryRow
                label="Est. Overtime Pay"
                value={formatMoney(estimatedOvertimeAmount, currency)}
              />

              <div className="border-t border-[var(--color-border)] pt-2.5">
                <SummaryRow
                  label="Gross Earnings"
                  value={formatMoney(grossEarnings, currency)}
                  strong
                />
              </div>

              <SummaryRow
                label="Deductions"
                value={formatMoney(deductionsTotal, currency)}
              />
              <SummaryRow
                label="Bills"
                value={formatMoney(billsTotal, currency)}
              />
              <SummaryRow
                label="Advances"
                value={formatMoney(advancesTotal, currency)}
              />
              <SummaryRow
                label="PF (Employee)"
                value={formatMoney(pfEmployeeAmount, currency)}
              />

              <div className="border-t border-[var(--color-border)] pt-2.5">
                <SummaryRow
                  label="Est. Net (Pre-Tax)"
                  value={formatMoney(estimatedNetBeforeTax, currency)}
                  strong
                />
              </div>

              {profile.pfMember && (
                <SummaryRow
                  label="PF (Employer Memo)"
                  value={formatMoney(pfEmployerAmount, currency)}
                />
              )}
            </dl>

            {otherTempTotals.total > 0 && (
              <div className="mt-4 space-y-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-[11px] text-[var(--color-text-secondary)]">
                <p className="font-semibold text-[var(--color-text)]">
                  Other Temporary Breakdown
                </p>
                {OTHER_TEMPORARY_TREATMENTS.map((t) => (
                  <div key={t.id} className="flex justify-between">
                    <span>
                      {OTHER_TEMPORARY_TREATMENT_MAP[t.id].shortLabel}
                    </span>
                    <span className="tabular-nums">
                      {formatMoney(otherTempTotals[t.id], currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {saveError && (
              <div className="mt-4">
                <FormError message={saveError} />
              </div>
            )}

            {saveMessage && (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-3 py-2.5 text-xs text-[var(--color-success)]">
                <CheckCircle2 size={14} className="shrink-0" />
                {saveMessage}
              </div>
            )}

            {canEdit && (
              <div className="mt-5 flex flex-col gap-2">
                <Button
                  type="button"
                  loading={saving}
                  onClick={handleSave}
                  className="w-full"
                >
                  <Save size={15} />
                  Save Payroll Input
                </Button>

                <button
                  type="button"
                  disabled={!dirty || saving}
                  onClick={handleReset}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] disabled:opacity-40"
                >
                  <RotateCcw size={13} />
                  Reset Unsaved Changes
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

/* =========================================================
   SMALL UI HELPERS
========================================================= */

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[var(--color-text-muted)]">{label}</dt>
      <dd className="mt-0.5 font-medium text-[var(--color-text)]">{value}</dd>
    </div>
  );
}

function Panel({
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  icon: React.ElementType;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
          <Icon size={17} />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-[var(--color-text)]">
            {title}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {children}
    </section>
  );
}

function ToggleCard({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={`flex h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 transition-colors ${
        checked
          ? "border-[var(--color-brand)]/40 bg-[var(--color-brand-soft)]"
          : "border-[var(--color-border-strong)] bg-[var(--color-bg)]"
      } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
    >
      <span className="text-xs font-medium text-[var(--color-text)]">
        {label}
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-[var(--color-brand)]"
      />
    </label>
  );
}

function EmptyHint({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] px-4 py-6 text-center text-xs text-[var(--color-text-muted)]">
      {message}
    </div>
  );
}

function SummaryRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt
        className={
          strong
            ? "font-semibold text-[var(--color-text)]"
            : "text-[var(--color-text-secondary)]"
        }
      >
        {label}
      </dt>
      <dd
        className={`tabular-nums ${
          strong
            ? "font-semibold text-[var(--color-brand)]"
            : "text-[var(--color-text)]"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
