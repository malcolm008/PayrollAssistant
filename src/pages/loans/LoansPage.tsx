import {
  CheckCircle2,
  Eye,
  Plus,
  Search,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "../../components/ui/Button";
import { useAuth } from "../../hooks/useAuth";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import {
  canApproveTask,
  hasModuleAccess,
  isSystemAdmin,
} from "../../lib/permissions";
import { fetchLoans, updateLoanStatusRow } from "../../services/loans";
import {
  LOAN_CATEGORY_LABELS,
  type LoanCategory,
  type LoanRecord,
  type LoanStatus,
} from "../../types/loan";
import { LoanDetailModal } from "./LoanDetailModal";
import { LoanFormModal } from "./LoanFormModal";

type LoanViewTab = "ledger" | "approvals" | "remittance";

const formatTZS = (value: number) =>
  new Intl.NumberFormat("en-TZ", {
    style: "currency",
    currency: "TZS",
    maximumFractionDigits: 0,
  }).format(value || 0);

const STATUS_STYLE: Record<LoanStatus, string> = {
  Draft: "bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)]",
  "Pending Approval":
    "bg-[var(--color-warning)]/15 text-[var(--color-warning)]",
  Approved: "bg-[var(--color-info)]/15 text-[var(--color-info)]",
  Active: "bg-[var(--color-brand-soft)] text-[var(--color-brand)]",
  "Partially Repaid": "bg-[var(--color-brand-soft)] text-[var(--color-brand)]",
  "Fully Repaid": "bg-[var(--color-success)]/15 text-[var(--color-success)]",
  Paused: "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]",
  Rejected: "bg-[var(--color-danger)]/15 text-[var(--color-danger)]",
  Cancelled: "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]",
};

const ALL_STATUSES: LoanStatus[] = [
  "Draft",
  "Pending Approval",
  "Approved",
  "Active",
  "Partially Repaid",
  "Fully Repaid",
  "Paused",
  "Rejected",
  "Cancelled",
];

export default function LoansPage() {
  const { user, company } = useAuth();
  const { activePeriod } = usePayrollPeriod();
  const companyId = company?.id ?? user?.companyId ?? "";

  const canManage =
    isSystemAdmin(user) || hasModuleAccess(user, "payroll", 3);
  const canApprove = canApproveTask(user, "loan");
  const canDelete = isSystemAdmin(user);

  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [loadedCompanyId, setLoadedCompanyId] = useState("");
  const [loadError, setLoadError] = useState("");

  const [tab, setTab] = useState<LoanViewTab>("ledger");
  const [categoryFilter, setCategoryFilter] = useState<"all" | LoanCategory>(
    "all",
  );
  const [statusFilter, setStatusFilter] = useState<"All" | LoanStatus>("All");
  const [search, setSearch] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [selectedLoan, setSelectedLoan] = useState<LoanRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  useEffect(() => {
    if (!companyId) return;
    let active = true;

    const load = async () => {
      try {
        const rows = await fetchLoans(companyId);
        if (!active) return;
        setLoans(rows);
        setLoadError("");
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : "Could not load loans. Ensure migration 023 is applied.",
        );
      } finally {
        if (active) setLoadedCompanyId(companyId);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [companyId]);

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return loans.filter((loan) => {
      if (categoryFilter !== "all" && loan.loanCategory !== categoryFilter) {
        return false;
      }
      if (statusFilter !== "All" && loan.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        loan.loanCode.toLowerCase().includes(q) ||
        loan.employeeName.toLowerCase().includes(q) ||
        loan.employeeNumber.toLowerCase().includes(q) ||
        loan.loanTypeName.toLowerCase().includes(q) ||
        loan.lenderName.toLowerCase().includes(q) ||
        loan.externalReference.toLowerCase().includes(q)
      );
    });
  }, [loans, categoryFilter, statusFilter, search]);

  const pendingLoans = useMemo(
    () => loans.filter((l) => l.status === "Pending Approval"),
    [loans],
  );

  const metrics = useMemo(() => {
    const activeSet = new Set<LoanStatus>([
      "Approved",
      "Active",
      "Partially Repaid",
      "Fully Repaid",
      "Paused",
    ]);
    let portfolio = 0;
    let recovered = 0;
    for (const l of loans) {
      if (!activeSet.has(l.status)) continue;
      portfolio += l.totalRepayable;
      recovered += l.recoveredAmount;
    }
    return {
      portfolio,
      recovered,
      outstanding: Math.max(0, portfolio - recovered),
      pending: pendingLoans.length,
    };
  }, [loans, pendingLoans.length]);

  const remittanceGroups = useMemo(() => {
    const activeDeductionStatuses = new Set<LoanStatus>([
      "Approved",
      "Active",
      "Partially Repaid",
    ]);
    const map = new Map<
      string,
      {
        category: LoanCategory;
        lenderName: string;
        count: number;
        totalOutstanding: number;
        estimatedMonthly: number;
      }
    >();

    for (const l of loans) {
      if (!activeDeductionStatuses.has(l.status)) continue;
      const lender = l.lenderName.trim() || "Company";
      const key = `${l.loanCategory}::${lender.toLowerCase()}`;
      const existing = map.get(key) ?? {
        category: l.loanCategory,
        lenderName: lender,
        count: 0,
        totalOutstanding: 0,
        estimatedMonthly: 0,
      };
      const rem = Math.max(0, l.totalRepayable - l.recoveredAmount);
      const monthly =
        l.deductionMode === "fixed_amount"
          ? Math.min(l.monthlyDeduction, rem)
          : Math.min(
              Math.round(l.basicSalary * (l.deductionPercent / 100)),
              rem,
            );

      existing.count += 1;
      existing.totalOutstanding += rem;
      existing.estimatedMonthly += monthly;
      map.set(key, existing);
    }

    return Array.from(map.values()).sort(
      (a, b) => b.totalOutstanding - a.totalOutstanding,
    );
  }, [loans]);

  const handleQuickReview = async (
    loan: LoanRecord,
    nextStatus: "Active" | "Rejected",
  ) => {
    if (!canApprove || busyId) return;
    setBusyId(loan.id);
    setActionError("");
    try {
      const updated = await updateLoanStatusRow(
        companyId,
        loan.id,
        nextStatus,
        {
          approvedBy: user?.name ?? "Loan Approver",
          rejectionReason:
            nextStatus === "Rejected" ? "Rejected during review" : undefined,
        },
      );
      setLoans((prev) =>
        prev.map((item) =>
          item.id === loan.id
            ? { ...updated, repayments: item.repayments }
            : item,
        ),
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update loan status.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const defaultMonth = (
    activePeriod?.startDate || new Date().toISOString().slice(0, 10)
  ).slice(0, 7);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--color-text)]">
            Employee Loans &amp; Recoveries
          </h1>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Manage in-house staff loans, Tanzania government deductions (e.g.
            HESLB), and third-party bank check-off facilities.
          </p>
        </div>

        {canManage && (
          <Button type="button" onClick={() => setShowForm(true)}>
            <Plus size={15} />
            Record Loan
          </Button>
        )}
      </div>

      {/* Ledger Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-[var(--color-border)] overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <MetricCell
          label="Active Loan Portfolio"
          value={formatTZS(metrics.portfolio)}
        />
        <MetricCell
          label="Recovered to Date"
          value={formatTZS(metrics.recovered)}
          tone="success"
        />
        <MetricCell
          label="Outstanding Balance"
          value={formatTZS(metrics.outstanding)}
          tone="brand"
        />
        <MetricCell
          label="Awaiting Approval"
          value={String(metrics.pending)}
          tone={metrics.pending > 0 ? "warning" : "default"}
        />
      </div>

      {loadError && (
        <div className="rounded-lg border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
          {loadError}
        </div>
      )}

      {actionError && (
        <div className="rounded-lg border border-[var(--color-danger)]/40 bg-[var(--color-danger)]/10 px-4 py-3 text-xs text-[var(--color-danger)]">
          {actionError}
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border)]">
        <div className="flex gap-6">
          <TabButton
            active={tab === "ledger"}
            onClick={() => setTab("ledger")}
            label={`Loan Ledger (${loans.length})`}
          />
          <TabButton
            active={tab === "approvals"}
            onClick={() => setTab("approvals")}
            label="Review & Approvals"
            badge={pendingLoans.length}
          />
          <TabButton
            active={tab === "remittance"}
            onClick={() => setTab("remittance")}
            label={`Lender Remittances (${remittanceGroups.length})`}
          />
        </div>
      </div>

      {/* Tab 1: Loan Ledger */}
      {tab === "ledger" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Category Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All Categories" },
                  { id: "in_house", label: "In-House / Company" },
                  { id: "government", label: "Government (TZ)" },
                  { id: "third_party", label: "Third-Party / Bank" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategoryFilter(item.id)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    categoryFilter === item.id
                      ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                      : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search staff, lender, HESLB ref..."
                  className="h-9 w-full rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] pl-8 pr-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)] sm:w-64"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "All" | LoanStatus)
                }
                className="h-9 rounded-[4px] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              >
                <option value="All">All Statuses</option>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="px-4 py-3">Loan ID</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Category &amp; Lender</th>
                  <th className="px-4 py-3 text-right">Repayable</th>
                  <th className="px-4 py-3">Monthly Rule</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-[var(--color-text-muted)]"
                    >
                      Loading loans...
                    </td>
                  </tr>
                ) : filteredLoans.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-[var(--color-text-muted)]"
                    >
                      No loan records match the active filters.
                    </td>
                  </tr>
                ) : (
                  filteredLoans.map((loan) => {
                    const remaining = Math.max(
                      0,
                      loan.totalRepayable - loan.recoveredAmount,
                    );
                    return (
                      <tr
                        key={loan.id}
                        className="transition-colors hover:bg-[var(--color-surface-hover)]"
                      >
                        <td className="px-4 py-3 align-top">
                          <span className="font-mono font-semibold text-[var(--color-brand)]">
                            {loan.loanCode}
                          </span>
                          <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                            Start {loan.firstDeductionMonth}
                          </p>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-[var(--color-text)]">
                            {loan.employeeName}
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                            {loan.employeeNumber}
                            {loan.department ? ` · ${loan.department}` : ""}
                          </p>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-[var(--color-text)]">
                            {loan.loanTypeName}
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                            {LOAN_CATEGORY_LABELS[loan.loanCategory]} ·{" "}
                            {loan.lenderName || "Company"}
                            {loan.externalReference
                              ? ` · ${loan.externalReference}`
                              : ""}
                          </p>
                        </td>

                        <td className="px-4 py-3 text-right align-top font-mono text-[var(--color-text)]">
                          {formatTZS(loan.totalRepayable)}
                        </td>

                        <td className="px-4 py-3 align-top">
                          <span className="font-mono text-[var(--color-text-secondary)]">
                            {loan.deductionMode === "percent_basic"
                              ? `${loan.deductionPercent}% Basic`
                              : loan.deductionMode === "percent_gross"
                                ? `${loan.deductionPercent}% Gross`
                                : `${formatTZS(loan.monthlyDeduction)}/mo`}
                          </span>
                          <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                            {loan.repaymentMethod}
                          </p>
                        </td>

                        <td className="px-4 py-3 text-right align-top font-mono font-semibold text-[var(--color-text)]">
                          {formatTZS(remaining)}
                        </td>

                        <td className="px-4 py-3 align-top">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[loan.status]}`}
                          >
                            {loan.status}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-right align-top">
                          <button
                            type="button"
                            onClick={() => setSelectedLoan(loan)}
                            className="inline-flex items-center gap-1 rounded border border-[var(--color-border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-brand)] hover:text-[var(--color-brand)]"
                          >
                            <Eye size={12} />
                            Manage
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Review & Approvals */}
      {tab === "approvals" && (
        <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
          {pendingLoans.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <CheckCircle2
                size={28}
                className="mx-auto mb-2 text-[var(--color-success)]"
              />
              <p className="text-sm font-medium text-[var(--color-text)]">
                No pending loan approvals
              </p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                Submitted loan applications requiring authorization will appear
                here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {pendingLoans.map((loan) => {
                const isBusy = busyId === loan.id;
                const estMonthly =
                  loan.deductionMode === "fixed_amount"
                    ? loan.monthlyDeduction
                    : Math.round(
                        loan.basicSalary * (loan.deductionPercent / 100),
                      );
                return (
                  <div
                    key={loan.id}
                    className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[var(--color-brand)]">
                          {loan.loanCode}
                        </span>
                        <span className="rounded border border-[var(--color-border)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-secondary)]">
                          {LOAN_CATEGORY_LABELS[loan.loanCategory]}
                        </span>
                      </div>

                      <p className="mt-1 text-sm font-semibold text-[var(--color-text)]">
                        {loan.employeeName} ({loan.employeeNumber})
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                        {loan.loanTypeName} · Lender:{" "}
                        {loan.lenderName || "Company"} · Starts{" "}
                        {loan.firstDeductionMonth}
                      </p>
                      {loan.purpose && (
                        <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                          {loan.purpose}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-5">
                      <div className="text-right">
                        <p className="font-mono text-sm font-semibold text-[var(--color-text)]">
                          {formatTZS(loan.principalAmount)}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          Est. {formatTZS(estMonthly)}/mo
                          {loan.basicSalary > 0
                            ? ` (${Math.round((estMonthly / loan.basicSalary) * 100)}% of Basic)`
                            : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => setSelectedLoan(loan)}
                        >
                          Inspect
                        </Button>

                        {canApprove ? (
                          <>
                            <Button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleQuickReview(loan, "Active")
                              }
                            >
                              <CheckCircle2 size={13} />
                              Approve
                            </Button>
                            <Button
                              type="button"
                              variant="danger"
                              disabled={isBusy}
                              onClick={() =>
                                void handleQuickReview(loan, "Rejected")
                              }
                            >
                              <XCircle size={13} />
                              Reject
                            </Button>
                          </>
                        ) : (
                          <span className="rounded border border-[var(--color-border)] px-2.5 py-1 text-[11px] text-[var(--color-text-muted)]">
                            Requires Loan Approver role
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Remittance Summary */}
      {tab === "remittance" && (
        <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Lender / Institution</th>
                <th className="px-4 py-3 text-right">Active Loans</th>
                <th className="px-4 py-3 text-right">Est. Monthly Deduction</th>
                <th className="px-4 py-3 text-right">Total Remaining Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {remittanceGroups.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-12 text-center text-[var(--color-text-muted)]"
                  >
                    No active payroll-deductible loans found.
                  </td>
                </tr>
              ) : (
                remittanceGroups.map((g) => (
                  <tr key={`${g.category}-${g.lenderName}`}>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                      {LOAN_CATEGORY_LABELS[g.category]}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--color-text)]">
                      {g.lenderName}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--color-text)]">
                      {g.count}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--color-brand)]">
                      {formatTZS(g.estimatedMonthly)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--color-text)]">
                      {formatTZS(g.totalOutstanding)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <LoanFormModal
          companyId={companyId}
          userId={user?.id}
          userName={user?.name}
          payrollPeriodId={activePeriod?.id}
          defaultMonth={defaultMonth}
          canApprove={canApprove}
          onCreated={(created) => setLoans((prev) => [created, ...prev])}
          onClose={() => setShowForm(false)}
        />
      )}

      {selectedLoan && (
        <LoanDetailModal
          loan={selectedLoan}
          companyId={companyId}
          userName={user?.name}
          canManage={canManage}
          canApprove={canApprove}
          canDelete={canDelete}
          onUpdated={(updated) => {
            setLoans((prev) =>
              prev.map((l) => (l.id === updated.id ? updated : l)),
            );
            setSelectedLoan(updated);
          }}
          onDeleted={(loanId) =>
            setLoans((prev) => prev.filter((l) => l.id !== loanId))
          }
          onClose={() => setSelectedLoan(null)}
        />
      )}
    </div>
  );
}

function MetricCell({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "brand" | "success" | "warning";
}) {
  const color =
    tone === "brand"
      ? "text-[var(--color-brand)]"
      : tone === "success"
        ? "text-[var(--color-success)]"
        : tone === "warning"
          ? "text-[var(--color-warning)]"
          : "text-[var(--color-text)]";
  return (
    <div className="px-4 py-3.5">
      <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
        {label}
      </p>
      <p className={`mt-1 font-mono text-base font-semibold ${color}`}>
        {value}
      </p>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  label,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`-mb-px inline-flex items-center gap-2 border-b-2 pb-2.5 text-xs font-medium transition-colors ${
        active
          ? "border-[var(--color-brand)] font-semibold text-[var(--color-text)]"
          : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
      }`}
    >
      <span>{label}</span>
      {typeof badge === "number" && badge > 0 && (
        <span className="rounded-full bg-[var(--color-warning)]/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--color-warning)]">
          {badge}
        </span>
      )}
    </button>
  );
}
