import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  FileBarChart2,
  KeyRound,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { Spinner } from "../../components/ui/Spinner";
import { useAuth } from "../../hooks/useAuth";
import {
  build12MonthProfitProjection,
  buildMultiYearProjection,
  buildOwnerMetricsSummary,
  daysUntilDate,
  formatMoneyTzs,
} from "../../lib/ownerProjections";
import {
  addCompanyAdministrator,
  addPlatformOperatingCost,
  addPlatformSuperAdmin,
  createCompanyWithAdmin,
  deletePlatformOperatingCost,
  fetchOwnerOverviewSnapshot,
  renewCompanySubscription,
  saveProjectionSettings,
  sendCompanyAdminPasswordReset,
  toggleCompanyAdminStatus,
  updateCompanySubscription,
} from "../../services/superAdmin";
import type {
  CompanySubscriptionRecord,
  OwnerCompanyAdminRecord,
  OwnerCompanyRecord,
  OwnerOverviewSnapshot,
  SubscriptionStatus,
} from "../../types/superAdmin";

type OwnerTab =
  | "overview"
  | "companies"
  | "subscriptions"
  | "projections"
  | "reports";

type OwnerReportKind =
  | "portfolio"
  | "renewals"
  | "payments"
  | "projections";

const COST_CATEGORIES = [
  "Hosting & Cloud",
  "Support & Operations",
  "Licensing & Compliance",
  "Sales & Onboarding",
  "Other",
];

function csvEscape(value: unknown): string {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [
    headers.map(csvEscape).join(","),
    ...rows.map((r) => r.map(csvEscape).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function subscriptionBadge(status: SubscriptionStatus, endDate: string) {
  const days = daysUntilDate(endDate);
  if (status === "Suspended") {
    return "bg-[var(--color-danger)]/15 text-[var(--color-danger)]";
  }
  if (status === "Expired" || days < 0) {
    return "bg-[var(--color-danger)]/15 text-[var(--color-danger)]";
  }
  if (status === "Grace Period" || days <= 30) {
    return "bg-[var(--color-warning-soft)] text-[var(--color-warning)]";
  }
  return "bg-[var(--color-success-soft)] text-[var(--color-success)]";
}

function subscriptionDisplayLabel(status: SubscriptionStatus, endDate: string) {
  const days = daysUntilDate(endDate);
  if (status === "Active" && days < 0) return "Overdue";
  if (status === "Active" && days <= 30) return `Expiring `;
  return status;
}

export function OwnerConsolePage() {
  const navigate = useNavigate();
  const { superAdmin, user, company, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<OwnerTab>("overview");
  const [snapshot, setSnapshot] = useState<OwnerOverviewSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [subFilter, setSubFilter] = useState<"ALL" | SubscriptionStatus | "EXPIRING">("ALL");

  // Modals
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [selectedCompanyForAdmins, setSelectedCompanyForAdmins] =
    useState<OwnerCompanyRecord | null>(null);
  const [renewTarget, setRenewTarget] = useState<{
    company: OwnerCompanyRecord;
    subscription: CompanySubscriptionRecord;
  } | null>(null);
  const [selectedReport, setSelectedReport] = useState<OwnerReportKind>("portfolio");

  // Add Company Form
  const today = new Date().toISOString().slice(0, 10);
  const nextYearDate = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().slice(0, 10);
  })();

  const [companyForm, setCompanyForm] = useState({
    code: "",
    name: "",
    registrationNumber: "",
    tinNumber: "",
    phone: "",
    email: "",
    city: "",
    annualFee: 1_200_000,
    startDate: today,
    endDate: nextYearDate,
    markPaid: true,
    paymentMethod: "Bank Transfer",
    paymentReference: "",
    createAdmin: true,
    adminFullName: "",
    adminEmail: "",
    adminPassword: "",
  });
  const [savingCompany, setSavingCompany] = useState(false);

  // Add Company Admin Form
  const [adminForm, setAdminForm] = useState({
    fullName: "",
    email: "",
    password: "",
  });
  const [savingAdmin, setSavingAdmin] = useState(false);

  // Renew Subscription Form
  const [renewForm, setRenewForm] = useState({
    amount: 1_200_000,
    paymentDate: today,
    paymentMethod: "Bank Transfer",
    reference: "",
  });
  const [savingRenew, setSavingRenew] = useState(false);

  // Projections & Costs Form
  const [settingsDraft, setSettingsDraft] = useState({
    defaultAnnualFee: 1_200_000,
    expectedNewCompaniesYearly: 6,
    expectedRenewalRatePercent: 92,
    gracePeriodDays: 14,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [newCost, setNewCost] = useState({
    category: COST_CATEGORIES[0],
    description: "",
    monthlyAmount: 0,
  });
  const [savingCost, setSavingCost] = useState(false);

  // Add Co-Owner Form
  const [ownerForm, setOwnerForm] = useState({
    fullName: "",
    email: "",
    password: "",
  });
  const [savingOwner, setSavingOwner] = useState(false);

  const applySnapshot = (data: OwnerOverviewSnapshot) => {
    setSnapshot(data);
    setSettingsDraft({
      defaultAnnualFee: data.projectionSettings.defaultAnnualFee,
      expectedNewCompaniesYearly:
        data.projectionSettings.expectedNewCompaniesYearly,
      expectedRenewalRatePercent:
        data.projectionSettings.expectedRenewalRatePercent,
      gracePeriodDays: data.projectionSettings.gracePeriodDays,
    });
    setCompanyForm((prev) => ({
      ...prev,
      annualFee: data.projectionSettings.defaultAnnualFee,
    }));
  };

  const loadSnapshot = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchOwnerOverviewSnapshot();
      applySnapshot(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load System Owner console data. Make sure migration 028 has been executed.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;

    fetchOwnerOverviewSnapshot()
      .then((data) => {
        if (!cancelled) {
          setSnapshot(data);
          setSettingsDraft({
            defaultAnnualFee: data.projectionSettings.defaultAnnualFee,
            expectedNewCompaniesYearly:
              data.projectionSettings.expectedNewCompaniesYearly,
            expectedRenewalRatePercent:
              data.projectionSettings.expectedRenewalRatePercent,
            gracePeriodDays: data.projectionSettings.gracePeriodDays,
          });
          setCompanyForm((prev) => ({
            ...prev,
            annualFee: data.projectionSettings.defaultAnnualFee,
          }));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load System Owner console data. Make sure migration 028 has been executed.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const subscriptionByCompany = useMemo(() => {
    const map = new Map<string, CompanySubscriptionRecord>();
    for (const s of snapshot?.subscriptions ?? []) {
      map.set(s.companyId, s);
    }
    return map;
  }, [snapshot]);

  const adminsByCompany = useMemo(() => {
    const map = new Map<string, OwnerCompanyAdminRecord[]>();
    for (const p of snapshot?.profiles ?? []) {
      if (p.role !== "administrator") continue;
      const list = map.get(p.companyId) ?? [];
      list.push(p);
      map.set(p.companyId, list);
    }
    return map;
  }, [snapshot]);

  const staffCountsByCompany = useMemo(() => {
    const map = new Map<string, { activeEmployees: number; totalUsers: number }>();
    for (const c of snapshot?.companies ?? []) {
      map.set(c.id, { activeEmployees: 0, totalUsers: 0 });
    }
    for (const p of snapshot?.profiles ?? []) {
      const entry = map.get(p.companyId);
      if (entry && p.status === "Active") entry.totalUsers += 1;
    }
    for (const e of snapshot?.employees ?? []) {
      const entry = map.get(e.companyId);
      if (entry && e.status === "Active") entry.activeEmployees += 1;
    }
    return map;
  }, [snapshot]);

  const metrics = useMemo(() => {
    if (!snapshot) return null;
    return buildOwnerMetricsSummary({
      companies: snapshot.companies,
      profiles: snapshot.profiles,
      employees: snapshot.employees,
      subscriptions: snapshot.subscriptions,
      payments: snapshot.payments,
      operatingCosts: snapshot.operatingCosts,
      settings: {
        ...snapshot.projectionSettings,
        ...settingsDraft,
      },
    });
  }, [snapshot, settingsDraft]);

  const monthlyProjections = useMemo(() => {
    if (!snapshot) return [];
    return build12MonthProfitProjection({
      subscriptions: snapshot.subscriptions,
      operatingCosts: snapshot.operatingCosts,
      settings: {
        ...snapshot.projectionSettings,
        ...settingsDraft,
      },
    });
  }, [snapshot, settingsDraft]);

  const multiYearProjections = useMemo(() => {
    if (!snapshot) return [];
    return buildMultiYearProjection({
      subscriptions: snapshot.subscriptions,
      operatingCosts: snapshot.operatingCosts,
      settings: {
        ...snapshot.projectionSettings,
        ...settingsDraft,
      },
    });
  }, [snapshot, settingsDraft]);

  const filteredCompanies = useMemo(() => {
    const list = snapshot?.companies ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [snapshot, search]);

  const filteredSubscriptions = useMemo(() => {
    const list = snapshot?.subscriptions ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((sub) => {
      const company = snapshot?.companies.find((c) => c.id === sub.companyId);
      const matchesSearch =
        !q ||
        (company?.name ?? "").toLowerCase().includes(q) ||
        (company?.code ?? "").toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (subFilter === "ALL") return true;
      if (subFilter === "EXPIRING") {
        const d = daysUntilDate(sub.endDate);
        return d <= 30 && sub.status !== "Suspended";
      }
      return sub.status === subFilter;
    });
  }, [snapshot, search, subFilter]);

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCompany) return;
    setError("");
    setNotice("");

    if (!companyForm.code.trim() || !companyForm.name.trim()) {
      setError("Company code and name are required.");
      return;
    }

    setSavingCompany(true);
    try {
      const res = await createCompanyWithAdmin({
        code: companyForm.code,
        name: companyForm.name,
        registrationNumber: companyForm.registrationNumber,
        tinNumber: companyForm.tinNumber,
        phone: companyForm.phone,
        email: companyForm.email,
        city: companyForm.city,
        annualFee: companyForm.annualFee,
        startDate: companyForm.startDate,
        endDate: companyForm.endDate,
        markPaid: companyForm.markPaid,
        paymentMethod: companyForm.paymentMethod,
        paymentReference: companyForm.paymentReference,
        adminFullName: companyForm.createAdmin ? companyForm.adminFullName : undefined,
        adminEmail: companyForm.createAdmin ? companyForm.adminEmail : undefined,
        adminPassword: companyForm.createAdmin ? companyForm.adminPassword : undefined,
      });

      setShowAddCompany(false);
      setCompanyForm((prev) => ({
        ...prev,
        code: "",
        name: "",
        registrationNumber: "",
        tinNumber: "",
        phone: "",
        email: "",
        city: "",
        paymentReference: "",
        adminFullName: "",
        adminEmail: "",
        adminPassword: "",
      }));
      setNotice(
        res.warning ||
          `Company "${companyForm.name.trim()}" onboarded with Full System Access yearly license.`,
      );
      await loadSnapshot();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to onboard company.",
      );
    } finally {
      setSavingCompany(false);
    }
  };

  const handleAddCompanyAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyForAdmins || savingAdmin) return;
    setError("");
    setNotice("");

    setSavingAdmin(true);
    try {
      await addCompanyAdministrator({
        companyId: selectedCompanyForAdmins.id,
        fullName: adminForm.fullName,
        email: adminForm.email,
        password: adminForm.password || undefined,
      });
      setAdminForm({ fullName: "", email: "", password: "" });
      setNotice(
        `Administrator added for ${selectedCompanyForAdmins.name}.`,
      );
      await loadSnapshot();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to add administrator. Ensure the 'super-admin' Edge Function is deployed.",
      );
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleToggleAdmin = async (admin: OwnerCompanyAdminRecord) => {
    setError("");
    setNotice("");
    const nextStatus = admin.status === "Active" ? "Inactive" : "Active";
    try {
      await toggleCompanyAdminStatus({
        userId: admin.id,
        status: nextStatus,
      });
      setNotice(`${admin.fullName} set to ${nextStatus}.`);
      await loadSnapshot();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update administrator.",
      );
    }
  };

  const handleResetAdminPassword = async (admin: OwnerCompanyAdminRecord) => {
    setError("");
    setNotice("");
    try {
      await sendCompanyAdminPasswordReset(admin.id);
      setNotice(`Password reset link sent to ${admin.email}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send password reset.",
      );
    }
  };

  const handleRenewSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewTarget || savingRenew) return;
    setError("");
    setNotice("");
    setSavingRenew(true);
    try {
      await renewCompanySubscription({
        company: renewTarget.company,
        subscription: renewTarget.subscription,
        amount: renewForm.amount,
        paymentDate: renewForm.paymentDate,
        paymentMethod: renewForm.paymentMethod,
        reference: renewForm.reference,
        recordedBy: superAdmin?.fullName || "System Owner",
      });
      setNotice(
        `${renewTarget.company.name} renewed for 1 year and payment recorded.`,
      );
      setRenewTarget(null);
      await loadSnapshot();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to renew subscription.",
      );
    } finally {
      setSavingRenew(false);
    }
  };

  const handleToggleSubscriptionSuspension = async (
    sub: CompanySubscriptionRecord,
    companyName: string,
  ) => {
    const nextStatus: SubscriptionStatus =
      sub.status === "Suspended" ? "Active" : "Suspended";
    setError("");
    setNotice("");
    try {
      await updateCompanySubscription(sub.id, { status: nextStatus });
      setNotice(`${companyName} license marked ${nextStatus}.`);
      await loadSnapshot();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update license status.",
      );
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError("");
    setNotice("");
    try {
      await saveProjectionSettings(settingsDraft);
      setNotice("Platform pricing & projection assumptions saved.");
      await loadSnapshot();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCost.description.trim() || savingCost) return;
    setSavingCost(true);
    setError("");
    setNotice("");
    try {
      await addPlatformOperatingCost(newCost);
      setNewCost({
        category: COST_CATEGORIES[0],
        description: "",
        monthlyAmount: 0,
      });
      await loadSnapshot();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to add operating cost.",
      );
    } finally {
      setSavingCost(false);
    }
  };

  const handleAddCoOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingOwner) return;
    setSavingOwner(true);
    setError("");
    setNotice("");
    try {
      await addPlatformSuperAdmin(ownerForm);
      setOwnerForm({ fullName: "", email: "", password: "" });
      setNotice("System owner account created.");
      await loadSnapshot();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to add system owner.",
      );
    } finally {
      setSavingOwner(false);
    }
  };

  const handleExportActiveReportCsv = () => {
    if (!snapshot) return;
    if (selectedReport === "portfolio") {
      downloadCsv(
        `owner-company-portfolio-${today}.csv`,
        [
          "Code",
          "Company Name",
          "City",
          "Company Admins",
          "Active Employees",
          "License Status",
          "Annual Fee (TZS)",
          "Renewal Date",
        ],
        snapshot.companies.map((c) => {
          const sub = subscriptionByCompany.get(c.id);
          const counts = staffCountsByCompany.get(c.id);
          const admins = adminsByCompany.get(c.id)?.length ?? 0;
          return [
            c.code,
            c.name,
            c.city,
            admins,
            counts?.activeEmployees ?? 0,
            sub?.status ?? "Unassigned",
            sub?.annualFee ?? 0,
            sub?.endDate ?? "",
          ];
        }),
      );
    } else if (selectedReport === "renewals") {
      downloadCsv(
        `owner-yearly-subscriptions-${today}.csv`,
        [
          "Company",
          "License",
          "Annual Fee (TZS)",
          "Start Date",
          "End Date",
          "Days Remaining",
          "Status",
        ],
        snapshot.subscriptions.map((sub) => {
          const comp = snapshot.companies.find((c) => c.id === sub.companyId);
          return [
            comp?.name ?? sub.companyId,
            sub.licenseType,
            sub.annualFee,
            sub.startDate,
            sub.endDate,
            daysUntilDate(sub.endDate),
            sub.status,
          ];
        }),
      );
    } else if (selectedReport === "payments") {
      downloadCsv(
        `owner-subscription-payments-${today}.csv`,
        [
          "Invoice #",
          "Company",
          "Payment Date",
          "Period Start",
          "Period End",
          "Amount (TZS)",
          "Method",
          "Reference",
          "Status",
        ],
        snapshot.payments.map((p) => {
          const comp = snapshot.companies.find((c) => c.id === p.companyId);
          return [
            p.invoiceNumber,
            comp?.name ?? p.companyId,
            p.paymentDate,
            p.periodStart,
            p.periodEnd,
            p.amount,
            p.paymentMethod,
            p.reference,
            p.status,
          ];
        }),
      );
    } else {
      downloadCsv(
        `owner-profit-projections-${today}.csv`,
        [
          "Month",
          "Scheduled Renewals",
          "Projected New Clients",
          "Projected Revenue (TZS)",
          "Operating Cost (TZS)",
          "Net Profit (TZS)",
          "Cumulative Profit (TZS)",
        ],
        monthlyProjections.map((m) => [
          m.label,
          m.renewalsCount,
          m.projectedNewClients,
          m.expectedRevenue,
          m.operatingCost,
          m.netProfit,
          m.cumulativeProfit,
        ]),
      );
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate("/owner/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--color-border-strong)] bg-[var(--color-surface)]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-brand)] text-[var(--color-bg)]">
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-[0.14em] uppercase text-[var(--color-text)]">
                  System Owner Console
                </h1>
                <span className="rounded-full bg-[var(--color-brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
                  Yearly Full Access Licensing
                </span>
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                ME-Computer Software Ltd · Signed in as{" "}
                {superAdmin?.fullName ?? "Owner"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => void loadSnapshot()}
              disabled={loading}
              className="gap-1.5"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              Refresh
            </Button>

            <Button
              type="button"
              onClick={() => setShowAddCompany(true)}
              className="gap-1.5"
            >
              <Plus size={15} />
              Add Company
            </Button>

            <button
              type="button"
              onClick={() => navigate(user && company ? "/dashboard" : "/company")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
            >
              {user && company ? `${company.code} Dashboard` : "Client Portal"}
              <ExternalLink size={12} />
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10"
            >
              <LogOut size={14} />
              Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-[1600px] gap-1 overflow-x-auto px-4 pb-2 sm:px-6 lg:px-8">
          {(
            [
              { id: "overview", label: "Overview", icon: TrendingUp },
              { id: "companies", label: "Companies & Admins", icon: Building2 },
              {
                id: "subscriptions",
                label: "Yearly Subscriptions",
                icon: CalendarClock,
              },
              {
                id: "projections",
                label: "Profit Projections",
                icon: TrendingUp,
              },
              { id: "reports", label: "Owner Reports", icon: FileBarChart2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                }`}
              >
                <Icon size={14} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/10 px-4 py-3 text-sm">
            <AlertTriangle
              size={18}
              className="mt-0.5 shrink-0 text-[var(--color-danger)]"
            />
            <span className="flex-1">{error}</span>
            <button type="button" onClick={() => setError("")}>
              <X size={16} />
            </button>
          </div>
        )}

        {notice && (
          <div className="flex items-start gap-3 rounded-xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 px-4 py-3 text-sm">
            <CheckCircle2
              size={18}
              className="mt-0.5 shrink-0 text-[var(--color-success)]"
            />
            <span className="flex-1">{notice}</span>
            <button type="button" onClick={() => setNotice("")}>
              <X size={16} />
            </button>
          </div>
        )}

        {loading && !snapshot ? (
          <div className="flex items-center justify-center gap-3 py-24 text-sm text-[var(--color-text-muted)]">
            <Spinner size={20} />
            Loading system owner metrics...
          </div>
        ) : !snapshot || !metrics ? null : (
          <>
            {/* ==================== OVERVIEW TAB ==================== */}
            {activeTab === "overview" && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Client Companies
                    </p>
                    <p className="mt-2 text-2xl font-semibold">
                      {metrics.totalCompanies}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                      {metrics.totalAdmins} company admins ·{" "}
                      {metrics.activeEmployeesTotal} active staff
                    </p>
                  </div>

                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Active Yearly Licenses
                    </p>
                    <p className="mt-2 text-2xl font-semibold text-[var(--color-success)]">
                      {metrics.activeSubscriptions}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                      {metrics.expiringSoonCount} expiring within 30 days ·{" "}
                      {metrics.expiredOrSuspendedCount} inactive
                    </p>
                  </div>

                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Active Annual Revenue (ARR)
                    </p>
                    <p className="mt-2 text-2xl font-semibold text-[var(--color-brand)]">
                      {formatMoneyTzs(metrics.activeArr)}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                      Collected YTD: {formatMoneyTzs(metrics.collectedThisYear)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Projected Annual Net Profit
                    </p>
                    <p
                      className={`mt-2 text-2xl font-semibold ${
                        metrics.projectedAnnualNetProfit >= 0
                          ? "text-[var(--color-success)]"
                          : "text-[var(--color-danger)]"
                      }`}
                    >
                      {formatMoneyTzs(metrics.projectedAnnualNetProfit)}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                      Margin: {metrics.projectedMarginPercent}% · Costs:{" "}
                      {formatMoneyTzs(metrics.annualOperatingCost)}/yr
                    </p>
                  </div>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Upcoming Renewals */}
                  <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                    <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
                      <div>
                        <h2 className="text-sm font-semibold">
                          Subscription Attention Queue
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("subscriptions")}
                        className="text-xs font-medium text-[var(--color-brand)] hover:underline"
                      >
                        View all
                      </button>
                    </div>
                    <div className="divide-y divide-[var(--color-border)]">
                      {snapshot.subscriptions.slice(0, 6).map((sub) => {
                        const comp = snapshot.companies.find(
                          (c) => c.id === sub.companyId,
                        );
                        if (!comp) return null;
                        const days = daysUntilDate(sub.endDate);
                        return (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between gap-3 px-5 py-3.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[var(--color-text)]">
                                {comp.name}{" "}
                                <span className="text-[var(--color-text-muted)]">
                                  ({comp.code})
                                </span>
                              </p>
                              <p className="text-[11px] text-[var(--color-text-muted)]">
                                Expires {sub.endDate} ({days}d) ·{" "}
                                {formatMoneyTzs(sub.annualFee)}/yr
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${subscriptionBadge(
                                  sub.status,
                                  sub.endDate,
                                )}`}
                              >
                                {subscriptionDisplayLabel(
                                  sub.status,
                                  sub.endDate,
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setRenewTarget({ company: comp, subscription: sub });
                                  setRenewForm({
                                    amount: sub.annualFee,
                                    paymentDate: today,
                                    paymentMethod: "Bank Transfer",
                                    reference: "",
                                  });
                                }}
                                className="rounded-md border border-[var(--color-border-strong)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--color-brand)] hover:text-[var(--color-brand)]"
                              >
                                Renew
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Recent Payments */}
                  <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                    <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
                      <div>
                        <h2 className="text-sm font-semibold">
                          Recent Subscription Payments
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("reports")}
                        className="text-xs font-medium text-[var(--color-brand)] hover:underline"
                      >
                        Export ledger
                      </button>
                    </div>
                    {snapshot.payments.length === 0 ? (
                      <div className="px-5 py-12 text-center text-xs text-[var(--color-text-muted)]">
                        No license payments recorded yet. Renew or add a company
                        license to record payments.
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--color-border)]">
                        {snapshot.payments.slice(0, 6).map((pay) => {
                          const comp = snapshot.companies.find(
                            (c) => c.id === pay.companyId,
                          );
                          return (
                            <div
                              key={pay.id}
                              className="flex items-center justify-between gap-3 px-5 py-3.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-[var(--color-text)]">
                                  {comp?.name ?? "Company"} · {pay.invoiceNumber}
                                </p>
                                <p className="text-[11px] text-[var(--color-text-muted)]">
                                  {pay.paymentDate} · {pay.paymentMethod}
                                  {pay.reference ? ` (${pay.reference})` : ""}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="font-semibold text-[var(--color-brand)]">
                                  {formatMoneyTzs(pay.amount)}
                                </p>
                                <p className="text-[10px] text-[var(--color-text-muted)]">
                                  {pay.periodStart} → {pay.periodEnd}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            )}

            {/* ==================== COMPANIES & ADMINS TAB ==================== */}
            {activeTab === "companies" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative w-full max-w-sm">
                    <Search
                      size={15}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter companies by name, code, city..."
                      className="pl-9"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={() => setShowAddCompany(true)}
                    className="gap-1.5"
                  >
                    <Plus size={15} />
                    Onboard Company &amp; Admin
                  </Button>
                </div>

                <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] text-left text-xs">
                      <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]">
                        <tr>
                          <th className="px-4 py-3 font-medium">Organization</th>
                          <th className="px-4 py-3 font-medium">Contact / Tax ID</th>
                          <th className="px-4 py-3 font-medium">Admins</th>
                          <th className="px-4 py-3 font-medium">Staff</th>
                          <th className="px-4 py-3 font-medium">Yearly License</th>
                          <th className="px-4 py-3 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {filteredCompanies.map((comp) => {
                          const sub = subscriptionByCompany.get(comp.id);
                          const admins = adminsByCompany.get(comp.id) ?? [];
                          const activeAdmins = admins.filter(
                            (a) => a.status === "Active",
                          );
                          const counts = staffCountsByCompany.get(comp.id);
                          return (
                            <tr
                              key={comp.id}
                              className="hover:bg-[var(--color-surface-hover)]/40"
                            >
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-2.5">
                                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand-soft)] text-xs font-bold text-[var(--color-brand)]">
                                    {comp.code.slice(0, 3)}
                                  </div>
                                  <div>
                                    <p className="font-semibold text-[var(--color-text)]">
                                      {comp.name}
                                    </p>
                                    <p className="text-[11px] text-[var(--color-text-muted)]">
                                      Code: {comp.code}
                                      {comp.city ? ` · ${comp.city}` : ""}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 text-[11px] text-[var(--color-text-secondary)]">
                                <div>{comp.email || "—"}</div>
                                <div className="text-[var(--color-text-muted)]">
                                  {comp.tinNumber ? `TIN: ${comp.tinNumber}` : comp.phone || ""}
                                </div>
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="font-semibold text-[var(--color-text)]">
                                  {activeAdmins.length} active
                                </div>
                                <div className="text-[11px] text-[var(--color-text-muted)]">
                                  {activeAdmins[0]?.email ?? "No admin assigned"}
                                </div>
                              </td>
                              <td className="px-4 py-3.5">
                                <div>{counts?.activeEmployees ?? 0} employees</div>
                                <div className="text-[11px] text-[var(--color-text-muted)]">
                                  {counts?.totalUsers ?? 0} system users
                                </div>
                              </td>
                              <td className="px-4 py-3.5">
                                {sub ? (
                                  <div className="space-y-1">
                                    <span
                                      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${subscriptionBadge(
                                        sub.status,
                                        sub.endDate,
                                      )}`}
                                    >
                                      {subscriptionDisplayLabel(
                                        sub.status,
                                        sub.endDate,
                                      )}
                                    </span>
                                    <div className="text-[11px] text-[var(--color-text-muted)]">
                                      Until {sub.endDate}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-[var(--color-text-muted)]">
                                    None
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => setSelectedCompanyForAdmins(comp)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-brand)] hover:text-[var(--color-brand)]"
                                >
                                  <Users size={13} />
                                  Manage Admins ({admins.length})
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== YEARLY SUBSCRIPTIONS TAB ==================== */}
            {activeTab === "subscriptions" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative w-full max-w-sm">
                    <Search
                      size={15}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                    />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search company subscriptions..."
                      className="pl-9"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: "ALL", label: "All" },
                        { id: "Active", label: "Active" },
                        { id: "EXPIRING", label: "Expiring" },
                        { id: "Grace Period", label: "Grace Period" },
                        { id: "Expired", label: "Expired" },
                        { id: "Suspended", label: "Suspended" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSubFilter(f.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          subFilter === f.id
                            ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                            : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] text-left text-xs">
                      <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]">
                        <tr>
                          <th className="px-4 py-3 font-medium">Company</th>
                          <th className="px-4 py-3 font-medium">License Model</th>
                          <th className="px-4 py-3 text-right font-medium">
                            Annual Fee
                          </th>
                          <th className="px-4 py-3 font-medium">Term</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 text-right font-medium">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {filteredSubscriptions.map((sub) => {
                          const comp = snapshot.companies.find(
                            (c) => c.id === sub.companyId,
                          );
                          if (!comp) return null;
                          const days = daysUntilDate(sub.endDate);
                          return (
                            <tr
                              key={sub.id}
                              className="hover:bg-[var(--color-surface-hover)]/40"
                            >
                              <td className="px-4 py-3.5">
                                <p className="font-semibold">{comp.name}</p>
                                <p className="text-[11px] text-[var(--color-text-muted)]">
                                  {comp.code}
                                </p>
                              </td>
                              <td className="px-4 py-3.5">
                                <p className="font-medium">{sub.licenseType}</p>
                                <p className="text-[11px] text-[var(--color-text-muted)]">
                                  Single full-system yearly license
                                </p>
                              </td>
                              <td className="px-4 py-3.5 text-right font-semibold">
                                {formatMoneyTzs(sub.annualFee, sub.currency)}
                              </td>
                              <td className="px-4 py-3.5">
                                <p>
                                  {sub.startDate} → {sub.endDate}
                                </p>
                                <p className="text-[11px] text-[var(--color-text-muted)]">
                                  {days >= 0
                                    ? `${days} day(s) remaining`
                                    : `${Math.abs(days)} day(s) overdue`}
                                </p>
                              </td>
                              <td className="px-4 py-3.5">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${subscriptionBadge(
                                    sub.status,
                                    sub.endDate,
                                  )}`}
                                >
                                  {subscriptionDisplayLabel(
                                    sub.status,
                                    sub.endDate,
                                  )}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="flex items-center justify-end gap-2">
                                  <Button
                                    type="button"
                                    onClick={() => {
                                      setRenewTarget({
                                        company: comp,
                                        subscription: sub,
                                      });
                                      setRenewForm({
                                        amount: sub.annualFee,
                                        paymentDate: today,
                                        paymentMethod: "Bank Transfer",
                                        reference: "",
                                      });
                                    }}
                                    className="h-8 px-3 text-xs"
                                  >
                                    Renew (+1 Yr)
                                  </Button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleToggleSubscriptionSuspension(
                                        sub,
                                        comp.name,
                                      )
                                    }
                                    className={`h-8 rounded-lg border px-2.5 text-xs font-medium ${
                                      sub.status === "Suspended"
                                        ? "border-[var(--color-success)]/40 text-[var(--color-success)] hover:bg-[var(--color-success)]/10"
                                        : "border-[var(--color-danger)]/40 text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10"
                                    }`}
                                  >
                                    {sub.status === "Suspended"
                                      ? "Reactivate"
                                      : "Suspend"}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== PROFIT PROJECTIONS TAB ==================== */}
            {activeTab === "projections" && (
              <div className="space-y-6">
                <div className="grid gap-6 xl:grid-cols-[420px_1fr]">
                  {/* Left: Projection Model & Operating Costs */}
                  <div className="space-y-6">
                    <form
                      onSubmit={handleSaveSettings}
                      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4"
                    >
                      <div>
                        <h2 className="text-sm font-semibold">
                          Projection Model Parameters
                        </h2>
                        <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                          Single full-access yearly license pricing and growth assumptions
                        </p>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                          Default Yearly License Fee (TZS)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          value={settingsDraft.defaultAnnualFee}
                          onChange={(e) =>
                            setSettingsDraft((s) => ({
                              ...s,
                              defaultAnnualFee: Number(e.target.value) || 0,
                            }))
                          }
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                            New Companies / Year
                          </label>
                          <Input
                            type="number"
                            min={0}
                            value={settingsDraft.expectedNewCompaniesYearly}
                            onChange={(e) =>
                              setSettingsDraft((s) => ({
                                ...s,
                                expectedNewCompaniesYearly:
                                  Number(e.target.value) || 0,
                              }))
                            }
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                            Renewal Retention (%)
                          </label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={settingsDraft.expectedRenewalRatePercent}
                            onChange={(e) =>
                              setSettingsDraft((s) => ({
                                ...s,
                                expectedRenewalRatePercent:
                                  Number(e.target.value) || 0,
                              }))
                            }
                          />
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                          Grace Period After Expiry (Days)
                        </label>
                        <Input
                          type="number"
                          min={0}
                          value={settingsDraft.gracePeriodDays}
                          onChange={(e) =>
                            setSettingsDraft((s) => ({
                              ...s,
                              gracePeriodDays: Number(e.target.value) || 0,
                            }))
                          }
                        />
                      </div>

                      <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[var(--color-text-muted)]">
                            Break-even Client Count
                          </span>
                          <span className="font-semibold text-[var(--color-brand)]">
                            {metrics.breakEvenCompanies} companies / yr
                          </span>
                        </div>
                      </div>

                      <Button
                        type="submit"
                        loading={savingSettings}
                        className="w-full"
                      >
                        Save Projection Settings
                      </Button>
                    </form>

                    {/* Operating Costs */}
                    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
                      <div>
                        <h2 className="text-sm font-semibold">
                          Platform Operating Costs (Monthly)
                        </h2>
                        <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                          Deducted from subscription revenue to compute net profit
                        </p>
                      </div>

                      <form onSubmit={handleAddCost} className="space-y-2.5">
                        <select
                          value={newCost.category}
                          onChange={(e) =>
                            setNewCost((c) => ({ ...c, category: e.target.value }))
                          }
                          className="h-9 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 text-xs text-[var(--color-text)]"
                        >
                          {COST_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        <div className="flex gap-2">
                          <Input
                            placeholder="e.g. Supabase / Cloud Hosting"
                            value={newCost.description}
                            onChange={(e) =>
                              setNewCost((c) => ({
                                ...c,
                                description: e.target.value,
                              }))
                            }
                          />
                          <Input
                            type="number"
                            min={0}
                            placeholder="TZS"
                            className="w-32"
                            value={newCost.monthlyAmount || ""}
                            onChange={(e) =>
                              setNewCost((c) => ({
                                ...c,
                                monthlyAmount: Number(e.target.value) || 0,
                              }))
                            }
                          />
                        </div>
                        <Button
                          type="submit"
                          variant="secondary"
                          loading={savingCost}
                          className="w-full"
                        >
                          <Plus size={14} />
                          Add Monthly Cost
                        </Button>
                      </form>

                      <div className="divide-y divide-[var(--color-border)]">
                        {snapshot.operatingCosts.length === 0 ? (
                          <p className="py-4 text-center text-xs text-[var(--color-text-muted)]">
                            No operating costs added yet.
                          </p>
                        ) : (
                          snapshot.operatingCosts.map((cost) => (
                            <div
                              key={cost.id}
                              className="flex items-center justify-between gap-2 py-2.5 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-medium">
                                  {cost.description}
                                </p>
                                <p className="text-[10px] text-[var(--color-text-muted)]">
                                  {cost.category}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold">
                                  {formatMoneyTzs(cost.monthlyAmount)}/mo
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void deletePlatformOperatingCost(cost.id).then(
                                      loadSnapshot,
                                    )
                                  }
                                  className="text-[var(--color-text-muted)] hover:text-[var(--color-danger)]"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: 3-Year & 12-Month Projections */}
                  <div className="space-y-6">
                    {/* 3-Year Trajectory */}
                    <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                      <div className="border-b border-[var(--color-border)] px-5 py-4">
                        <h2 className="text-sm font-semibold">
                          3-Year Annual Revenue &amp; Profit Outlook
                        </h2>
                      </div>
                      <div className="grid gap-4 p-5 md:grid-cols-3">
                        {multiYearProjections.map((yr) => (
                          <div
                            key={yr.yearLabel}
                            className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4"
                          >
                            <p className="text-xs font-semibold text-[var(--color-brand)]">
                              {yr.yearLabel}
                            </p>
                            <p className="mt-2 text-lg font-bold">
                              {formatMoneyTzs(yr.projectedNetProfit)}
                            </p>
                            <p className="text-[11px] text-[var(--color-text-muted)]">
                              Net Profit ({yr.marginPercent}% margin)
                            </p>
                            <div className="mt-3 space-y-1 border-t border-[var(--color-border)] pt-2.5 text-[11px]">
                              <div className="flex justify-between">
                                <span className="text-[var(--color-text-muted)]">
                                  Projected Companies
                                </span>
                                <span className="font-medium">
                                  {yr.projectedCompanies}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[var(--color-text-muted)]">
                                  Gross Revenue
                                </span>
                                <span className="font-medium">
                                  {formatMoneyTzs(yr.projectedArr)}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[var(--color-text-muted)]">
                                  Operating Cost
                                </span>
                                <span>{formatMoneyTzs(yr.operatingCostsAnnual)}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* 12-Month Breakdown Table */}
                    <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                      <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
                        <div>
                          <h2 className="text-sm font-semibold">
                            12-Month Cashflow &amp; Net Profit Forecast
                          </h2>
                          <p className="text-xs text-[var(--color-text-muted)]">
                            Combines scheduled client annual renewals, projected
                            new onboarding, and operating burn
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedReport("projections");
                            handleExportActiveReportCsv();
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium hover:border-[var(--color-brand)] hover:text-[var(--color-brand)]"
                        >
                          <Download size={13} />
                          Export Forecast
                        </button>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]">
                            <tr>
                              <th className="px-4 py-2.5 font-medium">Month</th>
                              <th className="px-4 py-2.5 text-right font-medium">
                                Renewals
                              </th>
                              <th className="px-4 py-2.5 text-right font-medium">
                                Expected Revenue
                              </th>
                              <th className="px-4 py-2.5 text-right font-medium">
                                Operating Cost
                              </th>
                              <th className="px-4 py-2.5 text-right font-medium">
                                Monthly Net
                              </th>
                              <th className="px-4 py-2.5 text-right font-medium">
                                Cumulative Net
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-border)]">
                            {monthlyProjections.map((m) => (
                              <tr key={m.monthKey}>
                                <td className="px-4 py-2.5 font-medium">
                                  {m.label}
                                </td>
                                <td className="px-4 py-2.5 text-right text-[var(--color-text-secondary)]">
                                  {m.renewalsCount}
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  {formatMoneyTzs(m.expectedRevenue)}
                                </td>
                                <td className="px-4 py-2.5 text-right text-[var(--color-text-muted)]">
                                  {formatMoneyTzs(m.operatingCost)}
                                </td>
                                <td
                                  className={`px-4 py-2.5 text-right font-semibold ${
                                    m.netProfit >= 0
                                      ? "text-[var(--color-success)]"
                                      : "text-[var(--color-danger)]"
                                  }`}
                                >
                                  {formatMoneyTzs(m.netProfit)}
                                </td>
                                <td className="px-4 py-2.5 text-right font-semibold text-[var(--color-brand)]">
                                  {formatMoneyTzs(m.cumulativeProfit)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== REPORTS & OWNERS TAB ==================== */}
            {activeTab === "reports" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: "portfolio", label: "Company & Admin Portfolio" },
                        { id: "renewals", label: "Yearly Licenses & Renewals" },
                        { id: "payments", label: "Revenue & Payment Ledger" },
                        { id: "projections", label: "Profit Projection Report" },
                      ] as const
                    ).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedReport(r.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          selectedReport === r.id
                            ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                            : "border-[var(--color-border)] text-[var(--color-text-secondary)]"
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleExportActiveReportCsv}
                      className="gap-1.5"
                    >
                      <Download size={14} />
                      Export CSV
                    </Button>
                    <Button
                      type="button"
                      onClick={() => window.print()}
                      className="gap-1.5"
                    >
                      <Printer size={14} />
                      Print Report
                    </Button>
                  </div>
                </div>

                {/* Live Report Preview Table */}
                <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <div className="border-b border-[var(--color-border)] px-5 py-4">
                    <h2 className="text-sm font-semibold">
                      {selectedReport === "portfolio"
                        ? "Company & Administrator Portfolio Report"
                        : selectedReport === "renewals"
                          ? "Yearly Subscriptions & Renewal Schedule Report"
                          : selectedReport === "payments"
                            ? "Subscription Revenue & Payment Ledger"
                            : "12-Month Net Profit & Cost Projection Statement"}
                    </h2>
                    <p className="text-xs text-[var(--color-text-muted)]">
                      Generated {today} · ME-Computer Software Ltd
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    {selectedReport === "portfolio" && (
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]">
                          <tr>
                            <th className="px-4 py-2.5">Code</th>
                            <th className="px-4 py-2.5">Company Name</th>
                            <th className="px-4 py-2.5">City</th>
                            <th className="px-4 py-2.5 text-right">Admins</th>
                            <th className="px-4 py-2.5 text-right">Staff</th>
                            <th className="px-4 py-2.5">Status</th>
                            <th className="px-4 py-2.5 text-right">Annual Fee</th>
                            <th className="px-4 py-2.5">Renewal Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)]">
                          {snapshot.companies.map((c) => {
                            const sub = subscriptionByCompany.get(c.id);
                            const counts = staffCountsByCompany.get(c.id);
                            const admins = adminsByCompany.get(c.id)?.length ?? 0;
                            return (
                              <tr key={c.id}>
                                <td className="px-4 py-2.5 font-mono">{c.code}</td>
                                <td className="px-4 py-2.5 font-semibold">{c.name}</td>
                                <td className="px-4 py-2.5 text-[var(--color-text-muted)]">{c.city || "—"}</td>
                                <td className="px-4 py-2.5 text-right">{admins}</td>
                                <td className="px-4 py-2.5 text-right">{counts?.activeEmployees ?? 0}</td>
                                <td className="px-4 py-2.5">{sub?.status ?? "Unassigned"}</td>
                                <td className="px-4 py-2.5 text-right">{formatMoneyTzs(sub?.annualFee ?? 0)}</td>
                                <td className="px-4 py-2.5">{sub?.endDate || "—"}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}

                    {selectedReport === "renewals" && (
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]">
                          <tr>
                            <th className="px-4 py-2.5">Company</th>
                            <th className="px-4 py-2.5">License</th>
                            <th className="px-4 py-2.5">Start Date</th>
                            <th className="px-4 py-2.5">End Date</th>
                            <th className="px-4 py-2.5 text-right">Days Left</th>
                            <th className="px-4 py-2.5 text-right">Annual Fee</th>
                            <th className="px-4 py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)]">
                          {snapshot.subscriptions.map((sub) => {
                            const comp = snapshot.companies.find((c) => c.id === sub.companyId);
                            return (
                              <tr key={sub.id}>
                                <td className="px-4 py-2.5 font-semibold">{comp?.name ?? sub.companyId}</td>
                                <td className="px-4 py-2.5">{sub.licenseType}</td>
                                <td className="px-4 py-2.5">{sub.startDate}</td>
                                <td className="px-4 py-2.5">{sub.endDate}</td>
                                <td className="px-4 py-2.5 text-right">{daysUntilDate(sub.endDate)}</td>
                                <td className="px-4 py-2.5 text-right font-semibold">{formatMoneyTzs(sub.annualFee)}</td>
                                <td className="px-4 py-2.5">{sub.status}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}

                    {selectedReport === "payments" && (
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]">
                          <tr>
                            <th className="px-4 py-2.5">Invoice #</th>
                            <th className="px-4 py-2.5">Company</th>
                            <th className="px-4 py-2.5">Date</th>
                            <th className="px-4 py-2.5">Period Covered</th>
                            <th className="px-4 py-2.5">Method &amp; Ref</th>
                            <th className="px-4 py-2.5 text-right">Amount</th>
                            <th className="px-4 py-2.5">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)]">
                          {snapshot.payments.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="px-4 py-8 text-center text-[var(--color-text-muted)]">
                                No recorded subscription payments yet.
                              </td>
                            </tr>
                          ) : (
                            snapshot.payments.map((p) => {
                              const comp = snapshot.companies.find((c) => c.id === p.companyId);
                              return (
                                <tr key={p.id}>
                                  <td className="px-4 py-2.5 font-mono">{p.invoiceNumber}</td>
                                  <td className="px-4 py-2.5 font-semibold">{comp?.name ?? p.companyId}</td>
                                  <td className="px-4 py-2.5">{p.paymentDate}</td>
                                  <td className="px-4 py-2.5">{p.periodStart} → {p.periodEnd}</td>
                                  <td className="px-4 py-2.5">{p.paymentMethod}{p.reference ? ` (${p.reference})` : ""}</td>
                                  <td className="px-4 py-2.5 text-right font-semibold">{formatMoneyTzs(p.amount)}</td>
                                  <td className="px-4 py-2.5">{p.status}</td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    )}

                    {selectedReport === "projections" && (
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]">
                          <tr>
                            <th className="px-4 py-2.5">Month</th>
                            <th className="px-4 py-2.5 text-right">Renewals</th>
                            <th className="px-4 py-2.5 text-right">Projected Revenue</th>
                            <th className="px-4 py-2.5 text-right">Operating Cost</th>
                            <th className="px-4 py-2.5 text-right">Net Profit</th>
                            <th className="px-4 py-2.5 text-right">Cumulative Net</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)]">
                          {monthlyProjections.map((m) => (
                            <tr key={m.monthKey}>
                              <td className="px-4 py-2.5 font-semibold">{m.label}</td>
                              <td className="px-4 py-2.5 text-right">{m.renewalsCount}</td>
                              <td className="px-4 py-2.5 text-right">{formatMoneyTzs(m.expectedRevenue)}</td>
                              <td className="px-4 py-2.5 text-right">{formatMoneyTzs(m.operatingCost)}</td>
                              <td className="px-4 py-2.5 text-right font-semibold">{formatMoneyTzs(m.netProfit)}</td>
                              <td className="px-4 py-2.5 text-right font-semibold text-[var(--color-brand)]">{formatMoneyTzs(m.cumulativeProfit)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </section>

                {/* Co-Owners Management */}
                <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
                  <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                    <div className="border-b border-[var(--color-border)] px-5 py-4">
                      <h2 className="text-sm font-semibold">
                        System Owners Directory
                      </h2>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Super administrators authorized to manage client companies,
                        licenses, and platform financials
                      </p>
                    </div>
                    <div className="divide-y divide-[var(--color-border)]">
                      {snapshot.superAdmins.map((owner) => (
                        <div
                          key={owner.id}
                          className="flex items-center justify-between px-5 py-3 text-xs"
                        >
                          <div>
                            <p className="font-semibold">{owner.fullName}</p>
                            <p className="text-[var(--color-text-muted)]">
                              {owner.email}
                            </p>
                          </div>
                          <span className="rounded-full bg-[var(--color-success-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-success)]">
                            {owner.active ? "Active Owner" : "Inactive"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <form
                    onSubmit={handleAddCoOwner}
                    className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
                  >
                    <h3 className="text-sm font-semibold">Add System Owner</h3>
                    <Input
                      required
                      placeholder="Full Name"
                      value={ownerForm.fullName}
                      onChange={(e) =>
                        setOwnerForm((f) => ({ ...f, fullName: e.target.value }))
                      }
                    />
                    <Input
                      required
                      type="email"
                      placeholder="Owner Email"
                      value={ownerForm.email}
                      onChange={(e) =>
                        setOwnerForm((f) => ({ ...f, email: e.target.value }))
                      }
                    />
                    <Input
                      type="password"
                      placeholder="Initial Password (optional, >= 8 chars)"
                      value={ownerForm.password}
                      onChange={(e) =>
                        setOwnerForm((f) => ({ ...f, password: e.target.value }))
                      }
                    />
                    <Button
                      type="submit"
                      loading={savingOwner}
                      className="w-full"
                    >
                      <UserPlus size={14} />
                      Add System Owner
                    </Button>
                  </form>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* ==================== MODAL: ADD COMPANY & ADMIN ==================== */}
      {showAddCompany && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowAddCompany(false);
          }}
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] px-6 py-4">
              <div>
                <h2 className="text-base font-semibold">
                  Onboard Client Company &amp; Admin
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddCompany(false)}
                className="text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateCompany} className="space-y-5 p-6">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                    Company Code *
                  </label>
                  <Input
                    required
                    placeholder="e.g. KLM"
                    value={companyForm.code}
                    onChange={(e) =>
                      setCompanyForm((f) => ({
                        ...f,
                        code: e.target.value.toUpperCase(),
                      }))
                    }
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                    Company Name *
                  </label>
                  <Input
                    required
                    placeholder="Company Legal Name"
                    value={companyForm.name}
                    onChange={(e) =>
                      setCompanyForm((f) => ({ ...f, name: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Input
                  placeholder="City"
                  value={companyForm.city}
                  onChange={(e) =>
                    setCompanyForm((f) => ({ ...f, city: e.target.value }))
                  }
                />
                <Input
                  placeholder="Phone"
                  value={companyForm.phone}
                  onChange={(e) =>
                    setCompanyForm((f) => ({ ...f, phone: e.target.value }))
                  }
                />
                <Input
                  placeholder="Company Email"
                  type="email"
                  value={companyForm.email}
                  onChange={(e) =>
                    setCompanyForm((f) => ({ ...f, email: e.target.value }))
                  }
                />
              </div>

              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brand)]">
                  Yearly Subscription (Full System Access)
                </h3>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                      Annual Fee (TZS)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={companyForm.annualFee}
                      onChange={(e) =>
                        setCompanyForm((f) => ({
                          ...f,
                          annualFee: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                      Start Date
                    </label>
                    <Input
                      type="date"
                      value={companyForm.startDate}
                      onChange={(e) =>
                        setCompanyForm((f) => ({
                          ...f,
                          startDate: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--color-text-muted)]">
                      Renewal Date
                    </label>
                    <Input
                      type="date"
                      value={companyForm.endDate}
                      onChange={(e) =>
                        setCompanyForm((f) => ({
                          ...f,
                          endDate: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={companyForm.markPaid}
                    onChange={(e) =>
                      setCompanyForm((f) => ({
                        ...f,
                        markPaid: e.target.checked,
                      }))
                    }
                    className="accent-[var(--color-brand)]"
                  />
                  Record initial annual payment as Paid
                </label>
              </div>

              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 space-y-3">
                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text)]">
                  <input
                    type="checkbox"
                    checked={companyForm.createAdmin}
                    onChange={(e) =>
                      setCompanyForm((f) => ({
                        ...f,
                        createAdmin: e.target.checked,
                      }))
                    }
                    className="accent-[var(--color-brand)]"
                  />
                  Create Initial Company Administrator
                </label>

                {companyForm.createAdmin && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Input
                      required
                      placeholder="Admin Full Name"
                      value={companyForm.adminFullName}
                      onChange={(e) =>
                        setCompanyForm((f) => ({
                          ...f,
                          adminFullName: e.target.value,
                        }))
                      }
                    />
                    <Input
                      required
                      type="email"
                      placeholder="Admin Email"
                      value={companyForm.adminEmail}
                      onChange={(e) =>
                        setCompanyForm((f) => ({
                          ...f,
                          adminEmail: e.target.value,
                        }))
                      }
                    />
                    <Input
                      type="password"
                      placeholder="Password (>=8 chars, or invite)"
                      value={companyForm.adminPassword}
                      onChange={(e) =>
                        setCompanyForm((f) => ({
                          ...f,
                          adminPassword: e.target.value,
                        }))
                      }
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowAddCompany(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={savingCompany}>
                  Create Company
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: MANAGE COMPANY ADMINS ==================== */}
      {selectedCompanyForAdmins && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedCompanyForAdmins(null);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] px-6 py-4">
              <div>
                <h2 className="text-base font-semibold">
                  {selectedCompanyForAdmins.name} — Administrators
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Add or manage Company Administrators for {selectedCompanyForAdmins.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCompanyForAdmins(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-5 p-6">
              <form
                onSubmit={handleAddCompanyAdmin}
                className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4"
              >
                <p className="text-xs font-semibold">Add New Company Admin</p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Input
                    required
                    placeholder="Full Name"
                    value={adminForm.fullName}
                    onChange={(e) =>
                      setAdminForm((f) => ({ ...f, fullName: e.target.value }))
                    }
                  />
                  <Input
                    required
                    type="email"
                    placeholder="Email Address"
                    value={adminForm.email}
                    onChange={(e) =>
                      setAdminForm((f) => ({ ...f, email: e.target.value }))
                    }
                  />
                </div>
                <div className="flex gap-2">
                  <Input
                    type="password"
                    placeholder="Initial Password (min 8 chars; blank = email invite)"
                    value={adminForm.password}
                    onChange={(e) =>
                      setAdminForm((f) => ({ ...f, password: e.target.value }))
                    }
                  />
                  <Button type="submit" loading={savingAdmin} className="shrink-0">
                    <UserPlus size={14} />
                    Add Admin
                  </Button>
                </div>
              </form>

              <div className="divide-y divide-[var(--color-border)]">
                {(adminsByCompany.get(selectedCompanyForAdmins.id) ?? []).length ===
                0 ? (
                  <p className="py-6 text-center text-xs text-[var(--color-text-muted)]">
                    No administrators configured for this organization yet.
                  </p>
                ) : (
                  (adminsByCompany.get(selectedCompanyForAdmins.id) ?? []).map(
                    (admin) => (
                      <div
                        key={admin.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold">{admin.fullName}</p>
                          <p className="text-[var(--color-text-muted)]">
                            {admin.email}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleResetAdminPassword(admin)}
                            className="inline-flex h-7 items-center gap-1 rounded border border-[var(--color-border-strong)] px-2 text-[11px] hover:border-[var(--color-brand)]"
                          >
                            <KeyRound size={11} />
                            Reset PW
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleAdmin(admin)}
                            className={`h-7 rounded px-2.5 text-[11px] font-semibold ${
                              admin.status === "Active"
                                ? "bg-[var(--color-success-soft)] text-[var(--color-success)]"
                                : "bg-[var(--color-danger)]/15 text-[var(--color-danger)]"
                            }`}
                          >
                            {admin.status}
                          </button>
                        </div>
                      </div>
                    ),
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: RENEW SUBSCRIPTION ==================== */}
      {renewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRenewTarget(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] px-6 py-4">
              <div>
                <h2 className="text-base font-semibold">
                  Renew Yearly License
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {renewTarget.company.name} ({renewTarget.company.code})
                </p>
              </div>
              <button type="button" onClick={() => setRenewTarget(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRenewSubscription} className="space-y-4 p-6">
              <div>
                <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                  Annual Fee Collected (TZS)
                </label>
                <Input
                  type="number"
                  min={0}
                  required
                  value={renewForm.amount}
                  onChange={(e) =>
                    setRenewForm((r) => ({
                      ...r,
                      amount: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                    Payment Date
                  </label>
                  <Input
                    type="date"
                    required
                    value={renewForm.paymentDate}
                    onChange={(e) =>
                      setRenewForm((r) => ({ ...r, paymentDate: e.target.value }))
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                    Method
                  </label>
                  <select
                    value={renewForm.paymentMethod}
                    onChange={(e) =>
                      setRenewForm((r) => ({
                        ...r,
                        paymentMethod: e.target.value,
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] px-3 text-xs"
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Mobile Money">Mobile Money</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                  Receipt / Reference
                </label>
                <Input
                  placeholder="Bank reference or receipt number"
                  value={renewForm.reference}
                  onChange={(e) =>
                    setRenewForm((r) => ({ ...r, reference: e.target.value }))
                  }
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setRenewTarget(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={savingRenew}>
                  Confirm +1 Year Renewal
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
