import {
  Building2,
  Calendar,
  Clock,
  Eye,
  FileBarChart2,
  FileSpreadsheet,
  Filter,
  Loader2,
  Search,
  Settings2,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import Button from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { useAuth } from "../../hooks/useAuth";
import { useCompany } from "../../hooks/useCompany";
import { useEmployees } from "../../hooks/useEmployees";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import { hasModuleAccess, isSystemAdmin } from "../../lib/permissions";
import { buildReportDocument, REPORT_CATALOG } from "../../lib/reportBuilder";
import { logSystemNotification } from "../../services/notificationLogger";
import {
  buildDefaultReportSettings,
  fetchCompanyReportSettings,
  saveCompanyReportSettings,
} from "../../services/reportSettings";
import type {
  CompanyReportSettings,
  ReportCategory,
  ReportDefinition,
  ReportDocumentData,
  ReportId,
} from "../../types/report";
import ReportCustomizeModal from "./ReportCustomizeModal";
import ReportPreviewModal from "./ReportPreviewModal";

const CATEGORIES: Array<{ id: "all" | ReportCategory; label: string }> = [
  { id: "all", label: "All Reports" },
  { id: "payroll", label: "Payroll" },
  { id: "attendance", label: "Attendance" },
  { id: "employees", label: "Employees" },
  { id: "management", label: "Management" },
];

const CATEGORY_ICON_MAP = {
  payroll: FileSpreadsheet,
  attendance: Clock,
  employees: Users,
  management: TrendingUp,
};

export default function ReportsPage() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? "";
  const { company, departments } = useCompany();
  const { employees } = useEmployees();
  const { periods, activePeriod } = usePayrollPeriod();

  const [category, setCategory] = useState<"all" | ReportCategory>("all");
  const [search, setSearch] = useState("");
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
  const [attendanceDate, setAttendanceDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [departmentFilter, setDepartmentFilter] = useState("ALL");

  const [loadedCompanyId, setLoadedCompanyId] = useState("");
  const [reportSettings, setReportSettings] = useState<CompanyReportSettings>(
    () => buildDefaultReportSettings(companyId, company?.name ?? ""),
  );

  const [customizing, setCustomizing] = useState(false);
  const [generatingId, setGeneratingId] = useState<ReportId | null>(null);
  const [previewDoc, setPreviewDoc] = useState<ReportDocumentData | null>(null);
  const [error, setError] = useState("");

  const canCustomizeTemplate =
    isSystemAdmin(user) ||
    hasModuleAccess(user, "payroll", "manage") ||
    hasModuleAccess(user, "employees", "manage");

  useEffect(() => {
    if (!companyId) return;
    let active = true;

    const loadSettings = async () => {
      try {
        const fetched = await fetchCompanyReportSettings(
          companyId,
          company?.name ?? "",
        );
        if (!active) return;
        setReportSettings(fetched);
      } finally {
        if (active) setLoadedCompanyId(companyId);
      }
    };

    void loadSettings();
    return () => {
      active = false;
    };
  }, [companyId, company?.name]);

  const effectiveSettings = useMemo(
    () =>
      loadedCompanyId === companyId
        ? reportSettings
        : buildDefaultReportSettings(companyId, company?.name ?? ""),
    [company?.name, companyId, loadedCompanyId, reportSettings],
  );

  const effectivePeriod = useMemo(() => {
    if (selectedPeriodId) {
      return periods.find((p) => p.id === selectedPeriodId) ?? activePeriod ?? periods[0] ?? null;
    }
    return activePeriod ?? periods[0] ?? null;
  }, [activePeriod, periods, selectedPeriodId]);

  const departmentOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of departments) {
      if (d.name.trim()) set.add(d.name.trim());
    }
    for (const e of employees) {
      if (e.department.trim()) set.add(e.department.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [departments, employees]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return REPORT_CATALOG.filter((item) => {
      const matchesCategory =
        category === "all" || item.category === category;
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [category, search]);

  const counts = useMemo(
    () => ({
      total: REPORT_CATALOG.length,
      payroll: REPORT_CATALOG.filter((r) => r.category === "payroll").length,
      attendance: REPORT_CATALOG.filter((r) => r.category === "attendance").length,
      employees: REPORT_CATALOG.filter((r) => r.category === "employees").length,
      management: REPORT_CATALOG.filter((r) => r.category === "management").length,
    }),
    [],
  );

  const openReport = async (def: ReportDefinition) => {
    if (!companyId || generatingId) return;
    setGeneratingId(def.id);
    setError("");
    try {
      const doc = await buildReportDocument({
        reportId: def.id,
        companyId,
        companyName: effectiveSettings.displayName || company?.name || "",
        referencePrefix: effectiveSettings.referencePrefix,
        generatedBy: user?.name || user?.email || "System User",
        period: effectivePeriod,
        attendanceDate,
        departmentFilter,
        employees,
      });
      setPreviewDoc(doc);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to build report data.",
      );
    } finally {
      setGeneratingId(null);
    }
  };

  const handleSaveTemplate = async (next: CompanyReportSettings) => {
    const saved = await saveCompanyReportSettings(next, user?.id);
    setReportSettings(saved);
    setLoadedCompanyId(companyId);
    void logSystemNotification({
      companyId,
      category: "report",
      severity: "info",
      title: "Report Branding Template Updated",
      message: `Updated report logo, header metadata, and ${saved.signatories.filter((s) => s.enabled).length} active signatory block(s).`,
      actionPath: "/reports",
      actorId: user?.id,
      actorName: user?.name,
    });
  };

  const activeSignatoriesCount = effectiveSettings.signatories.filter(
    (s) => s.enabled,
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-text)]">
            Reports & Compliance Statements
          </h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Generate live payroll registers, statutory deduction schedules,
            attendance logs, and executive cost reports styled with your
            company template.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Active Branding Chip */}
          <div className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2">
            {effectiveSettings.logoDataUrl ? (
              <img
                src={effectiveSettings.logoDataUrl}
                alt="Company Logo"
                className="h-7 max-w-[70px] rounded object-contain bg-white px-1"
              />
            ) : (
              <div
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: effectiveSettings.accentColor }}
              >
                <Building2 size={14} />
              </div>
            )}
            <div className="text-left">
              <p className="text-xs font-semibold text-[var(--color-text)]">
                {effectiveSettings.displayName ||
                  company?.name ||
                  "Company Template"}
              </p>
              <p className="text-[10px] text-[var(--color-text-muted)]">
                Prefix: {effectiveSettings.referencePrefix} •{" "}
                {activeSignatoriesCount} Signatory Block(s)
              </p>
            </div>
          </div>

          {canCustomizeTemplate && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCustomizing(true)}
            >
              <Settings2 size={15} />
              Customize Template
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--color-danger)]/40 bg-[var(--color-danger-soft)] px-4 py-3 text-xs text-[var(--color-danger)]">
          {error}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <SummaryCard
          label="Total Reports"
          value={counts.total}
          icon={FileBarChart2}
          tone="brand"
        />
        <SummaryCard
          label="Payroll"
          value={counts.payroll}
          icon={FileSpreadsheet}
          tone="success"
        />
        <SummaryCard
          label="Attendance"
          value={counts.attendance}
          icon={Clock}
          tone="warning"
        />
        <SummaryCard
          label="Employees"
          value={counts.employees}
          icon={Users}
          tone="default"
        />
        <SummaryCard
          label="Management"
          value={counts.management}
          icon={TrendingUp}
          tone="brand"
        />
      </div>

      {/* Filters & Scope Toolbar */}
      <Card>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((item) => {
              const active = category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--color-brand)] text-white"
                      : "bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search reports..."
                className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] pl-9 pr-3 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] outline-none focus:border-[var(--color-brand)]"
              />
            </div>

            <div className="relative">
              <Calendar
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              />
              <select
                value={effectivePeriod?.id ?? ""}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] pl-9 pr-3 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              >
                {periods.length === 0 ? (
                  <option value="">No payroll period</option>
                ) : (
                  periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="relative">
              <Filter
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              />
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] pl-9 pr-3 text-sm text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
              >
                <option value="ALL">All Departments</option>
                {departmentOptions.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3">
              <span className="text-[11px] font-medium text-[var(--color-text-muted)] whitespace-nowrap">
                Daily Log Date
              </span>
              <input
                type="date"
                value={attendanceDate}
                onChange={(e) => setAttendanceDate(e.target.value)}
                className="h-10 w-full bg-transparent text-sm text-[var(--color-text)] outline-none"
              />
            </label>
          </div>
        </div>
      </Card>

      {/* Report Grid */}
      {filteredReports.length === 0 ? (
        <Card>
          <p className="py-12 text-center text-sm text-[var(--color-text-muted)]">
            No reports match your search criteria.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredReports.map((report) => {
            const Icon = CATEGORY_ICON_MAP[report.category];
            const isGenerating = generatingId === report.id;

            return (
              <div
                key={report.id}
                className="flex flex-col justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 transition-colors hover:border-[var(--color-border-strong)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
                        <Icon size={18} />
                      </div>
                      <div>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--color-text-muted)]">
                          {report.category}
                        </span>
                        <h3 className="text-sm font-semibold text-[var(--color-text)]">
                          {report.title}
                        </h3>
                      </div>
                    </div>

                    {report.requiresOfficialSignoff && (
                      <span
                        title="Includes authorized personnel signature blocks"
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--color-success-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-success)]"
                      >
                        <ShieldCheck size={11} />
                        Sign-off
                      </span>
                    )}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {report.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    {report.category === "attendance" &&
                    report.id === "daily-attendance"
                      ? attendanceDate
                      : effectivePeriod?.name || "Live Data"}
                  </span>

                  <Button
                    type="button"
                    variant="secondary"
                    className="h-8 px-3 text-xs"
                    disabled={Boolean(generatingId)}
                    onClick={() => void openReport(report)}
                  >
                    {isGenerating ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Eye size={13} />
                    )}
                    {isGenerating ? "Building..." : "Generate Report"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Template Customization Modal */}
      {customizing && (
        <ReportCustomizeModal
          settings={effectiveSettings}
          companyName={company?.name ?? ""}
          onClose={() => setCustomizing(false)}
          onSave={handleSaveTemplate}
        />
      )}

      {/* Live Report Preview, Print / PDF & CSV Export Modal */}
      {previewDoc && (
        <ReportPreviewModal
          report={previewDoc}
          company={company}
          settings={effectiveSettings}
          onClose={() => setPreviewDoc(null)}
          onCustomize={() => setCustomizing(true)}
          onExported={(mode) => {
            void logSystemNotification({
              companyId,
              category: "report",
              severity: "info",
              title: `${previewDoc.title} ${mode === "csv" ? "Exported (CSV)" : "Printed / Saved PDF"}`,
              message: `Reference ${previewDoc.referenceCode} (${previewDoc.periodLabel}) generated using ${previewDoc.dataSourceNote}.`,
              actionPath: "/reports",
              actorId: user?.id,
              actorName: user?.name,
            });
          }}
        />
      )}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ size?: number }>;
  tone: "default" | "brand" | "success" | "warning";
}) {
  const toneClass =
    tone === "brand"
      ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
      : tone === "success"
        ? "bg-[var(--color-success-soft)] text-[var(--color-success)]"
        : tone === "warning"
          ? "bg-[var(--color-warning-soft)] text-[var(--color-warning)]"
          : "bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)]";

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-[var(--color-text-secondary)]">
          {label}
        </span>
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${toneClass}`}
        >
          <Icon size={16} />
        </div>
      </div>
      <p className="mt-2 text-2xl font-bold text-[var(--color-text)]">
        {value}
      </p>
    </div>
  );
}
