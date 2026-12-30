import type {
  CompanySubscriptionRecord,
  OwnerCompanyAdminRecord,
  OwnerCompanyRecord,
  OwnerEmployeeSummary,
  PlatformOperatingCost,
  PlatformProjectionSettings,
  SubscriptionPaymentRecord,
} from "../types/superAdmin";

export interface MonthlyProjectionRow {
  monthKey: string;
  label: string;
  renewalsCount: number;
  projectedNewClients: number;
  expectedRevenue: number;
  operatingCost: number;
  netProfit: number;
  cumulativeProfit: number;
}

export interface MultiYearProjectionRow {
  yearLabel: string;
  projectedCompanies: number;
  projectedArr: number;
  operatingCostsAnnual: number;
  projectedNetProfit: number;
  marginPercent: number;
}

export interface OwnerMetricsSummary {
  totalCompanies: number;
  activeSubscriptions: number;
  graceSubscriptions: number;
  expiringSoonCount: number;
  expiredOrSuspendedCount: number;
  totalAdmins: number;
  activeEmployeesTotal: number;
  activeArr: number;
  collectedThisYear: number;
  monthlyOperatingCost: number;
  annualOperatingCost: number;
  projectedAnnualNetProfit: number;
  projectedMarginPercent: number;
  breakEvenCompanies: number;
}

export function daysUntilDate(isoDate: string): number {
  if (!isoDate) return 0;
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function formatMoneyTzs(amount: number, currency = "TZS"): string {
  try {
    return new Intl.NumberFormat("en-TZ", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount || 0);
  } catch {
    return `${currency} ${Math.round(amount || 0).toLocaleString()}`;
  }
}

export function buildOwnerMetricsSummary(params: {
  companies: OwnerCompanyRecord[];
  profiles: OwnerCompanyAdminRecord[];
  employees: OwnerEmployeeSummary[];
  subscriptions: CompanySubscriptionRecord[];
  payments: SubscriptionPaymentRecord[];
  operatingCosts: PlatformOperatingCost[];
  settings: PlatformProjectionSettings;
}): OwnerMetricsSummary {
  const {
    companies,
    profiles,
    employees,
    subscriptions,
    payments,
    operatingCosts,
    settings,
  } = params;

  const activeSubs = subscriptions.filter((s) => s.status === "Active");
  const graceSubs = subscriptions.filter((s) => s.status === "Grace Period");
  const expiringSoonCount = subscriptions.filter((s) => {
    if (s.status !== "Active" && s.status !== "Grace Period") return false;
    const days = daysUntilDate(s.endDate);
    return days >= 0 && days <= 30;
  }).length;
  const expiredOrSuspendedCount = subscriptions.filter(
    (s) => s.status === "Expired" || s.status === "Suspended",
  ).length;

  const totalAdmins = profiles.filter(
    (p) => p.role === "administrator" && p.status === "Active",
  ).length;
  const activeEmployeesTotal = employees.filter(
    (e) => e.status === "Active",
  ).length;

  const activeArr = activeSubs.reduce(
    (sum, s) => sum + Number(s.annualFee || 0),
    0,
  );

  const currentYear = String(new Date().getFullYear());
  const collectedThisYear = payments
    .filter(
      (p) =>
        p.status === "Paid" && String(p.paymentDate || "").startsWith(currentYear),
    )
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const monthlyOperatingCost = operatingCosts
    .filter((c) => c.active)
    .reduce((sum, c) => sum + Number(c.monthlyAmount || 0), 0);
  const annualOperatingCost = monthlyOperatingCost * 12;

  const projectedAnnualNetProfit = activeArr - annualOperatingCost;
  const projectedMarginPercent =
    activeArr > 0
      ? Math.round((projectedAnnualNetProfit / activeArr) * 1000) / 10
      : 0;

  const fee = Math.max(1, Number(settings.defaultAnnualFee || 1));
  const breakEvenCompanies =
    annualOperatingCost > 0 ? Math.ceil(annualOperatingCost / fee) : 0;

  return {
    totalCompanies: companies.length,
    activeSubscriptions: activeSubs.length,
    graceSubscriptions: graceSubs.length,
    expiringSoonCount,
    expiredOrSuspendedCount,
    totalAdmins,
    activeEmployeesTotal,
    activeArr,
    collectedThisYear,
    monthlyOperatingCost,
    annualOperatingCost,
    projectedAnnualNetProfit,
    projectedMarginPercent,
    breakEvenCompanies,
  };
}

export function build12MonthProfitProjection(params: {
  subscriptions: CompanySubscriptionRecord[];
  operatingCosts: PlatformOperatingCost[];
  settings: PlatformProjectionSettings;
}): MonthlyProjectionRow[] {
  const { subscriptions, operatingCosts, settings } = params;
  const monthlyOperating = operatingCosts
    .filter((c) => c.active)
    .reduce((sum, c) => sum + Number(c.monthlyAmount || 0), 0);

  const renewalFactor = Math.max(
    0,
    Math.min(1, Number(settings.expectedRenewalRatePercent || 0) / 100),
  );
  const avgNewPerMonth = Number(settings.expectedNewCompaniesYearly || 0) / 12;
  const defaultFee = Number(settings.defaultAnnualFee || 0);

  const rows: MonthlyProjectionRow[] = [];
  const baseDate = new Date();
  let cumulativeProfit = 0;

  for (let i = 0; i < 12; i++) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const monthKey = `${yyyy}-${mm}`;
    const label = d.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });

    // Existing subscriptions whose annual endDate falls in this month-of-year
    const renewalsInMonth = subscriptions.filter((sub) => {
      if (sub.status === "Suspended") return false;
      const endMonth = String(sub.endDate || "").slice(5, 7);
      return endMonth === mm;
    });

    const renewalRevenue = renewalsInMonth.reduce(
      (sum, sub) => sum + Number(sub.annualFee || defaultFee) * renewalFactor,
      0,
    );
    const newClientRevenue = avgNewPerMonth * defaultFee;
    const expectedRevenue = Math.round(renewalRevenue + newClientRevenue);
    const netProfit = Math.round(expectedRevenue - monthlyOperating);
    cumulativeProfit += netProfit;

    rows.push({
      monthKey,
      label,
      renewalsCount: renewalsInMonth.length,
      projectedNewClients: Math.round(avgNewPerMonth * 10) / 10,
      expectedRevenue,
      operatingCost: Math.round(monthlyOperating),
      netProfit,
      cumulativeProfit: Math.round(cumulativeProfit),
    });
  }

  return rows;
}

export function buildMultiYearProjection(params: {
  subscriptions: CompanySubscriptionRecord[];
  operatingCosts: PlatformOperatingCost[];
  settings: PlatformProjectionSettings;
}): MultiYearProjectionRow[] {
  const { subscriptions, operatingCosts, settings } = params;
  const baseYear = new Date().getFullYear();
  const activeCount = subscriptions.filter(
    (s) => s.status === "Active" || s.status === "Grace Period",
  ).length;
  const currentArr = subscriptions
    .filter((s) => s.status === "Active" || s.status === "Grace Period")
    .reduce((sum, s) => sum + Number(s.annualFee || 0), 0);

  const avgFee =
    activeCount > 0
      ? currentArr / activeCount
      : Number(settings.defaultAnnualFee || 0);
  const retention = Math.max(
    0,
    Math.min(1, Number(settings.expectedRenewalRatePercent || 90) / 100),
  );
  const newPerYear = Math.max(0, Number(settings.expectedNewCompaniesYearly || 0));
  const annualCost =
    operatingCosts
      .filter((c) => c.active)
      .reduce((sum, c) => sum + Number(c.monthlyAmount || 0), 0) * 12;

  const rows: MultiYearProjectionRow[] = [];
  let runningCompanies = activeCount;
  let runningArr = currentArr;

  for (let yr = 0; yr < 3; yr++) {
    if (yr > 0) {
      runningCompanies = Math.round(runningCompanies * retention + newPerYear);
      runningArr =
        runningArr * retention + newPerYear * Number(settings.defaultAnnualFee || avgFee);
    }

    const net = Math.round(runningArr - annualCost);
    const margin =
      runningArr > 0 ? Math.round((net / runningArr) * 1000) / 10 : 0;

    rows.push({
      yearLabel: yr === 0 ? `${baseYear} (Current)` : `${baseYear + yr} (Projected)`,
      projectedCompanies: runningCompanies,
      projectedArr: Math.round(runningArr),
      operatingCostsAnnual: Math.round(annualCost),
      projectedNetProfit: net,
      marginPercent: margin,
    });
  }

  return rows;
}
