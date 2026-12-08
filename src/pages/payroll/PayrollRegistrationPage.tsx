import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { FormError } from "../../components/ui/RecordModal";
import { useAuth } from "../../hooks/useAuth";
import { useEmployees } from "../../hooks/useEmployees";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import { hasModuleAccess } from "../../lib/permissions";
import { fetchPayrollInputsSnapshot } from "../../services/payrollInput";
import {
  dropEmployeesBatch,
  fetchPayrollRegistrations,
  registerEmployeesBatch,
} from "../../services/payrollRegistrations";
import type { Employee } from "../../types/employees";
import type {
  EmployeePayrollProfile,
  EmployeePeriodPayrollInput,
} from "../../types/payrollInput";
import type { PayrollRegistrationRecord } from "../../types/payrollRegistration";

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

export function PayrollRegistrationPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const companyId = user?.companyId ?? "";
  const canManage = hasModuleAccess(user, "payroll", 3);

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
  const [registrations, setRegistrations] = useState<
    PayrollRegistrationRecord[]
  >([]);

  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  // Filters & multi-select state
  const [eligibleSearch, setEligibleSearch] = useState("");
  const [eligibleDept, setEligibleDept] = useState("All");
  const [selectedToRegister, setSelectedToRegister] = useState<Set<string>>(
    () => new Set(),
  );

  const [registeredSearch, setRegisteredSearch] = useState("");
  const [registeredDept, setRegisteredDept] = useState("All");
  const [selectedToDrop, setSelectedToDrop] = useState<Set<string>>(
    () => new Set(),
  );

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      setLoadingData(true);
      setLoadError("");

      try {
        const [snapshot, regRows] = await Promise.all([
          fetchPayrollInputsSnapshot(companyId, effectivePeriodId),
          effectivePeriodId
            ? fetchPayrollRegistrations(companyId, effectivePeriodId)
            : Promise.resolve([]),
        ]);

        if (!cancelled) {
          setProfiles(snapshot.profiles);
          setPeriodInputs(snapshot.periodInputs);
          setRegistrations(regRows);
          setSelectedToRegister(new Set());
          setSelectedToDrop(new Set());
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to load payroll registration data.",
          );
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId, effectivePeriodId, refreshTick]);

  const profileByEmpId = useMemo(() => {
    const map = new Map<string, EmployeePayrollProfile>();
    for (const p of profiles) map.set(p.employeeId, p);
    return map;
  }, [profiles]);

  const periodInputByEmpId = useMemo(() => {
    const map = new Map<string, EmployeePeriodPayrollInput>();
    for (const i of periodInputs) map.set(i.employeeId, i);
    return map;
  }, [periodInputs]);

  const registrationByEmpId = useMemo(() => {
    const map = new Map<string, PayrollRegistrationRecord>();
    for (const r of registrations) map.set(r.employeeId, r);
    return map;
  }, [registrations]);

  const hasPayrollInput = useCallback(
    (employeeId: string) =>
      profileByEmpId.has(employeeId) || periodInputByEmpId.has(employeeId),
    [profileByEmpId, periodInputByEmpId],
  );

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

  const inactiveEmployees = useMemo(
    () => employees.filter((e) => e.status !== "Active"),
    [employees],
  );

  // Split active employees into Registered, Eligible (unregistered), and Missing Input
  const registeredEmployees = useMemo(
    () =>
      activeEmployees.filter((emp) => registrationByEmpId.has(emp.id)),
    [activeEmployees, registrationByEmpId],
  );

  const eligibleEmployees = useMemo(
    () =>
      activeEmployees.filter(
        (emp) => !registrationByEmpId.has(emp.id) && hasPayrollInput(emp.id),
      ),
    [activeEmployees, registrationByEmpId, hasPayrollInput],
  );

  const missingInputEmployees = useMemo(
    () =>
      activeEmployees.filter(
        (emp) => !registrationByEmpId.has(emp.id) && !hasPayrollInput(emp.id),
      ),
    [activeEmployees, registrationByEmpId, hasPayrollInput],
  );

  const departments = useMemo(
    () => [
      "All",
      ...new Set(activeEmployees.map((e) => e.department).filter(Boolean)),
    ],
    [activeEmployees],
  );

  const filterList = (list: Employee[], query: string, dept: string) => {
    const q = query.trim().toLowerCase();
    return list.filter((emp) => {
      if (dept !== "All" && emp.department !== dept) return false;
      if (!q) return true;
      const fullName = `${emp.name} ${emp.surname}`.toLowerCase();
      return (
        fullName.includes(q) ||
        emp.employeeNumber.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q) ||
        emp.jobTitle.toLowerCase().includes(q)
      );
    });
  };

  const filteredEligible = useMemo(
    () => filterList(eligibleEmployees, eligibleSearch, eligibleDept),
    [eligibleEmployees, eligibleSearch, eligibleDept],
  );

  const filteredRegistered = useMemo(
    () => filterList(registeredEmployees, registeredSearch, registeredDept),
    [registeredEmployees, registeredSearch, registeredDept],
  );

  const droppableFilteredRegistered = useMemo(
    () =>
      filteredRegistered.filter(
        (emp) => registrationByEmpId.get(emp.id)?.status !== "Paid",
      ),
    [filteredRegistered, registrationByEmpId],
  );

  const isPeriodOpen = effectivePeriod?.status === "Open";
  const canMutate = Boolean(canManage && effectivePeriodId && isPeriodOpen);

  // ── 1 & 2. Individual & Mass Registration ──────────────────
  const handleRegister = async (employeeIds: string[]) => {
    if (!canMutate || !effectivePeriodId || busy || employeeIds.length === 0) {
      return;
    }

    setBusy(true);
    setActionError("");
    setActionMessage("");

    try {
      const inserted = await registerEmployeesBatch(
        companyId,
        effectivePeriodId,
        employeeIds,
        user?.id,
      );

      setRegistrations((current) => {
        const existingIds = new Set(current.map((r) => r.employeeId));
        const additions = inserted.filter((r) => !existingIds.has(r.employeeId));
        return [...additions, ...current];
      });

      setSelectedToRegister((current) => {
        const next = new Set(current);
        for (const id of employeeIds) next.delete(id);
        return next;
      });

      setActionMessage(
        employeeIds.length === 1
          ? "Employee registered for payroll."
          : `${employeeIds.length} employees registered for payroll.`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Failed to register employee(s).",
      );
    } finally {
      setBusy(false);
    }
  };

  // ── 3 & 4. Individual & Mass Drop ──────────────────────────
  const handleDrop = async (employeeIds: string[]) => {
    if (!canMutate || !effectivePeriodId || busy || employeeIds.length === 0) {
      return;
    }

    const label =
      employeeIds.length === 1
        ? "this employee"
        : `${employeeIds.length} employees`;

    if (
      !window.confirm(
        `Drop ${label} from ${effectivePeriod?.name ?? "this payroll period"}?`,
      )
    ) {
      return;
    }

    setBusy(true);
    setActionError("");
    setActionMessage("");

    try {
      await dropEmployeesBatch(companyId, effectivePeriodId, employeeIds);
      const droppedSet = new Set(employeeIds);

      setRegistrations((current) =>
        current.filter((r) => !droppedSet.has(r.employeeId)),
      );
      setSelectedToDrop((current) => {
        const next = new Set(current);
        for (const id of employeeIds) next.delete(id);
        return next;
      });

      setActionMessage(
        employeeIds.length === 1
          ? "Employee dropped from payroll period."
          : `${employeeIds.length} employees dropped from payroll period.`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to drop employee(s).",
      );
    } finally {
      setBusy(false);
    }
  };

  // Selection helpers
  const allEligibleSelected =
    filteredEligible.length > 0 &&
    filteredEligible.every((e) => selectedToRegister.has(e.id));

  const toggleSelectAllEligible = () => {
    if (allEligibleSelected) {
      setSelectedToRegister((curr) => {
        const next = new Set(curr);
        for (const e of filteredEligible) next.delete(e.id);
        return next;
      });
    } else {
      setSelectedToRegister((curr) => {
        const next = new Set(curr);
        for (const e of filteredEligible) next.add(e.id);
        return next;
      });
    }
  };

  const toggleOneRegister = (id: string) => {
    setSelectedToRegister((curr) => {
      const next = new Set(curr);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allRegisteredSelected =
    droppableFilteredRegistered.length > 0 &&
    droppableFilteredRegistered.every((e) => selectedToDrop.has(e.id));

  const toggleSelectAllDrop = () => {
    if (allRegisteredSelected) {
      setSelectedToDrop((curr) => {
        const next = new Set(curr);
        for (const e of droppableFilteredRegistered) next.delete(e.id);
        return next;
      });
    } else {
      setSelectedToDrop((curr) => {
        const next = new Set(curr);
        for (const e of droppableFilteredRegistered) next.add(e.id);
        return next;
      });
    }
  };

  const toggleOneDrop = (id: string) => {
    setSelectedToDrop((curr) => {
      const next = new Set(curr);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedRegisterCount = filteredEligible.filter((e) =>
    selectedToRegister.has(e.id),
  ).length;
  const selectedDropCount = droppableFilteredRegistered.filter((e) =>
    selectedToDrop.has(e.id),
  ).length;

  return (
    <div className="mx-auto max-w-[1600px] space-y-6 pb-12">
      {/* Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
            <span>Payroll</span>
            <span>/</span>
            <span className="text-[var(--color-brand)]">
              Payroll Registration
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">
            Payroll Registration
          </h1>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Register or drop active employees who have payroll input recorded
            for the selected payroll period.
          </p>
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
                Not set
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

      {/* Summary Strip */}
      <section className="grid grid-cols-2 divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <KpiCell label="Registered in Period" value={registeredEmployees.length} accent="brand" />
        <KpiCell label="Ready to Register" value={eligibleEmployees.length} accent="success" />
        <KpiCell label="Missing Payroll Input" value={missingInputEmployees.length} accent="warning" />
        <KpiCell label="Inactive (Excluded)" value={inactiveEmployees.length} />
      </section>

      {/* Period Warnings */}
      {!effectivePeriod && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 px-4 py-3 text-xs text-[var(--color-warning)]">
          <div className="flex items-center gap-2">
            <AlertCircle size={15} className="shrink-0" />
            <span>
              No payroll period is selected or open. Create/activate a payroll
              period before registering employees.
            </span>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigate("/payroll/period")}
          >
            Set Payroll Period
          </Button>
        </div>
      )}

      {effectivePeriod && !isPeriodOpen && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 px-4 py-3 text-xs text-[var(--color-warning)]">
          <AlertCircle size={15} className="shrink-0" />
          <span>
            {effectivePeriod.name} is{" "}
            <strong>{effectivePeriod.status}</strong>. Registrations and drops
            are only permitted on an Open payroll period.
          </span>
        </div>
      )}

      <FormError message={loadError || actionError} />

      {actionMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-4 py-3 text-xs text-[var(--color-success)]">
          <CheckCircle2 size={15} className="shrink-0" />
          {actionMessage}
        </div>
      )}

      {employeesLoading || loadingData ? (
        <div className="flex items-center justify-center rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] py-20">
          <Loader2
            size={24}
            className="animate-spin text-[var(--color-text-muted)]"
          />
        </div>
      ) : (
        <>
          {/* Two-Column Registration & Drop Panels */}
          <div className="grid gap-6 xl:grid-cols-2">
            {/* LEFT: Eligible -> Individual & Mass Registration */}
            <section className="flex flex-col rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]">
              <div className="border-b border-[var(--color-border)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--color-text)]">
                      Eligible for Registration ({eligibleEmployees.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                      Active employees with recorded payroll input.
                    </p>
                  </div>

                  {canMutate && (
                    <div className="flex flex-wrap gap-2">
                      {selectedRegisterCount > 0 && (
                        <Button
                          type="button"
                          loading={busy}
                          onClick={() =>
                            handleRegister(
                              filteredEligible
                                .filter((e) => selectedToRegister.has(e.id))
                                .map((e) => e.id),
                            )
                          }
                        >
                          <Users size={14} />
                          Mass Register ({selectedRegisterCount})
                        </Button>
                      )}

                      {filteredEligible.length > 0 && (
                        <Button
                          type="button"
                          variant="outline"
                          loading={busy}
                          onClick={() =>
                            handleRegister(filteredEligible.map((e) => e.id))
                          }
                        >
                          <UserPlus size={14} />
                          Register All ({filteredEligible.length})
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {/* Filters */}
                <div className="mt-4 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_12rem]">
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <Input
                      value={eligibleSearch}
                      onChange={(e) => setEligibleSearch(e.target.value)}
                      placeholder="Search eligible employees…"
                      className="h-9 pl-9 text-xs"
                    />
                  </div>

                  <select
                    aria-label="Filter eligible by department"
                    value={eligibleDept}
                    onChange={(e) => setEligibleDept(e.target.value)}
                    className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d === "All" ? "All departments" : d}
                      </option>
                    ))}
                  </select>
                </div>

                {canMutate && filteredEligible.length > 0 && (
                  <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={allEligibleSelected}
                      onChange={toggleSelectAllEligible}
                      className="h-4 w-4 accent-[var(--color-brand)]"
                    />
                    Select all shown ({filteredEligible.length})
                  </label>
                )}
              </div>

              <div className="max-h-[460px] flex-1 divide-y divide-[var(--color-border)] overflow-y-auto">
                {filteredEligible.length === 0 ? (
                  <div className="px-6 py-14 text-center">
                    <UserCheck
                      size={26}
                      className="mx-auto mb-2 text-[var(--color-text-muted)]"
                    />
                    <p className="text-xs font-medium text-[var(--color-text)]">
                      {eligibleEmployees.length === 0
                        ? "No eligible employees waiting to be registered"
                        : "No matching eligible employees"}
                    </p>
                  </div>
                ) : (
                  filteredEligible.map((emp) => {
                    const profile = profileByEmpId.get(emp.id);
                    const hasPeriod = periodInputByEmpId.has(emp.id);
                    const isChecked = selectedToRegister.has(emp.id);

                    return (
                      <div
                        key={emp.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--color-surface-hover)]/50"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          {canMutate && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleOneRegister(emp.id)}
                              aria-label={`Select ${emp.name} ${emp.surname}`}
                              className="h-4 w-4 shrink-0 accent-[var(--color-brand)]"
                            />
                          )}

                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[var(--color-text)]">
                              {emp.name} {emp.surname}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-[var(--color-text-muted)]">
                              <span className="font-mono text-[var(--color-brand)]">
                                {emp.employeeNumber}
                              </span>
                              {emp.department ? ` · ${emp.department}` : ""}
                              {emp.jobTitle ? ` · ${emp.jobTitle}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <p className="text-xs font-semibold tabular-nums text-[var(--color-text)]">
                              {formatMoney(
                                profile?.basicSalary ?? emp.salary,
                                profile?.currency ?? emp.currency,
                              )}
                            </p>
                            <p className="text-[10px] text-[var(--color-text-muted)]">
                              {hasPeriod ? "Period input saved" : "Permanent profile"}
                            </p>
                          </div>

                          {canMutate && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRegister([emp.id])}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-brand)] px-3 py-1.5 text-xs font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
                            >
                              <UserPlus size={13} />
                              Register
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* RIGHT: Registered -> Individual & Mass Drop */}
            <section className="flex flex-col rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]">
              <div className="border-b border-[var(--color-border)] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--color-text)]">
                      Registered for {effectivePeriod?.name ?? "Period"} (
                      {registeredEmployees.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                      Employees included in this payroll period.
                    </p>
                  </div>

                  {canMutate && (
                    <div className="flex flex-wrap gap-2">
                      {selectedDropCount > 0 && (
                        <Button
                          type="button"
                          variant="danger"
                          loading={busy}
                          onClick={() =>
                            handleDrop(
                              droppableFilteredRegistered
                                .filter((e) => selectedToDrop.has(e.id))
                                .map((e) => e.id),
                            )
                          }
                        >
                          <UserMinus size={14} />
                          Mass Drop ({selectedDropCount})
                        </Button>
                      )}

                      {droppableFilteredRegistered.length > 0 && (
                        <Button
                          type="button"
                          variant="danger"
                          loading={busy}
                          onClick={() =>
                            handleDrop(
                              droppableFilteredRegistered.map((e) => e.id),
                            )
                          }
                        >
                          Drop All ({droppableFilteredRegistered.length})
                        </Button>
                      )}
                    </div>
                  )}
                </div>

                {/* Filters */}
                <div className="mt-4 grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_12rem]">
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <Input
                      value={registeredSearch}
                      onChange={(e) => setRegisteredSearch(e.target.value)}
                      placeholder="Search registered employees…"
                      className="h-9 pl-9 text-xs"
                    />
                  </div>

                  <select
                    aria-label="Filter registered by department"
                    value={registeredDept}
                    onChange={(e) => setRegisteredDept(e.target.value)}
                    className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-bg)] px-2.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d === "All" ? "All departments" : d}
                      </option>
                    ))}
                  </select>
                </div>

                {canMutate && droppableFilteredRegistered.length > 0 && (
                  <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={allRegisteredSelected}
                      onChange={toggleSelectAllDrop}
                      className="h-4 w-4 accent-[var(--color-brand)]"
                    />
                    Select all shown ({droppableFilteredRegistered.length})
                  </label>
                )}
              </div>

              <div className="max-h-[460px] flex-1 divide-y divide-[var(--color-border)] overflow-y-auto">
                {filteredRegistered.length === 0 ? (
                  <div className="px-6 py-14 text-center">
                    <Users
                      size={26}
                      className="mx-auto mb-2 text-[var(--color-text-muted)]"
                    />
                    <p className="text-xs font-medium text-[var(--color-text)]">
                      {registeredEmployees.length === 0
                        ? "No employees registered for this period yet"
                        : "No matching registered employees"}
                    </p>
                  </div>
                ) : (
                  filteredRegistered.map((emp) => {
                    const reg = registrationByEmpId.get(emp.id);
                    const profile = profileByEmpId.get(emp.id);
                    const isPaid = reg?.status === "Paid";
                    const isChecked = selectedToDrop.has(emp.id);

                    return (
                      <div
                        key={emp.id}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--color-surface-hover)]/50"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          {canMutate && (
                            <input
                              type="checkbox"
                              disabled={isPaid}
                              checked={isChecked}
                              onChange={() => toggleOneDrop(emp.id)}
                              aria-label={`Select ${emp.name} ${emp.surname} to drop`}
                              className="h-4 w-4 shrink-0 accent-[var(--color-brand)] disabled:opacity-40"
                            />
                          )}

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-medium text-[var(--color-text)]">
                                {emp.name} {emp.surname}
                              </p>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  reg?.status === "Paid"
                                    ? "bg-[var(--color-success)]/10 text-[var(--color-success)]"
                                    : reg?.status === "Processed"
                                      ? "bg-[var(--color-info)]/10 text-[var(--color-info)]"
                                      : "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                                }`}
                              >
                                {reg?.status ?? "Registered"}
                              </span>
                            </div>

                            <p className="mt-0.5 truncate text-xs text-[var(--color-text-muted)]">
                              <span className="font-mono text-[var(--color-brand)]">
                                {emp.employeeNumber}
                              </span>
                              {emp.department ? ` · ${emp.department}` : ""}
                              {emp.jobTitle ? ` · ${emp.jobTitle}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <p className="text-xs font-semibold tabular-nums text-[var(--color-text)]">
                            {formatMoney(
                              profile?.basicSalary ?? emp.salary,
                              profile?.currency ?? emp.currency,
                            )}
                          </p>

                          {canMutate && (
                            <button
                              type="button"
                              disabled={busy || isPaid}
                              onClick={() => handleDrop([emp.id])}
                              title={
                                isPaid
                                  ? "Paid employees cannot be dropped"
                                  : "Drop employee from period"
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-danger)]/40 px-3 py-1.5 text-xs font-medium text-[var(--color-danger)] transition-colors hover:bg-[var(--color-danger)]/10 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <UserMinus size={13} />
                              Drop
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>

          {/* Active Employees Missing Payroll Input */}
          {missingInputEmployees.length > 0 && (
            <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--color-text)]">
                    Not Eligible Yet — Missing Payroll Input (
                    {missingInputEmployees.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                    Active employees must have Payroll Input recorded before they
                    can be registered.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => navigate("/payroll/input")}
                >
                  Open Payroll Input
                  <ArrowRight size={14} />
                </Button>
              </div>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {missingInputEmployees.map((emp) => (
                  <div
                    key={emp.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--color-text)]">
                        {emp.name} {emp.surname}
                      </p>
                      <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                        {emp.employeeNumber}
                        {emp.department ? ` · ${emp.department}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[var(--color-warning)]/10 px-2 py-0.5 text-[10px] font-medium text-[var(--color-warning)]">
                      Needs Input
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function KpiCell({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent?: "brand" | "success" | "warning";
}) {
  const colorClass =
    accent === "brand"
      ? "text-[var(--color-brand)]"
      : accent === "success"
        ? "text-[var(--color-success)]"
        : accent === "warning"
          ? "text-[var(--color-warning)]"
          : "text-[var(--color-text)]";

  return (
    <div className="p-4">
      <p className="text-xs text-[var(--color-text-muted)]">{label}</p>
      <p className={`mt-1 text-lg font-semibold tabular-nums ${colorClass}`}>
        {value}
      </p>
    </div>
  );
}
