import { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { FormError, inputClass } from "../../components/ui/RecordModal";
import { useAdvances } from "../../hooks/useAdvances";
import { useAuth } from "../../hooks/useAuth";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import { canApproveTask, hasModuleAccess } from "../../lib/permissions";
import type { AdvanceRecord, AdvanceStatus } from "../../types/advance";

import AdvanceApproval from "./AdvanceApproval";
import AdvanceDetails from "./AdvanceDetails";
import AdvanceForm from "./AdvanceForm";
import AdvanceRepayment from "./AdvanceRepayment";

type AdvanceView = "register" | "new" | "repayment" | "approval";

const formatTZS = (value: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value || 0);

function formatDate(date: string) {
  if (!date) return "—";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

const statusTone: Record<AdvanceStatus, string> = {
  "Draft":
    "bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)]",
  "Pending Approval":
    "bg-[var(--color-warning)]/10 text-[var(--color-warning)]",
  "Approved":
    "bg-[var(--color-info)]/10 text-[var(--color-info)]",
  "Paid":
    "bg-[var(--color-brand-soft)] text-[var(--color-brand)]",
  "Partially Recovered":
    "bg-[var(--color-brand-soft)] text-[var(--color-brand)]",
  "Fully Recovered":
    "bg-[var(--color-success)]/10 text-[var(--color-success)]",
  "Rejected":
    "bg-[var(--color-danger)]/10 text-[var(--color-danger)]",
  "Cancelled":
    "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]",
};

const ALL_STATUSES: AdvanceStatus[] = [
  "Draft",
  "Pending Approval",
  "Approved",
  "Paid",
  "Partially Recovered",
  "Fully Recovered",
  "Rejected",
  "Cancelled",
];

export function AdvancesPage() {
  const { user } = useAuth();
  const canManage = hasModuleAccess(user, "payroll", 3);
  const canApprove = canApproveTask(user, "advance");
  const { activePeriod } = usePayrollPeriod();

  const {
    advances,
    advancesLoading,
    advancesError,
    advanceTypes,
    updateAdvanceStatus,
  } = useAdvances();

  const [view, setView] = useState<AdvanceView>("register");
  const [repayAdvanceId, setRepayAdvanceId] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<AdvanceStatus | "All">("All");
  const [typeFilter, setTypeFilter] = useState<string>("All");
  const [selectedAdvanceId, setSelectedAdvanceId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  // Draw type filter options from configured Advance Types + any historical records
  const typeOptions = useMemo(() => {
    const names = new Set<string>(
      advanceTypes.filter((item) => item.active).map((item) => item.name),
    );
    for (const advance of advances) {
      if (advance.type) names.add(advance.type);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [advanceTypes, advances]);

  const filteredAdvances = useMemo(() => {
    const query = search.trim().toLowerCase();

    return advances.filter((advance) => {
      const matchesSearch =
        !query ||
        advance.advanceCode.toLowerCase().includes(query) ||
        advance.employeeName.toLowerCase().includes(query) ||
        advance.employeeNumber.toLowerCase().includes(query) ||
        advance.department.toLowerCase().includes(query) ||
        advance.type.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "All" || advance.status === statusFilter;
      const matchesType =
        typeFilter === "All" || advance.type === typeFilter;

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [advances, search, statusFilter, typeFilter]);

  const totalAdvanced = useMemo(
    () => advances.reduce((sum, item) => sum + item.amount, 0),
    [advances],
  );
  const totalRecovered = useMemo(
    () => advances.reduce((sum, item) => sum + item.recovered, 0),
    [advances],
  );
  const totalOutstanding = Math.max(totalAdvanced - totalRecovered, 0);
  const pendingApprovalCount = useMemo(
    () =>
      advances.filter((item) => item.status === "Pending Approval").length,
    [advances],
  );
  const recoverableCount = useMemo(
    () =>
      advances.filter(
        (item) =>
          item.recovered < item.amount &&
          ["Approved", "Paid", "Partially Recovered"].includes(item.status),
      ).length,
    [advances],
  );

  const selectedAdvance =
    advances.find((item) => item.id === selectedAdvanceId) ?? null;

  const runStatusUpdate = async (
    advance: AdvanceRecord,
    nextStatus: AdvanceStatus,
  ) => {
    const isApprovalAction =
      nextStatus === "Approved" || nextStatus === "Rejected";
    if (busyId) return;
    if (isApprovalAction && !canApprove) return;
    if (!isApprovalAction && !canManage) return;

    setBusyId(advance.id);
    setActionError("");
    try {
      await updateAdvanceStatus(advance.id, nextStatus, {
        approvedBy:
          nextStatus === "Approved"
            ? (user?.name ?? "Approving Manager")
            : undefined,
        rejectionReason:
          nextStatus === "Rejected"
            ? "Request rejected during review"
            : undefined,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update advance status.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const openRepaymentFor = (advanceId = "") => {
    setRepayAdvanceId(advanceId);
    setView("repayment");
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
            <span>Payroll</span>
            <span>/</span>
            <span className="text-[var(--color-brand)]">Advances</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">
            Advances
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs">
            <span className="text-[var(--color-text-muted)]">Active period: </span>
            <span className="font-semibold text-[var(--color-text)]">
              {activePeriod?.name ?? "Not set"}
            </span>
          </div>

          {canManage && view !== "new" && (
            <Button type="button" onClick={() => setView("new")}>
              <Plus size={16} />
              Register Advance
            </Button>
          )}
        </div>
      </header>

      {/* Quiet hairline summary strip */}
      <section className="grid grid-cols-2 divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Total Registered</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--color-text)]">
            {formatTZS(totalAdvanced)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Recovered</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--color-success)]">
            {formatTZS(totalRecovered)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Outstanding</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--color-text)]">
            {formatTZS(totalOutstanding)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[var(--color-text-muted)]">Active Recoveries</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--color-text)]">
            {recoverableCount}
          </p>
        </div>
      </section>

      {/* Navigation tabs — Register & Repayment only */}
      {view !== "new" && (
        <div
          role="tablist"
          className="flex gap-6 border-b border-[var(--color-border)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "register"}
            onClick={() => setView("register")}
            className={`-mb-px border-b-2 pb-3 text-sm transition-colors ${
              view === "register"
                ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
                : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
            }`}
          >
            Advance Register
            <span className="ml-2 text-xs tabular-nums text-[var(--color-text-muted)]">
              {advances.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={view === "repayment"}
            onClick={() => openRepaymentFor("")}
            className={`-mb-px border-b-2 pb-3 text-sm transition-colors ${
              view === "repayment"
                ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
                : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
            }`}
          >
            Repayment
            <span className="ml-2 text-xs tabular-nums text-[var(--color-text-muted)]">
              {recoverableCount}
            </span>
          </button>

          {canApprove && (
            <button
              type="button"
              role="tab"
              aria-selected={view === "approval"}
              onClick={() => setView("approval")}
              className={`-mb-px border-b-2 pb-3 text-sm transition-colors ${
                view === "approval"
                  ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Approvals
              <span className="ml-2 text-xs tabular-nums text-[var(--color-text-muted)]">
                {pendingApprovalCount}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Register view */}
      {view === "register" && (
        <div className="space-y-4">
          {/* Filter bar */}
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_13rem]">
            <div className="relative">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee, advance code or department"
                className="pl-9"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as AdvanceStatus | "All")
              }
              className={inputClass}
            >
              <option value="All">All statuses</option>
              {ALL_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className={inputClass}
            >
              <option value="All">All advance types</option>
              {typeOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <FormError message={advancesError || actionError} />

          {/* Standard Advance Register Ledger List */}
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            {advancesLoading ? (
              <div className="py-16 text-center text-sm text-[var(--color-text-secondary)]">
                Loading advances…
              </div>
            ) : filteredAdvances.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-medium text-[var(--color-text)]">
                  {advances.length === 0
                    ? "No advances registered yet"
                    : "No matching advance records"}
                </p>
                <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                  {advances.length === 0
                    ? "Click Register Advance to record a request."
                    : "Try clearing your search or status filter."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {filteredAdvances.map((advance) => {
                  const outstanding = Math.max(
                    advance.amount - advance.recovered,
                    0,
                  );
                  const pct =
                    advance.amount > 0
                      ? Math.min((advance.recovered / advance.amount) * 100, 100)
                      : 0;
                  const busy = busyId === advance.id;

                  return (
                    <li
                      key={advance.id}
                      className="flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-[var(--color-surface-hover)]/50 lg:flex-row lg:items-center"
                    >
                      {/* Employee & Reference */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-sm font-semibold text-[var(--color-text)]">
                            {advance.employeeName}
                          </span>
                          {advance.employeeNumber && (
                            <span className="text-xs tabular-nums text-[var(--color-text-muted)]">
                              {advance.employeeNumber}
                            </span>
                          )}
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${statusTone[advance.status]}`}
                          >
                            {advance.status}
                          </span>
                        </div>

                        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                          <span className="font-mono text-[var(--color-brand)]">
                            {advance.advanceCode}
                          </span>
                          {" · "}
                          {advance.type}
                          {advance.department ? ` · ${advance.department}` : ""}
                          {" · "}
                          Requested {formatDate(advance.requestDate)}
                          {advance.firstDeductionMonth
                            ? ` · Starts ${advance.firstDeductionMonth}`
                            : ""}
                        </p>
                      </div>

                      {/* Financials */}
                      <div className="flex flex-wrap items-center gap-6 lg:justify-end">
                        <div className="text-left lg:text-right">
                          <p className="text-xs text-[var(--color-text-muted)]">
                            Amount / Left
                          </p>
                          <p className="text-sm font-semibold tabular-nums text-[var(--color-text)]">
                            {formatTZS(advance.amount)}
                            <span className="ml-1.5 text-xs font-normal text-[var(--color-text-secondary)]">
                              ({formatTZS(outstanding)} left)
                            </span>
                          </p>
                          <div className="mt-1.5 h-1 w-32 overflow-hidden rounded-full bg-[var(--color-border)]">
                            <div
                              className="h-full rounded-full bg-[var(--color-brand)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        {/* Contextual row actions */}
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => setSelectedAdvanceId(advance.id)}
                            className="font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                          >
                            Details
                          </button>

                          {canManage && advance.status === "Draft" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runStatusUpdate(advance, "Pending Approval")
                              }
                              className="font-medium text-[var(--color-brand)] hover:underline disabled:opacity-50"
                            >
                              Submit
                            </button>
                          )}

                          {canApprove && advance.status === "Pending Approval" && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  runStatusUpdate(advance, "Approved")
                                }
                                className="font-medium text-[var(--color-success)] hover:underline disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  runStatusUpdate(advance, "Rejected")
                                }
                                className="font-medium text-[var(--color-danger)] hover:underline disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}

                          {canManage && advance.status === "Approved" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runStatusUpdate(advance, "Paid")}
                              className="font-medium text-[var(--color-brand)] hover:underline disabled:opacity-50"
                            >
                              Mark Paid
                            </button>
                          )}

                          {canManage &&
                            ["Approved", "Paid", "Partially Recovered"].includes(
                              advance.status,
                            ) && (
                              <button
                                type="button"
                                onClick={() => openRepaymentFor(advance.id)}
                                className="font-medium text-[var(--color-brand)] hover:underline"
                              >
                                Repay
                              </button>
                            )}

                          {canManage &&
                            ["Draft", "Pending Approval", "Approved"].includes(
                              advance.status,
                            ) && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  runStatusUpdate(advance, "Cancelled")
                                }
                                className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)] disabled:opacity-50"
                              >
                                Cancel
                              </button>
                            )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Register Advance form */}
      {view === "new" && (
        <AdvanceForm
          onCancel={() => setView("register")}
          onCreated={() => setView("register")}
        />
      )}

      {/* Repayment workspace */}
      {view === "repayment" && (
        <AdvanceRepayment
          key={repayAdvanceId || "default"}
          initialAdvanceId={repayAdvanceId}
          canManage={canManage}
          onViewDetails={(advance) => setSelectedAdvanceId(advance.id)}
        />
      )}

      {/* Approval queue */}
      {view === "approval" && canApprove && (
        <AdvanceApproval
          onViewDetails={(advance) => setSelectedAdvanceId(advance.id)}
        />
      )}

      {/* Details modal */}
      {selectedAdvance && (
        <AdvanceDetails
          advance={selectedAdvance}
          canManage={canManage}
          canApprove={canApprove}
          onClose={() => setSelectedAdvanceId(null)}
          onApprove={() => runStatusUpdate(selectedAdvance, "Approved")}
          onReject={() => runStatusUpdate(selectedAdvance, "Rejected")}
          onRecordRepayment={() => {
            const id = selectedAdvance.id;
            setSelectedAdvanceId(null);
            openRepaymentFor(id);
          }}
        />
      )}
    </div>
  );
}
