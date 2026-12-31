import type {
  CompanySubscriptionRecord,
  OwnerCompanyAdminRecord,
  OwnerCompanyRecord,
  OwnerEmployeeSummary,
  PlatformOperatingCost,
  PlatformProjectionSettings,
  SubscriptionPaymentRecord,
} from "../types/superAdmin";

export type DisplayCurrency = "TZS" | "USD" | "BOTH";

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
  averageFeePerCompany: number;
  averageMonthlyEquivalentPerCompany: number;
  effectivePerEmployeeMonthly: number;
}

export interface TanzaniaMarketTierBenchmark {
  id: string;
  name: string;
  targetSegment: string;
  annualTzs: number;
  monthlyTzs: number;
  affordabilityFit: string;
  marketPosition: string;
  recommended?: boolean;
}

/**
 * Core feature modules verified in Payroll Assistant that establish its enterprise market value:
 * 1. Multi-company Payroll & Tanzania Statutory Engine (PAYE, NSSF, PSSSF, ZSSF, WCF, SDL, Provident Fund)
 * 2. Flexible Payment Variables Picklist, Custom Tax/Pension Rules & Salary Increments
 * 3. Multi-level Approving Managers Governance & Live Notifications + Desktop/Mobile PWA
 * 4. In-house, Tanzania Gov/HESLB & Commercial Bank Loans/Advances with auto payroll deduction
 * 5. Time & Leave Calendar Engine (holiday seeding, applications & manager approval workflow)
 * 6. ESP32/RFID Hardware Attendance Integration & Overtime Computation
 * 7. Formula-Driven Terminal Benefits & Employee Termination Settlement Workflow
 * 8. Cost Centers, GL Accounts & Balanced Double-Entry Payroll Journal Posting + Void Reversals
 * 9. Branded Management/Statutory Reports with Company Logos & Signatories
 */
export const SYSTEM_CAPABILITY_VALUATION = [
  {
    module: "TZ Statutory Payroll & Income Tax Engine",
    marketValueMonthlyTzs: 80_000,
    highlights: "Period/General TRA PAYE bands, NSSF/PSSSF/ZSSF, WCF, SDL, PF & Payslip Broadcast",
  },
  {
    module: "Accounting & Double-Entry GL Journal",
    marketValueMonthlyTzs: 55_000,
    highlights: "Cost Centers, GL Trial Balance, Account Allocation & one-click Journal Posting",
  },
  {
    module: "Loans, Advances & Formula Terminations",
    marketValueMonthlyTzs: 45_000,
    highlights: "TZ HESLB/Bank loans, installments, Terminal Benefits rules & Final Settlement Slips",
  },
  {
    module: "IoT RFID Attendance, Leave & Approval Matrix",
    marketValueMonthlyTzs: 40_000,
    highlights: "MFRC522 RFID sync, leave calendar seeding, multi-role Approving Managers & PWA",
  },
] as const;

export const TANZANIA_MARKET_BENCHMARKS: TanzaniaMarketTierBenchmark[] = [
  {
    id: "penetration",
    name: "SME Penetration License",
    targetSegment: "Growing businesses (10–30 staff)",
    annualTzs: 1_200_000,
    monthlyTzs: 100_000,
    affordabilityFit: "High affordability — matches basic cloud payroll rates (~TZS 3.3k–10k/staff/mo) while delivering full ERP-grade features.",
    marketPosition: "Undercuts Workpay/ExactEHRM (~40–60% below market)",
  },
  {
    id: "recommended",
    name: "Tanzania Corporate Sweet-Spot",
    targetSegment: "Established SMEs & Mid-Corporates (25–150 staff)",
    annualTzs: 1_800_000,
    monthlyTzs: 150_000,
    affordabilityFit: "Optimal value — ~TZS 3,000/employee/mo at 50 staff; easily fits standard Tanzanian HR software budgets without per-seat shocks.",
    marketPosition: "Recommended Full System Access yearly fee",
    recommended: true,
  },
  {
    id: "standard-enterprise",
    name: "Enterprise Benchmark",
    targetSegment: "Multi-department Corporates & NGOs (100–300+ staff)",
    annualTzs: 2_400_000,
    monthlyTzs: 200_000,
    affordabilityFit: "Fair corporate pricing — TZS 200k/mo covers Payroll + GL + Attendance + Loans for up to 300+ staff (~TZS 800–2,000/staff/mo).",
    marketPosition: "Aligned with TZ local mid-enterprise software (TZS 150k–400k/mo)",
  },
  {
    id: "high-value",
    name: "Institutional / High-Volume Value",
    targetSegment: "Large Groups, Manufacturing & Parastatals",
    annualTzs: 3_600_000,
    monthlyTzs: 300_000,
    affordabilityFit: "Still 50%+ cheaper than regional per-seat tools ($5/staff/mo = $3k–$9k/yr for 50–150 staff).",
    marketPosition: "Full replacement value (~TZS 220k+/mo standalone)",
  },
];

export function daysUntilDate(isoDate: string): number {
  if (!isoDate) return 0;
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function tzsToUsd(amountTzs: number, usdExchangeRate = 2_700): number {
  const rate = Math.max(100, Number(usdExchangeRate || 2_700));
  return Number(amountTzs || 0) / rate;
}

export function usdToTzs(amountUsd: number, usdExchangeRate = 2_700): number {
  const rate = Math.max(100, Number(usdExchangeRate || 2_700));
  return Math.round(Number(amountUsd || 0) * rate);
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

export function formatMoneyUsd(amountUsd: number): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: Math.abs(amountUsd) < 100 ? 2 : 0,
    }).format(amountUsd || 0);
  } catch {
    return `$${Math.round(amountUsd || 0).toLocaleString()}`;
  }
}

export function formatDualCurrency(
  amountTzs: number,
  usdExchangeRate = 2_700,
  mode: DisplayCurrency = "BOTH",
): { primary: string; secondary: string } {
  const tzsStr = formatMoneyTzs(amountTzs);
  const usdStr = formatMoneyUsd(tzsToUsd(amountTzs, usdExchangeRate));

  if (mode === "USD") {
    return { primary: usdStr, secondary: tzsStr };
  }
  return { primary: tzsStr, secondary: usdStr };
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

  const uniqueActiveAdmins = new Set(
    profiles
      .filter((p) => p.role === "administrator" && p.status === "Active")
      .map((p) => p.email.toLowerCase()),
  );
  const totalAdmins = uniqueActiveAdmins.size;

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

  const averageFeePerCompany =
    activeSubs.length > 0 ? Math.round(activeArr / activeSubs.length) : fee;
  const averageMonthlyEquivalentPerCompany = Math.round(
    averageFeePerCompany / 12,
  );
  const effectivePerEmployeeMonthly =
    activeEmployeesTotal > 0
      ? Math.round(activeArr / 12 / activeEmployeesTotal)
      : 0;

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
    averageFeePerCompany,
    averageMonthlyEquivalentPerCompany,
    effectivePerEmployeeMonthly,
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
