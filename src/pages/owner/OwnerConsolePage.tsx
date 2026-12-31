import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileBarChart2,
  KeyRound,
  LogOut,
  Menu,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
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
  formatDualCurrency,
  formatMoneyTzs,
  formatMoneyUsd,
  SYSTEM_CAPABILITY_VALUATION,
  TANZANIA_MARKET_BENCHMARKS,
  tzsToUsd,
  usdToTzs,
  type DisplayCurrency,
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

const FIXED_PRIMARY_ADMIN = {
  fullName: "Malcolm Musa Mwakitwange",
  email: "mac.mwaki@mecs.co.tz",
} as const;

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
  if (status === "Active" && days <= 30) return `Expiring (${days}d)`;
  return status;
}

function DualValue({
  amountTzs,
  fxRate,
  mode,
  valueClassName = "",
  subClassName = "text-[11px] text-[var(--color-text-muted)]",
}: {
  amountTzs: number;
  fxRate: number;
  mode: DisplayCurrency;
  valueClassName?: string;
  subClassName?: string;
}) {
  const { primary, secondary } = formatDualCurrency(amountTzs, fxRate, mode);
  return (
    <div>
      <span className={valueClassName}>{primary}</span>
      {mode === "BOTH" && <span className={`block ${subClassName}`}>{secondary}</span>}
    </div>
  );
}

export function OwnerConsolePage() {
  const navigate = useNavigate();
  const { superAdmin, user, company, switchCompanyWorkspace, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<OwnerTab>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [currencyMode, setCurrencyMode] = useState<DisplayCurrency>("BOTH");
  const [snapshot, setSnapshot] = useState<OwnerOverviewSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [subFilter, setSubFilter] = useState<"ALL" | SubscriptionStatus | "EXPIRING">("ALL");
  const [selectedMonthIndex, setSelectedMonthIndex] = useState(0);
  const [inspectedCompanyId, setInspectedCompanyId] = useState<string | null>(null);
  const [switchingCompanyId, setSwitchingCompanyId] = useState<string | null>(null);

  // Modals
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [showCompanyPassword, setShowCompanyPassword] = useState(false);
  const [selectedCompanyForAdmins, setSelectedCompanyForAdmins] =
    useState<OwnerCompanyRecord | null>(null);
  const [renewTarget, setRenewTarget] = useState<{
    company: OwnerCompanyRecord;
    subscription: CompanySubscriptionRecord;
  } | null>(null);
  const [selectedReport, setSelectedReport] = useState<OwnerReportKind>("portfolio");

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
    annualFee: 1_800_000,
    startDate: today,
    endDate: nextYearDate,
    markPaid: true,
    paymentMethod: "Bank Transfer",
    paymentReference: "",
    adminPassword: "",
  });
  const [savingCompany, setSavingCompany] = useState(false);

  const [adminForm, setAdminForm] = useState({
    fullName: "",
    email: "",
    password: "",
  });
  const [savingAdmin, setSavingAdmin] = useState(false);

  const [renewForm, setRenewForm] = useState({
    amount: 1_800_000,
    paymentDate: today,
    paymentMethod: "Bank Transfer",
    reference: "",
  });
  const [savingRenew, setSavingRenew] = useState(false);

  const [settingsDraft, setSettingsDraft] = useState({
    defaultAnnualFee: 1_800_000,
    usdExchangeRate: 2_700,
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
      usdExchangeRate: data.projectionSettings.usdExchangeRate || 2_700,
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
          : "Failed to load Control Console data. Ensure migrations 028 and 029 are applied.",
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
            usdExchangeRate: data.projectionSettings.usdExchangeRate || 2_700,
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
              : "Failed to load Control Console data. Ensure migrations 028 and 029 are applied.",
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

  const fxRate = Math.max(100, Number(settingsDraft.usdExchangeRate || 2_700));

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
      const comp = snapshot?.companies.find((c) => c.id === sub.companyId);
      const matchesSearch =
        !q ||
        (comp?.name ?? "").toLowerCase().includes(q) ||
        (comp?.code ?? "").toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (subFilter === "ALL") return true;
      if (subFilter === "EXPIRING") {
        const d = daysUntilDate(sub.endDate);
        return d <= 30 && sub.status !== "Suspended";
      }
      return sub.status === subFilter;
    });
  }, [snapshot, search, subFilter]);

  const inspectedCompany = useMemo(() => {
    if (!snapshot || snapshot.companies.length === 0) return null;
    if (inspectedCompanyId) {
      const found = snapshot.companies.find((c) => c.id === inspectedCompanyId);
      if (found) return found;
    }
    return snapshot.companies[0];
  }, [snapshot, inspectedCompanyId]);

  const maxForecastRevenue = useMemo(() => {
    const maxVal = monthlyProjections.reduce(
      (max, m) => Math.max(max, m.expectedRevenue, m.operatingCost),
      1,
    );
    return Math.max(1, maxVal);
  }, [monthlyProjections]);

  const activeForecastMonth =
    monthlyProjections[selectedMonthIndex] ?? monthlyProjections[0] ?? null;

  const handleOpenCompanyWorkspace = async (companyId: string) => {
    setSwitchingCompanyId(companyId);
    setError("");
    try {
      const ok = await switchCompanyWorkspace(companyId);
      if (!ok) {
        setError("Unable to switch to this company workspace. Ensure migration 029 is applied.");
        return;
      }
      navigate("/dashboard");
    } finally {
      setSwitchingCompanyId(null);
    }
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCompany) return;
    setError("");
    setNotice("");

    if (!companyForm.code.trim() || !companyForm.name.trim()) {
      setError("Company code and name are required.");
      return;
    }

    if (!companyForm.adminPassword) {
      setError(
        "Enter your administrator password to authorize linking Malcolm Musa Mwakitwange to this company.",
      );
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
        adminFullName: FIXED_PRIMARY_ADMIN.fullName,
        adminEmail: FIXED_PRIMARY_ADMIN.email,
        adminPassword: companyForm.adminPassword,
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
        adminPassword: "",
      }));
      setNotice(
        res.warning ||
          `Company "${companyForm.name.trim()}" created with Yearly Full Access license and linked to ${FIXED_PRIMARY_ADMIN.fullName}.`,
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
      setNotice(`Administrator added for ${selectedCompanyForAdmins.name}.`);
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

  const handleToggleAdmin = async (
    admin: OwnerCompanyAdminRecord,
    companyIdForAdmin: string,
  ) => {
    setError("");
    setNotice("");
    const nextStatus = admin.status === "Active" ? "Inactive" : "Active";
    try {
      await toggleCompanyAdminStatus({
        userId: admin.id,
        companyId: companyIdForAdmin,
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
        recordedBy: superAdmin?.fullName || FIXED_PRIMARY_ADMIN.fullName,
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
      setNotice("Pricing (TZS / USD) & projection parameters saved.");
      await loadSnapshot();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleApplyBenchmarkFee = async (annualTzs: number, tierName: string) => {
    setSettingsDraft((s) => ({ ...s, defaultAnnualFee: annualTzs }));
    setNotice(
      `Applied "${tierName}" (${formatMoneyTzs(annualTzs)} / ${formatMoneyUsd(tzsToUsd(annualTzs, fxRate))}) to model preview. Click Save Parameters to persist.`,
    );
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
      setNotice("Control Console owner added.");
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
        `control-console-portfolio-${today}.csv`,
        [
          "Code",
          "Company Name",
          "City",
          "Company Admins",
          "Active Employees",
          "License Status",
          "Annual Fee (TZS)",
          "Annual Fee (USD)",
          "Renewal Date",
        ],
        snapshot.companies.map((c) => {
          const sub = subscriptionByCompany.get(c.id);
          const counts = staffCountsByCompany.get(c.id);
          const admins = adminsByCompany.get(c.id)?.length ?? 0;
          const fee = sub?.annualFee ?? 0;
          return [
            c.code,
            c.name,
            c.city,
            admins,
            counts?.activeEmployees ?? 0,
            sub?.status ?? "Unassigned",
            fee,
            tzsToUsd(fee, fxRate).toFixed(2),
            sub?.endDate ?? "",
          ];
        }),
      );
    } else if (selectedReport === "renewals") {
      downloadCsv(
        `control-console-subscriptions-${today}.csv`,
        [
          "Company",
          "License",
          "Annual Fee (TZS)",
          "Annual Fee (USD)",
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
            tzsToUsd(sub.annualFee, fxRate).toFixed(2),
            sub.startDate,
            sub.endDate,
            daysUntilDate(sub.endDate),
            sub.status,
          ];
        }),
      );
    } else if (selectedReport === "payments") {
      downloadCsv(
        `control-console-payments-${today}.csv`,
        [
          "Invoice #",
          "Company",
          "Payment Date",
          "Period Start",
          "Period End",
          "Amount (TZS)",
          "Amount (USD)",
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
            tzsToUsd(p.amount, fxRate).toFixed(2),
            p.paymentMethod,
            p.reference,
            p.status,
          ];
        }),
      );
    } else {
      downloadCsv(
        `control-console-profit-projections-${today}.csv`,
        [
          "Month",
          "Scheduled Renewals",
          "Projected New Clients",
          "Expected Revenue (TZS)",
          "Expected Revenue (USD)",
          "Operating Cost (TZS)",
          "Net Profit (TZS)",
          "Net Profit (USD)",
          "Cumulative Net (TZS)",
        ],
        monthlyProjections.map((m) => [
          m.label,
          m.renewalsCount,
          m.projectedNewClients,
          m.expectedRevenue,
          tzsToUsd(m.expectedRevenue, fxRate).toFixed(2),
          m.operatingCost,
          m.netProfit,
          tzsToUsd(m.netProfit, fxRate).toFixed(2),
          m.cumulativeProfit,
        ]),
      );
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate("/owner/login", { replace: true });
  };

  const navItems: { id: OwnerTab; label: string; icon: typeof TrendingUp }[] = [
    { id: "overview", label: "Overview", icon: TrendingUp },
    { id: "companies", label: "Companies & Admins", icon: Building2 },
    { id: "subscriptions", label: "Yearly Subscriptions", icon: CalendarClock },
    { id: "projections", label: "Profit Projections", icon: Sparkles },
    { id: "reports", label: "Owner Reports", icon: FileBarChart2 },
  ];

  const renderSidebarBody = (isMobile = false) => (
    <div className="flex h-full flex-col">
      {/* Stacked Console Identity Header */}
      <div className="border-b border-[var(--color-border)] px-5 py-5">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1.5">
            <span className="inline-block rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
              Yearly Full Access Licensing
            </span>

            <h1 className="text-sm font-bold leading-snug tracking-tight text-[var(--color-text)]">
              Payroll Assistance | Control Console
            </h1>

            <p className="text-[11px] font-medium text-[var(--color-text-secondary)]">
              ME-Computer Software Ltd
            </p>

            <p className="text-[11px] text-[var(--color-text-muted)]">
              Signed in as{" "}
              <span className="font-semibold text-[var(--color-text)]">
                {superAdmin?.fullName ?? FIXED_PRIMARY_ADMIN.fullName}
              </span>
            </p>
          </div>

          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="rounded-lg p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Sidebar Nav */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--color-text-muted)]">
          Control Console
        </p>

        {navItems.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (isMobile) setMobileNavOpen(false);
              }}
              className={`group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                active
                  ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                  : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
              }`}
            >
              {active && (
                <span className="absolute left-0 h-5 w-[3px] rounded-r-full bg-[var(--color-brand)]" />
              )}
              <Icon size={16} className="shrink-0" />
              <span className="flex-1 truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick Actions Footer */}
      <div className="space-y-2 border-t border-[var(--color-border)] p-4">
        <Button
          type="button"
          onClick={() => {
            setShowAddCompany(true);
            if (isMobile) setMobileNavOpen(false);
          }}
          className="w-full justify-center gap-1.5"
        >
          <Plus size={15} />
          Add Company
        </Button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            disabled={loading}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>

          <button
            type="button"
            onClick={() => navigate(user && company ? "/dashboard" : "/company")}
            className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-[var(--color-border-strong)] px-2 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
          >
            {user && company ? company.code : "Portal"}
            <ExternalLink size={11} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] text-[11px] font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10"
        >
          <LogOut size={13} />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] flex-col border-r border-[var(--color-border-strong)] bg-[var(--color-surface)] md:flex">
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close control console sidebar"
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          />
          <aside className="relative z-10 h-full w-[280px] max-w-[85vw] border-r border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-2xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col md:pl-[268px]">
        {/* Compact Workspace Utility Strip (Currency + Mobile Toggle) */}
        <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-bg)]/95 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] md:hidden"
            >
              <Menu size={18} />
            </button>

            <div>
              <h2 className="text-sm font-semibold text-[var(--color-text)]">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h2>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                FX Reference: 1 USD = TZS {fxRate.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Currency Switcher: TZS + USD */}
            <div className="inline-flex rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-0.5 text-[11px] font-semibold">
              {(
                [
                  { id: "BOTH", label: "TZS + USD" },
                  { id: "TZS", label: "TZS" },
                  { id: "USD", label: "USD" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCurrencyMode(opt.id)}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    currencyMode === opt.id
                      ? "bg-[var(--color-brand)] text-black"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <Button
              type="button"
              onClick={() => setShowAddCompany(true)}
              className="h-8 gap-1.5 px-3 text-xs md:hidden"
            >
              <Plus size={14} />
              Add
            </Button>
          </div>
        </div>

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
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
              Loading Payroll Assistance | Control Console...
            </div>
          ) : !snapshot || !metrics ? null : (
            <>
              {/* ==================== INTERACTIVE OVERVIEW TAB ==================== */}
              {activeTab === "overview" && (
                <div className="space-y-6">
                  {/* Top Interactive KPI Cards */}
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => setActiveTab("companies")}
                      className="group rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-left transition-all hover:border-[var(--color-brand)]/40 hover:bg-[var(--color-surface-hover)]"
                    >
                      <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                        <span>Client Organizations</span>
                        <ArrowUpRight
                          size={14}
                          className="opacity-50 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-brand)] group-hover:opacity-100"
                        />
                      </div>
                      <p className="mt-2 text-2xl font-bold">
                        {metrics.totalCompanies}
                      </p>
                      <p className="mt-1.5 text-[11px] text-[var(--color-text-secondary)]">
                        {metrics.totalAdmins} admin(s) ·{" "}
                        {metrics.activeEmployeesTotal.toLocaleString()} active
                        employees managed
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSubFilter(
                          metrics.expiringSoonCount > 0 ? "EXPIRING" : "ALL",
                        );
                        setActiveTab("subscriptions");
                      }}
                      className="group rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-left transition-all hover:border-[var(--color-brand)]/40 hover:bg-[var(--color-surface-hover)]"
                    >
                      <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                        <span>Yearly Licenses Health</span>
                        <ArrowUpRight
                          size={14}
                          className="opacity-50 group-hover:text-[var(--color-brand)] group-hover:opacity-100"
                        />
                      </div>
                      <p className="mt-2 text-2xl font-bold text-[var(--color-success)]">
                        {metrics.activeSubscriptions}{" "}
                        <span className="text-xs font-normal text-[var(--color-text-muted)]">
                          / {metrics.totalCompanies} Active
                        </span>
                      </p>
                      <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full bg-[var(--color-surface-raised)]">
                        <div
                          className="bg-[var(--color-success)]"
                          style={{
                            width: `${
                              metrics.totalCompanies > 0
                                ? (metrics.activeSubscriptions /
                                    metrics.totalCompanies) *
                                  100
                                : 0
                            }%`,
                          }}
                        />
                        <div
                          className="bg-[var(--color-warning)]"
                          style={{
                            width: `${
                              metrics.totalCompanies > 0
                                ? (metrics.graceSubscriptions /
                                    metrics.totalCompanies) *
                                  100
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] text-[var(--color-text-secondary)]">
                        {metrics.expiringSoonCount} renewing &lt;=30d ·{" "}
                        {metrics.expiredOrSuspendedCount} suspended/expired
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReport("payments");
                        setActiveTab("reports");
                      }}
                      className="group rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-left transition-all hover:border-[var(--color-brand)]/40 hover:bg-[var(--color-surface-hover)]"
                    >
                      <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                        <span>Annual Recurring Revenue (ARR)</span>
                        <ArrowUpRight
                          size={14}
                          className="opacity-50 group-hover:text-[var(--color-brand)] group-hover:opacity-100"
                        />
                      </div>
                      <div className="mt-2">
                        <DualValue
                          amountTzs={metrics.activeArr}
                          fxRate={fxRate}
                          mode={currencyMode}
                          valueClassName="text-2xl font-bold text-[var(--color-brand)]"
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                        Collected YTD:{" "}
                        {
                          formatDualCurrency(
                            metrics.collectedThisYear,
                            fxRate,
                            currencyMode,
                          ).primary
                        }
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("projections")}
                      className="group rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 text-left transition-all hover:border-[var(--color-brand)]/40 hover:bg-[var(--color-surface-hover)]"
                    >
                      <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                        <span>Projected Net Annual Profit</span>
                        <ArrowUpRight
                          size={14}
                          className="opacity-50 group-hover:text-[var(--color-brand)] group-hover:opacity-100"
                        />
                      </div>
                      <div className="mt-2">
                        <DualValue
                          amountTzs={metrics.projectedAnnualNetProfit}
                          fxRate={fxRate}
                          mode={currencyMode}
                          valueClassName={`text-2xl font-bold ${
                            metrics.projectedAnnualNetProfit >= 0
                              ? "text-[var(--color-success)]"
                              : "text-[var(--color-danger)]"
                          }`}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
                        Margin {metrics.projectedMarginPercent}% · Break-even:{" "}
                        {metrics.breakEvenCompanies} clients
                      </p>
                    </button>
                  </div>

                  {/* Interactive 12-Month Projection Chart + Company Inspector */}
                  <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
                    {/* Interactive Cashflow & Profit Bar Explorer */}
                    <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-4">
                        <div>
                          <h3 className="text-sm font-semibold">
                            12-Month Projected Revenue vs. Operating Cost
                          </h3>
                          <p className="text-xs text-[var(--color-text-muted)]">
                            Click or hover any month to inspect renewal cashflow &amp;
                            cumulative profit
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab("projections")}
                          className="text-xs font-medium text-[var(--color-brand)] hover:underline"
                        >
                          Adjust assumptions →
                        </button>
                      </div>

                      <div className="mt-5 grid grid-cols-12 items-end gap-1.5 sm:gap-2 h-44">
                        {monthlyProjections.map((m, idx) => {
                          const revHeight = Math.max(
                            6,
                            Math.round((m.expectedRevenue / maxForecastRevenue) * 100),
                          );
                          const costHeight = Math.max(
                            2,
                            Math.round((m.operatingCost / maxForecastRevenue) * 100),
                          );
                          const isSelected = idx === selectedMonthIndex;
                          return (
                            <button
                              key={m.monthKey}
                              type="button"
                              onClick={() => setSelectedMonthIndex(idx)}
                              onMouseEnter={() => setSelectedMonthIndex(idx)}
                              className={`group flex h-full flex-col items-center justify-end rounded-lg px-0.5 py-1 transition-colors ${
                                isSelected
                                  ? "bg-[var(--color-brand-soft)]"
                                  : "hover:bg-[var(--color-surface-hover)]"
                              }`}
                            >
                              <div className="flex w-full flex-1 items-end justify-center gap-0.5">
                                <div
                                  className={`w-2.5 rounded-t transition-all sm:w-3 ${
                                    isSelected
                                      ? "bg-[var(--color-brand)]"
                                      : "bg-[var(--color-brand)]/70 group-hover:bg-[var(--color-brand)]"
                                  }`}
                                  style={{ height: `${revHeight}%` }}
                                  title={`Revenue: ${formatMoneyTzs(m.expectedRevenue)}`}
                                />
                                {m.operatingCost > 0 && (
                                  <div
                                    className="w-1.5 rounded-t bg-[var(--color-warning)]/70"
                                    style={{ height: `${costHeight}%` }}
                                    title={`Operating Cost: ${formatMoneyTzs(m.operatingCost)}`}
                                  />
                                )}
                              </div>
                              <span
                                className={`mt-1.5 text-[10px] ${
                                  isSelected
                                    ? "font-bold text-[var(--color-brand)]"
                                    : "text-[var(--color-text-muted)]"
                                }`}
                              >
                                {m.label.slice(0, 3)}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {activeForecastMonth && (
                        <div className="mt-4 grid gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4 sm:grid-cols-4">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                              Selected Month
                            </p>
                            <p className="mt-1 text-xs font-semibold">
                              {activeForecastMonth.label}
                            </p>
                            <p className="text-[10px] text-[var(--color-text-muted)]">
                              {activeForecastMonth.renewalsCount} renewal(s)
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                              Expected Revenue
                            </p>
                            <DualValue
                              amountTzs={activeForecastMonth.expectedRevenue}
                              fxRate={fxRate}
                              mode={currencyMode}
                              valueClassName="text-xs font-semibold"
                            />
                          </div>
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                              Monthly Net Profit
                            </p>
                            <DualValue
                              amountTzs={activeForecastMonth.netProfit}
                              fxRate={fxRate}
                              mode={currencyMode}
                              valueClassName={`text-xs font-semibold ${
                                activeForecastMonth.netProfit >= 0
                                  ? "text-[var(--color-success)]"
                                  : "text-[var(--color-danger)]"
                              }`}
                            />
                          </div>
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                              Cumulative Profit
                            </p>
                            <DualValue
                              amountTzs={activeForecastMonth.cumulativeProfit}
                              fxRate={fxRate}
                              mode={currencyMode}
                              valueClassName="text-xs font-semibold text-[var(--color-brand)]"
                            />
                          </div>
                        </div>
                      )}
                    </section>

                    {/* Interactive Organization Inspector */}
                    <section className="flex flex-col rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                      <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
                        <div>
                          <h3 className="text-sm font-semibold">
                            Quick Organization Inspector
                          </h3>
                          <p className="text-xs text-[var(--color-text-muted)]">
                            Select any organization to inspect or enter its dashboard
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 border-b border-[var(--color-border)] px-5 py-3">
                        {snapshot.companies.map((c) => {
                          const active = inspectedCompany?.id === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setInspectedCompanyId(c.id)}
                              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                                active
                                  ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                                  : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                              }`}
                            >
                              {c.code}
                            </button>
                          );
                        })}
                      </div>

                      {inspectedCompany && (
                        <div className="flex flex-1 flex-col justify-between space-y-4 p-5 text-xs">
                          {(() => {
                            const sub = subscriptionByCompany.get(inspectedCompany.id);
                            const counts = staffCountsByCompany.get(inspectedCompany.id);
                            const compAdmins =
                              adminsByCompany.get(inspectedCompany.id) ?? [];
                            return (
                              <>
                                <div className="space-y-3">
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <h4 className="text-sm font-bold text-[var(--color-text)]">
                                        {inspectedCompany.name}
                                      </h4>
                                      <p className="text-[11px] text-[var(--color-text-muted)]">
                                        {inspectedCompany.code}
                                        {inspectedCompany.city
                                          ? ` · ${inspectedCompany.city}`
                                          : ""}
                                      </p>
                                    </div>
                                    {sub && (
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
                                    )}
                                  </div>

                                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3">
                                    <div>
                                      <span className="text-[10px] text-[var(--color-text-muted)]">
                                        Admins
                                      </span>
                                      <p className="mt-0.5 text-sm font-semibold">
                                        {compAdmins.filter((a) => a.status === "Active").length}
                                      </p>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-[var(--color-text-muted)]">
                                        Employees
                                      </span>
                                      <p className="mt-0.5 text-sm font-semibold">
                                        {counts?.activeEmployees ?? 0}
                                      </p>
                                    </div>
                                    <div>
                                      <span className="text-[10px] text-[var(--color-text-muted)]">
                                        Annual Fee
                                      </span>
                                      <p className="mt-0.5 text-sm font-semibold text-[var(--color-brand)]">
                                        {sub
                                          ? formatDualCurrency(
                                              sub.annualFee,
                                              fxRate,
                                              currencyMode,
                                            ).primary
                                          : "—"}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="space-y-1 text-[11px] text-[var(--color-text-secondary)]">
                                    <p>
                                      Primary Admin:{" "}
                                      <span className="font-medium text-[var(--color-text)]">
                                        {compAdmins[0]?.fullName ?? "Not linked"}
                                      </span>
                                    </p>
                                    {sub && (
                                      <p>
                                        License Term: {sub.startDate} →{" "}
                                        {sub.endDate} ({daysUntilDate(sub.endDate)}{" "}
                                        days left)
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-3">
                                  <Button
                                    type="button"
                                    loading={switchingCompanyId === inspectedCompany.id}
                                    onClick={() =>
                                      void handleOpenCompanyWorkspace(
                                        inspectedCompany.id,
                                      )
                                    }
                                    className="flex-1 gap-1.5"
                                  >
                                    Open Dashboard
                                    <ChevronRight size={14} />
                                  </Button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedCompanyForAdmins(inspectedCompany)
                                    }
                                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium hover:border-[var(--color-brand)]"
                                  >
                                    Admins
                                  </button>

                                  {sub && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRenewTarget({
                                          company: inspectedCompany,
                                          subscription: sub,
                                        });
                                        setRenewForm({
                                          amount: sub.annualFee,
                                          paymentDate: today,
                                          paymentMethod: "Bank Transfer",
                                          reference: "",
                                        });
                                      }}
                                      className="inline-flex h-9 items-center rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium hover:border-[var(--color-brand)]"
                                    >
                                      Renew
                                    </button>
                                  )}
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </section>
                  </div>

                  {/* Operational Unit Economics & Recent Queue */}
                  <div className="grid gap-6 lg:grid-cols-2">
                    <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
                        <div>
                          <h3 className="text-sm font-semibold">
                            Tanzania Unit Economics &amp; Affordability Snapshot
                          </h3>
                          <p className="text-xs text-[var(--color-text-muted)]">
                            Pricing efficiency across all {metrics.totalCompanies}{" "}
                            organizations ({metrics.activeEmployeesTotal} staff)
                          </p>
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3.5">
                          <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                            Avg Fee / Client / Yr
                          </p>
                          <div className="mt-1">
                            <DualValue
                              amountTzs={metrics.averageFeePerCompany}
                              fxRate={fxRate}
                              mode={currencyMode}
                              valueClassName="text-sm font-bold"
                            />
                          </div>
                        </div>

                        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3.5">
                          <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                            Monthly Equiv / Client
                          </p>
                          <div className="mt-1">
                            <DualValue
                              amountTzs={metrics.averageMonthlyEquivalentPerCompany}
                              fxRate={fxRate}
                              mode={currencyMode}
                              valueClassName="text-sm font-bold text-[var(--color-brand)]"
                            />
                          </div>
                        </div>

                        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3.5">
                          <p className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                            Effective / Staff / Mo
                          </p>
                          <div className="mt-1">
                            <DualValue
                              amountTzs={metrics.effectivePerEmployeeMonthly}
                              fxRate={fxRate}
                              mode={currencyMode}
                              valueClassName="text-sm font-bold text-[var(--color-success)]"
                            />
                          </div>
                        </div>
                      </div>

                      <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                        Standard Tanzanian HR/payroll SaaS ranges from{" "}
                        <strong>TZS 100k–400k/month</strong> (or USD $2–$5 per employee/month).
                        With your 9 integrated modules (TRA PAYE, GL Journal, Loans,
                        RFID Attendance, Terminal Benefits &amp; PWA), an annual license of{" "}
                        <strong>TZS 1,800,000 (~{formatMoneyUsd(tzsToUsd(1_800_000, fxRate))})</strong>{" "}
                        positions ME-Computer at ~50% lower effective cost for 40+ employee corporations while delivering enterprise margins.
                      </p>
                    </section>

                    <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                      <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
                        <div>
                          <h3 className="text-sm font-semibold">
                            Recent Subscription Payments
                          </h3>
                          <p className="text-xs text-[var(--color-text-muted)]">
                            Annual license collections
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedReport("payments");
                            setActiveTab("reports");
                          }}
                          className="text-xs font-medium text-[var(--color-brand)] hover:underline"
                        >
                          Full ledger
                        </button>
                      </div>
                      {snapshot.payments.length === 0 ? (
                        <div className="px-5 py-12 text-center text-xs text-[var(--color-text-muted)]">
                          No license payments recorded yet. Renew or add a company
                          license to record payments.
                        </div>
                      ) : (
                        <div className="divide-y divide-[var(--color-border)]">
                          {snapshot.payments.slice(0, 5).map((pay) => {
                            const comp = snapshot.companies.find(
                              (c) => c.id === pay.companyId,
                            );
                            return (
                              <div
                                key={pay.id}
                                className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-semibold">
                                    {comp?.name ?? "Company"} · {pay.invoiceNumber}
                                  </p>
                                  <p className="text-[11px] text-[var(--color-text-muted)]">
                                    {pay.paymentDate} · {pay.paymentMethod}
                                  </p>
                                </div>
                                <div className="text-right">
                                  <DualValue
                                    amountTzs={pay.amount}
                                    fxRate={fxRate}
                                    mode={currencyMode}
                                    valueClassName="font-semibold text-[var(--color-brand)]"
                                  />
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
                      Add Company
                    </Button>
                  </div>

                  <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[840px] text-left text-xs">
                        <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-raised)] text-[var(--color-text-muted)]">
                          <tr>
                            <th className="px-4 py-3 font-medium">Organization</th>
                            <th className="px-4 py-3 font-medium">Contact / TIN</th>
                            <th className="px-4 py-3 font-medium">Administrators</th>
                            <th className="px-4 py-3 font-medium">Staff</th>
                            <th className="px-4 py-3 font-medium">Yearly License</th>
                            <th className="px-4 py-3 text-right font-medium">
                              Actions
                            </th>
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
                                    {comp.tinNumber
                                      ? `TIN: ${comp.tinNumber}`
                                      : comp.phone || ""}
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
                                  <div>
                                    {counts?.activeEmployees ?? 0} employees
                                  </div>
                                  <div className="text-[11px] text-[var(--color-text-muted)]">
                                    {counts?.totalUsers ?? 0} users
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
                                <td className="px-4 py-3.5">
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleOpenCompanyWorkspace(comp.id)
                                      }
                                      disabled={switchingCompanyId === comp.id}
                                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border-strong)] px-2.5 text-xs font-medium text-[var(--color-brand)] hover:border-[var(--color-brand)] hover:bg-[var(--color-brand-soft)]"
                                    >
                                      Enter
                                      <ChevronRight size={13} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSelectedCompanyForAdmins(comp)
                                      }
                                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text)] hover:border-[var(--color-brand)] hover:text-[var(--color-brand)]"
                                    >
                                      <Users size={13} />
                                      Admins ({admins.length})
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
                          { id: "EXPIRING", label: "Expiring (<=30d)" },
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
                                <td className="px-4 py-3.5 text-right">
                                  <DualValue
                                    amountTzs={sub.annualFee}
                                    fxRate={fxRate}
                                    mode={currencyMode}
                                    valueClassName="font-semibold"
                                  />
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

              {/* ==================== PROFIT PROJECTIONS & TZ MARKET PRICING TAB ==================== */}
              {activeTab === "projections" && (
                <div className="space-y-6">
                  {/* System Valuation & Tanzania Corporate Pricing Advisory */}
                  <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--color-border)] pb-4">
                      <div>
                        <span className="inline-block rounded-full bg-[var(--color-brand-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-brand)]">
                          Market Valuation &amp; Affordability Analysis
                        </span>
                        <h2 className="mt-1.5 text-base font-semibold">
                          Payroll Assistance — Tanzania Market Price Justification (TZS &amp; USD)
                        </h2>
                        <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                          Derived from all built modules in your platform weighed
                          against Tanzanian SME &amp; mid-corporate budgets (1 USD = TZS{" "}
                          {fxRate.toLocaleString()})
                        </p>
                      </div>
                    </div>

                    {/* Built Feature Replacement Value */}
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {SYSTEM_CAPABILITY_VALUATION.map((cap) => (
                        <div
                          key={cap.module}
                          className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-4"
                        >
                          <p className="text-xs font-semibold text-[var(--color-text)]">
                            {cap.module}
                          </p>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--color-text-muted)]">
                            {cap.highlights}
                          </p>
                          <div className="mt-3 border-t border-[var(--color-border)] pt-2">
                            <span className="text-[10px] text-[var(--color-text-muted)]">
                              Standalone market value:
                            </span>
                            <DualValue
                              amountTzs={cap.marketValueMonthlyTzs}
                              fxRate={fxRate}
                              mode="BOTH"
                              valueClassName="text-xs font-bold text-[var(--color-brand)]"
                            />
                            <span className="text-[10px] text-[var(--color-text-muted)]">
                              per month
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Clickable Tanzania Pricing Tiers (Preview / Apply) */}
                    <div>
                      <p className="mb-3 text-xs font-semibold text-[var(--color-text-secondary)]">
                        Click a Tanzania market benchmark below to test or apply as
                        your Full System Access yearly license fee:
                      </p>
                      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                        {TANZANIA_MARKET_BENCHMARKS.map((tier) => {
                          const selected =
                            Math.round(settingsDraft.defaultAnnualFee) ===
                            tier.annualTzs;
                          return (
                            <button
                              key={tier.id}
                              type="button"
                              onClick={() =>
                                void handleApplyBenchmarkFee(
                                  tier.annualTzs,
                                  tier.name,
                                )
                              }
                              className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                                selected
                                  ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] shadow-md"
                                  : "border-[var(--color-border)] bg-[var(--color-bg)] hover:border-[var(--color-brand)]/50"
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-[var(--color-text)]">
                                    {tier.name}
                                  </span>
                                  {tier.recommended && (
                                    <span className="rounded-full bg-[var(--color-brand)] px-2 py-0.5 text-[9px] font-bold uppercase text-black">
                                      Recommended
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                                  {tier.targetSegment}
                                </p>

                                <div className="mt-3">
                                  <p className="text-base font-bold text-[var(--color-brand)]">
                                    {formatMoneyTzs(tier.annualTzs)} / yr
                                  </p>
                                  <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
                                    {formatMoneyUsd(tzsToUsd(tier.annualTzs, fxRate))}{" "}
                                    USD / yr ({formatMoneyTzs(tier.monthlyTzs)}/mo)
                                  </p>
                                </div>
                              </div>

                              <p className="mt-3 border-t border-[var(--color-border)] pt-2.5 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                                {tier.affordabilityFit}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  <div className="grid gap-6 xl:grid-cols-[430px_1fr]">
                    {/* Left: Dual-Currency Projection Parameters & Operating Costs */}
                    <div className="space-y-6">
                      <form
                        onSubmit={handleSaveSettings}
                        className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5"
                      >
                        <div>
                          <h3 className="text-sm font-semibold">
                            Dual-Currency Pricing &amp; Growth Parameters
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                            Edit in TZS or USD — both stay synchronized via the FX rate
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                              Annual Fee (TZS)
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

                          <div>
                            <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                              Annual Fee (USD)
                            </label>
                            <Input
                              type="number"
                              min={0}
                              step="1"
                              value={Math.round(
                                tzsToUsd(settingsDraft.defaultAnnualFee, fxRate),
                              )}
                              onChange={(e) =>
                                setSettingsDraft((s) => ({
                                  ...s,
                                  defaultAnnualFee: usdToTzs(
                                    Number(e.target.value) || 0,
                                    fxRate,
                                  ),
                                }))
                              }
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                            USD → TZS Exchange Rate (1 USD in TZS)
                          </label>
                          <Input
                            type="number"
                            min={100}
                            step="10"
                            value={settingsDraft.usdExchangeRate}
                            onChange={(e) =>
                              setSettingsDraft((s) => ({
                                ...s,
                                usdExchangeRate: Math.max(
                                  100,
                                  Number(e.target.value) || 2_700,
                                ),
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

                        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-raised)] p-3 text-xs space-y-1">
                          <div className="flex justify-between">
                            <span className="text-[var(--color-text-muted)]">
                              Break-even Client Count
                            </span>
                            <span className="font-semibold text-[var(--color-brand)]">
                              {metrics.breakEvenCompanies} companies / yr
                            </span>
                          </div>
                          <div className="flex justify-between text-[11px]">
                            <span className="text-[var(--color-text-muted)]">
                              Selected License / Mo Equiv.
                            </span>
                            <span className="text-[var(--color-text-secondary)]">
                              {formatMoneyTzs(settingsDraft.defaultAnnualFee / 12)}{" "}
                              ({formatMoneyUsd(tzsToUsd(settingsDraft.defaultAnnualFee / 12, fxRate))})
                            </span>
                          </div>
                        </div>

                        <Button
                          type="submit"
                          loading={savingSettings}
                          className="w-full"
                        >
                          Save Projection Parameters
                        </Button>
                      </form>

                      {/* Operating Costs */}
                      <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
                        <div>
                          <h3 className="text-sm font-semibold">
                            Platform Operating Costs (Monthly)
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
                            Cloud, Supabase, Azure WAF, Domain &amp; Support burn
                          </p>
                        </div>

                        <form onSubmit={handleAddCost} className="space-y-2.5">
                          <select
                            value={newCost.category}
                            onChange={(e) =>
                              setNewCost((c) => ({
                                ...c,
                                category: e.target.value,
                              }))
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
                              placeholder="e.g. Azure + Supabase Pro"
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
                            Add Monthly Cost (TZS)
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
                                <div className="flex items-center gap-2 text-right">
                                  <DualValue
                                    amountTzs={cost.monthlyAmount}
                                    fxRate={fxRate}
                                    mode={currencyMode}
                                    valueClassName="font-semibold"
                                    subClassName="text-[10px] text-[var(--color-text-muted)]"
                                  />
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

                    {/* Right: 3-Year & 12-Month Projections in TZS + USD */}
                    <div className="space-y-6">
                      <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                        <div className="border-b border-[var(--color-border)] px-5 py-4">
                          <h3 className="text-sm font-semibold">
                            3-Year Annual Revenue &amp; Profit Outlook (TZS &amp; USD)
                          </h3>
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
                              <div className="mt-2">
                                <DualValue
                                  amountTzs={yr.projectedNetProfit}
                                  fxRate={fxRate}
                                  mode={currencyMode}
                                  valueClassName="text-lg font-bold"
                                />
                              </div>
                              <p className="text-[11px] text-[var(--color-text-muted)]">
                                Net Profit ({yr.marginPercent}% margin)
                              </p>
                              <div className="mt-3 space-y-1.5 border-t border-[var(--color-border)] pt-2.5 text-[11px]">
                                <div className="flex justify-between">
                                  <span className="text-[var(--color-text-muted)]">
                                    Companies
                                  </span>
                                  <span className="font-medium">
                                    {yr.projectedCompanies}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-[var(--color-text-muted)]">
                                    Gross ARR
                                  </span>
                                  <span className="font-medium">
                                    {
                                      formatDualCurrency(
                                        yr.projectedArr,
                                        fxRate,
                                        currencyMode,
                                      ).primary
                                    }
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-[var(--color-text-muted)]">
                                    Op Costs
                                  </span>
                                  <span>
                                    {
                                      formatDualCurrency(
                                        yr.operatingCostsAnnual,
                                        fxRate,
                                        currencyMode,
                                      ).primary
                                    }
                                  </span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>

                      <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                        <div className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
                          <div>
                            <h3 className="text-sm font-semibold">
                              12-Month Cashflow &amp; Net Profit Forecast
                            </h3>
                            <p className="text-xs text-[var(--color-text-muted)]">
                              Scheduled annual renewals + new client onboarding minus
                              operating expenses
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
                            Export CSV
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
                                    <DualValue
                                      amountTzs={m.expectedRevenue}
                                      fxRate={fxRate}
                                      mode={currencyMode}
                                      subClassName="text-[10px] text-[var(--color-text-muted)]"
                                    />
                                  </td>
                                  <td className="px-4 py-2.5 text-right text-[var(--color-text-muted)]">
                                    {
                                      formatDualCurrency(
                                        m.operatingCost,
                                        fxRate,
                                        currencyMode,
                                      ).primary
                                    }
                                  </td>
                                  <td className="px-4 py-2.5 text-right">
                                    <DualValue
                                      amountTzs={m.netProfit}
                                      fxRate={fxRate}
                                      mode={currencyMode}
                                      valueClassName={`font-semibold ${
                                        m.netProfit >= 0
                                          ? "text-[var(--color-success)]"
                                          : "text-[var(--color-danger)]"
                                      }`}
                                      subClassName="text-[10px] text-[var(--color-text-muted)]"
                                    />
                                  </td>
                                  <td className="px-4 py-2.5 text-right">
                                    <DualValue
                                      amountTzs={m.cumulativeProfit}
                                      fxRate={fxRate}
                                      mode={currencyMode}
                                      valueClassName="font-semibold text-[var(--color-brand)]"
                                      subClassName="text-[10px] text-[var(--color-text-muted)]"
                                    />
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

              {/* ==================== OWNER REPORTS & DIRECTORY TAB ==================== */}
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
                        Export CSV (TZS + USD)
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

                  {/* Report Table */}
                  <section className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                    <div className="border-b border-[var(--color-border)] px-5 py-4">
                      <h3 className="text-sm font-semibold">
                        {selectedReport === "portfolio"
                          ? "Company & Administrator Portfolio Report"
                          : selectedReport === "renewals"
                            ? "Yearly Subscriptions & Renewal Schedule Report"
                            : selectedReport === "payments"
                              ? "Subscription Revenue & Payment Ledger"
                              : "12-Month Net Profit & Cost Projection Statement"}
                      </h3>
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Generated {today} · ME-Computer Software Ltd · FX 1 USD =
                        TZS {fxRate.toLocaleString()}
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
                              <th className="px-4 py-2.5 text-right">
                                Annual Fee
                              </th>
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
                                  <td className="px-4 py-2.5 font-semibold">
                                    {c.name}
                                  </td>
                                  <td className="px-4 py-2.5 text-[var(--color-text-muted)]">
                                    {c.city || "—"}
                                  </td>
                                  <td className="px-4 py-2.5 text-right">{admins}</td>
                                  <td className="px-4 py-2.5 text-right">
                                    {counts?.activeEmployees ?? 0}
                                  </td>
                                  <td className="px-4 py-2.5">
                                    {sub?.status ?? "Unassigned"}
                                  </td>
                                  <td className="px-4 py-2.5 text-right">
                                    <DualValue
                                      amountTzs={sub?.annualFee ?? 0}
                                      fxRate={fxRate}
                                      mode={currencyMode}
                                      subClassName="text-[10px] text-[var(--color-text-muted)]"
                                    />
                                  </td>
                                  <td className="px-4 py-2.5">
                                    {sub?.endDate || "—"}
                                  </td>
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
                              <th className="px-4 py-2.5 text-right">
                                Annual Fee
                              </th>
                              <th className="px-4 py-2.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-border)]">
                            {snapshot.subscriptions.map((sub) => {
                              const comp = snapshot.companies.find(
                                (c) => c.id === sub.companyId,
                              );
                              return (
                                <tr key={sub.id}>
                                  <td className="px-4 py-2.5 font-semibold">
                                    {comp?.name ?? sub.companyId}
                                  </td>
                                  <td className="px-4 py-2.5">{sub.licenseType}</td>
                                  <td className="px-4 py-2.5">{sub.startDate}</td>
                                  <td className="px-4 py-2.5">{sub.endDate}</td>
                                  <td className="px-4 py-2.5 text-right">
                                    {daysUntilDate(sub.endDate)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right">
                                    <DualValue
                                      amountTzs={sub.annualFee}
                                      fxRate={fxRate}
                                      mode={currencyMode}
                                      valueClassName="font-semibold"
                                      subClassName="text-[10px] text-[var(--color-text-muted)]"
                                    />
                                  </td>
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
                                <td
                                  colSpan={7}
                                  className="px-4 py-8 text-center text-[var(--color-text-muted)]"
                                >
                                  No recorded subscription payments yet.
                                </td>
                              </tr>
                            ) : (
                              snapshot.payments.map((p) => {
                                const comp = snapshot.companies.find(
                                  (c) => c.id === p.companyId,
                                );
                                return (
                                  <tr key={p.id}>
                                    <td className="px-4 py-2.5 font-mono">
                                      {p.invoiceNumber}
                                    </td>
                                    <td className="px-4 py-2.5 font-semibold">
                                      {comp?.name ?? p.companyId}
                                    </td>
                                    <td className="px-4 py-2.5">{p.paymentDate}</td>
                                    <td className="px-4 py-2.5">
                                      {p.periodStart} → {p.periodEnd}
                                    </td>
                                    <td className="px-4 py-2.5">
                                      {p.paymentMethod}
                                      {p.reference ? ` (${p.reference})` : ""}
                                    </td>
                                    <td className="px-4 py-2.5 text-right">
                                      <DualValue
                                        amountTzs={p.amount}
                                        fxRate={fxRate}
                                        mode={currencyMode}
                                        valueClassName="font-semibold"
                                        subClassName="text-[10px] text-[var(--color-text-muted)]"
                                      />
                                    </td>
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
                              <th className="px-4 py-2.5 text-right">
                                Projected Revenue
                              </th>
                              <th className="px-4 py-2.5 text-right">
                                Operating Cost
                              </th>
                              <th className="px-4 py-2.5 text-right">
                                Net Profit
                              </th>
                              <th className="px-4 py-2.5 text-right">
                                Cumulative Net
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-border)]">
                            {monthlyProjections.map((m) => (
                              <tr key={m.monthKey}>
                                <td className="px-4 py-2.5 font-semibold">
                                  {m.label}
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  {m.renewalsCount}
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  <DualValue
                                    amountTzs={m.expectedRevenue}
                                    fxRate={fxRate}
                                    mode={currencyMode}
                                    subClassName="text-[10px] text-[var(--color-text-muted)]"
                                  />
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  {
                                    formatDualCurrency(
                                      m.operatingCost,
                                      fxRate,
                                      currencyMode,
                                    ).primary
                                  }
                                </td>
                                <td className="px-4 py-2.5 text-right font-semibold">
                                  <DualValue
                                    amountTzs={m.netProfit}
                                    fxRate={fxRate}
                                    mode={currencyMode}
                                    valueClassName="font-semibold"
                                    subClassName="text-[10px] text-[var(--color-text-muted)]"
                                  />
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  <DualValue
                                    amountTzs={m.cumulativeProfit}
                                    fxRate={fxRate}
                                    mode={currencyMode}
                                    valueClassName="font-semibold text-[var(--color-brand)]"
                                    subClassName="text-[10px] text-[var(--color-text-muted)]"
                                  />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </section>

                  {/* Console Owners Directory */}
                  <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
                    <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                      <div className="border-b border-[var(--color-border)] px-5 py-4">
                        <h3 className="text-sm font-semibold">
                          Control Console Owners
                        </h3>
                        <p className="text-xs text-[var(--color-text-muted)]">
                          Authorized owners managing companies, licenses, and
                          platform financials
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
                      <h3 className="text-sm font-semibold">Add Console Owner</h3>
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
                        Add Console Owner
                      </Button>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* ==================== MODAL: ADD COMPANY & FIXED INITIAL ADMIN ==================== */}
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
                  Onboard Client Company
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Sets up a Full System Access yearly license and assigns{" "}
                  {FIXED_PRIMARY_ADMIN.fullName} as Initial Administrator
                </p>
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

              <div className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brand)]">
                  Yearly Subscription (Full System Access)
                </h3>
                <div className="grid gap-3 sm:grid-cols-4">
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
                      Annual Fee (USD)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={Math.round(tzsToUsd(companyForm.annualFee, fxRate))}
                      onChange={(e) =>
                        setCompanyForm((f) => ({
                          ...f,
                          annualFee: usdToTzs(Number(e.target.value) || 0, fxRate),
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

              {/* Fixed Primary Administrator: Password-only authorization */}
              <div className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-brand)]">
                    Initial Company Administrator (Fixed Owner Account)
                  </h3>
                  <span className="rounded-full bg-[var(--color-success-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-success)]">
                    Pre-Configured
                  </span>
                </div>

                <div className="grid gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                      Administrator Name
                    </span>
                    <p className="mt-0.5 font-semibold text-[var(--color-text)]">
                      {FIXED_PRIMARY_ADMIN.fullName}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                      Administrator Email
                    </span>
                    <p className="mt-0.5 font-mono text-[var(--color-brand)]">
                      {FIXED_PRIMARY_ADMIN.email}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-text-secondary)]">
                    Enter Your Account Password *
                  </label>
                  <div className="relative">
                    <Input
                      required
                      type={showCompanyPassword ? "text" : "password"}
                      placeholder="Enter your password to authorize & link admin"
                      autoComplete="current-password"
                      value={companyForm.adminPassword}
                      onChange={(e) =>
                        setCompanyForm((f) => ({
                          ...f,
                          adminPassword: e.target.value,
                        }))
                      }
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCompanyPassword((v) => !v)}
                      aria-label={showCompanyPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
                    >
                      {showCompanyPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                    Verified directly against Supabase Auth—never stored in source
                    code. You can add additional company admins later via Manage
                    Admins.
                  </p>
                </div>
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
                  Add or manage Company Administrators for{" "}
                  {selectedCompanyForAdmins.code}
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
                <p className="text-xs font-semibold">Add Additional Company Admin</p>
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
                    placeholder="Initial Password (min 6 chars; blank = email invite)"
                    value={adminForm.password}
                    onChange={(e) =>
                      setAdminForm((f) => ({ ...f, password: e.target.value }))
                    }
                  />
                  <Button
                    type="submit"
                    loading={savingAdmin}
                    className="shrink-0"
                  >
                    <UserPlus size={14} />
                    Add Admin
                  </Button>
                </div>
              </form>

              <div className="divide-y divide-[var(--color-border)]">
                {(adminsByCompany.get(selectedCompanyForAdmins.id) ?? [])
                  .length === 0 ? (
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
                            onClick={() =>
                              void handleToggleAdmin(
                                admin,
                                selectedCompanyForAdmins.id,
                              )
                            }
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
                <h2 className="text-base font-semibold">Renew Yearly License</h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {renewTarget.company.name} ({renewTarget.company.code})
                </p>
              </div>
              <button type="button" onClick={() => setRenewTarget(null)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleRenewSubscription} className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                    Annual Fee (TZS)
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
                <div>
                  <label className="mb-1 block text-xs text-[var(--color-text-secondary)]">
                    Equivalent (USD)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={Math.round(tzsToUsd(renewForm.amount, fxRate))}
                    onChange={(e) =>
                      setRenewForm((r) => ({
                        ...r,
                        amount: usdToTzs(Number(e.target.value) || 0, fxRate),
                      }))
                    }
                  />
                </div>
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
