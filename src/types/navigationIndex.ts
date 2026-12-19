import {
  BarChart3,
  Banknote,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  ClipboardList,
  Clock,
  CreditCardIcon,
  FileSpreadsheet,
  HandCoins,
  History,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  Receipt,
  ReceiptText,
  Settings,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UserMinus,
  UserPlus,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import type { User } from "./authTypes";
import type { Employee } from "./employees";
import { isSystemAdmin } from "../lib/permissions";

export type SearchGroup = "Pages" | "Payroll" | "Dashboard tools" | "Settings" | "Employees";

export interface SearchResult {
    id: string;
    label: string;
    sublabel?: string;
    group: SearchGroup;
    to: string;
    icon: LucideIcon;
}

interface NavEntry {
    id: string;
    label: string;
    group: Exclude<SearchGroup, "Employees">;
    to: string;
    icon: LucideIcon;
    keywords?: string[];
    adminOnly?: boolean;
}

const GROUP_ORDER: SearchGroup[] = [
    "Pages",
    "Payroll",
    "Dashboard tools",
    "Settings",
    "Employees",
];

const PER_GROUP_LIMIT = 6;

const tool = (
    key: string,
    label: string,
    icon: LucideIcon,
    keywords: string[],
    adminOnly: boolean,
): NavEntry => ({
    id: `tool-${key}`,
    label,
    group: "Dashboard tools",
    to: `/dashboard?tool=${key}`,
    icon,
    keywords,
    adminOnly,
});

const ENTRIES: NavEntry[] = [
    {
        id: "page-dashboard",
        label: "Dashboard",
        group: "Pages",
        to: "/dashboard",
        icon: LayoutDashboard,
        keywords: ["home", "main", "overview", "input", "input operations", "system administration", "increment", "pension", "broadcast", "configuration"],
    },
    {
        id: "page-employees",
        label: "Employees",
        group: "Pages",
        to: "/employees",
        icon: Users,
        keywords: ["staff", "personnel", "people", "workforce", "directory", "headcount", "intake", "employee", "workers", "training", "training courses", "courses", "seminar", "meeting"],
    },
    {
        id: "page-attendance",
        label: "Attendance",
        group: "Pages",
        to: "/attendance",
        icon: CalendarClock,
        keywords: ["time", "clock", "check-in", "check-out", "presence", "absence", "schedule", "timetable", "shift", "work hours", "punch card", "rfid", "daily log", "present", "absent"],
    },
    {
        id: "page-advances",
        label: "Advances",
        group: "Pages",
        to: "/advances",
        icon: CreditCardIcon,
        keywords: ["advances", "prepayments", "cash advances", "employee advances", "salary advance", "repayments"],
    },
    {
        id: "page-loans",
        label: "Loans",
        group: "Pages",
        to: "/loans",
        icon: Landmark,
        keywords: ["loan", "loans", "heslb", "bank loan", "staff loan", "third party loan", "government loan", "check-off"],
    },
    {
        id: "page-reports",
        label: "Reports",
        group: "Pages",
        to: "/reports",
        icon: BarChart3,
        keywords: ["analytics", "data", "statistics", "charts", "graphs", "insights", "performance", "metrics", "KPIs", "visualization", "export", "print", "pdf", "csv", "statement", "register"],
    },
    {
        id: "page-settings",
        label: "Settings",
        group: "Pages",
        to: "/settings",
        icon: Settings,
        keywords: ["preferences", "options", "customization", "system settings", "admin settings", "user settings", "setup", "theme", "dark mode", "light mode", "appearance", "preferences"],
    },
    {
        id: "settings-notifications",
        label: "Browser & Notification Settings",
        group: "Settings",
        to: "/settings?tab=notifications",
        icon: Bell,
        keywords: ["notifications", "browser alerts", "desktop notifications", "alerts", "chime", "sound"],
    },
    {
        id: "settings-support",
        label: "Report Issue & Customer Support",
        group: "Settings",
        to: "/settings?tab=support",
        icon: LifeBuoy,
        keywords: ["support", "report issue", "bug", "ticket", "contact", "helpdesk", "customer service"],
    },
    {
        id: "settings-help",
        label: "Help Center & Documentation",
        group: "Settings",
        to: "/settings?tab=help",
        icon: BookOpen,
        keywords: ["help", "docs", "documentation", "guides", "manual", "website", "tutorial"],
    },
  {
    id: "payroll-input",
    label: "Payroll Input",
    group: "Payroll",
    to: "/payroll/input",
    icon: ClipboardList,
    keywords: ["inputs", "overtime", "variables", "attendance input"],
  },
  {
    id: "payroll-registration",
    label: "Payroll Registration",
    group: "Payroll",
    to: "/payroll/registration",
    icon: UserPlus,
    keywords: ["enrol", "enroll", "register employee", "add to payroll"],
  },
  {
    id: "payroll-register",
    label: "Payroll Register",
    group: "Payroll",
    to: "/payroll/register",
    icon: Receipt,
    keywords: ["run payroll", "calculate", "salary register"],
  },
  {
    id: "payroll-payslips",
    label: "Payslips",
    group: "Payroll",
    to: "/payroll/payslips",
    icon: ReceiptText,
    keywords: ["payslip", "salary slip", "pay slip"],
  },
  {
    id: "payroll-history",
    label: "Payroll History",
    group: "Payroll",
    to: "/payroll/history",
    icon: History,
    keywords: ["past runs", "previous payroll", "archive"],
  },
  {
    id: "payroll-period",
    label: "Payroll Period",
    group: "Payroll",
    to: "/payroll/period",
    icon: CalendarClock,
    keywords: ["pay period", "cut-off", "month", "open period", "close period"],
  },

  /* Settings (AdminRoute pages) */
  {
    id: "settings-departments",
    label: "Departments",
    group: "Settings",
    to: "/departments",
    icon: Users,
    keywords: ["department", "division", "unit"],
    adminOnly: true,
  },
  {
    id: "settings-banks",
    label: "Banks",
    group: "Settings",
    to: "/settings/banking/banks",
    icon: Building2,
    keywords: ["bank", "bank branch", "banking"],
    adminOnly: true,
  },
  {
    id: "settings-employment-types",
    label: "Employment Types",
    group: "Settings",
    to: "/settings/company/employment-types",
    icon: UsersRound,
    keywords: ["contract", "permanent", "casual", "employment type"],
    adminOnly: true,
  },
  {
    id: "settings-leave-types",
    label: "Leave Types",
    group: "Settings",
    to: "/settings/payroll/leave-types",
    icon: CalendarClock,
    keywords: ["annual leave", "sick leave", "leave entitlement"],
    adminOnly: true,
  },
  {
    id: "settings-loan-types",
    label: "Loan Types",
    group: "Settings",
    to: "/settings/payroll/loan-types",
    icon: HandCoins,
    keywords: ["loan"],
    adminOnly: true,
  },
  {
    id: "settings-advance-types",
    label: "Advance Types",
    group: "Settings",
    to: "/settings/payroll/advance-types",
    icon: CreditCardIcon,
    keywords: ["advance", "salary advance"],
    adminOnly: true,
  },

  /* Dashboard tools (opened as modals on the dashboard) */
  tool("cost-centers", "Cost Centers", Building2, ["cost center", "cost centre", "analysis"], false),
  tool("gl-accounts", "GL Accounts", Settings2, ["general ledger", "ledger", "chart of accounts"], false),
  tool("account-allocation", "Account Allocation", Wallet, ["allocation", "cost allocation"], false),
  tool("leave-workspace", "Leave Operations", CalendarClock, [
    "leave",
    "leave application",
    "approve leave",
    "leave calendar",
    "outstanding leave",
  ], false),
  tool("payroll-config", "Payroll Configuration", Settings2, ["payroll settings", "payroll config"], false),
  tool("global-increment", "Global Increment", TrendingUp, ["salary increase", "raise", "increment all"], false),
  tool("individual-increment", "Individual Increment", TrendingUp, ["raise one employee", "increment employee"], false),
  tool("pension-receipts", "Pension Receipts", ShieldCheck, ["pension", "nssf", "psssf", "zssf", "receipt"], false),
  tool("payslip-broadcast", "Payslip Broadcast", FileSpreadsheet, ["send payslips", "email payslip", "broadcast"], false),
  tool("payment-variables", "Payment Variables", Banknote, ["allowance variables", "payment variables"], true),
  tool("deduction-variables", "Deduction Variables", Banknote, ["deduction variables", "bills", "deductions"], true),
  tool("time-config", "Time Configurations", Clock, ["working hours", "work days", "holidays", "time settings"], true),
  tool("terminal-benefits", "Terminal Benefits", UserMinus, ["termination benefits", "gratuity", "severance"], true),
  tool("company-config", "Company Configurations", Building2, ["company settings", "company info", "company details"], true),
  tool("company-bank-accounts", "Company Bank Accounts", Building2, ["bank account", "company account"], true),
  tool("payment-methods", "Payment Methods", CreditCardIcon, ["pay method", "bank transfer", "cash", "mobile money"], true),
  tool("income-tax", "Income Tax Parameters", ShieldAlert, ["paye", "tax bands", "tax", "tax rates"], true),
  tool("system-users", "System Users", Users, ["users", "accounts", "roles", "access", "permissions", "login"], true),
  tool("approving-managers", "Approving Managers", ShieldCheck, ["approvers", "approval", "authorize"], true),
];

/* ------------------------------------------------------------------ */
/* Matching                                                            */
/* ------------------------------------------------------------------ */

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchScore(text: string, token: string): number {
  if (!text) return 0;
  const t = normalize(text);
  if (t === token) return 100;
  if (t.startsWith(token)) return 80;
  if (t.split(/[\s/&(),.\\-]+/).some((word) => word.startsWith(token))) return 60;
  if (t.includes(token)) return 40;
  return 0;
}

function bestScore(texts: string[], token: string, weight = 1): number {
  return Math.max(0, ...texts.map((text) => matchScore(text, token) * weight));
}

/**
 * Every query token must match at least one field. Primary fields (labels) count
 * fully; secondary fields (keywords, department, job title) count 80%.
 * Returns null when the item does not match.
 */
function scoreFields(
  primary: string[],
  secondary: string[],
  tokens: string[],
): number | null {
  let total = 0;
  for (const token of tokens) {
    const score = Math.max(
      bestScore(primary, token),
      bestScore(secondary, token, 0.8),
    );
    if (score === 0) return null;
    total += score;
  }
  return total / tokens.length;
}

function isEntryVisible(entry: NavEntry, user: User | null | undefined): boolean {
  if (!user || user.status !== "Active") return false;
  return entry.adminOnly ? isSystemAdmin(user) : true;
}

function toResult(entry: NavEntry): SearchResult {
  return {
    id: entry.id,
    label: entry.label,
    group: entry.group,
    to: entry.to,
    icon: entry.icon,
  };
}

function employeeResult(employee: Employee): SearchResult {
  return {
    id: `emp-${employee.employeeNumber}`,
    label: `${employee.name} ${employee.surname}`.trim(),
    sublabel: [employee.employeeNumber, employee.department, employee.jobTitle]
      .filter(Boolean)
      .join(" · "),
    group: "Employees",
    // EmployeesPage reads ?q= and pre-fills its search box
    to: `/employees?q=${encodeURIComponent(employee.employeeNumber)}`,
    icon: UsersRound,
  };
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/**
 * Returns navigation results for the query, already filtered for the user's
 * role and grouped in display order. An empty query returns the page list.
 */
export function searchNavigation(
  query: string,
  user: User | null | undefined,
  employees: Employee[],
): SearchResult[] {
  const visibleEntries = ENTRIES.filter((entry) => isEntryVisible(entry, user));
  const tokens = normalize(query).split(/\s+/).filter(Boolean);

  if (tokens.length === 0) {
    return visibleEntries.filter((e) => e.group === "Pages").map(toResult);
  }

  const scored: Array<{ result: SearchResult; score: number }> = [];

  for (const entry of visibleEntries) {
    const score = scoreFields([entry.label], entry.keywords ?? [], tokens);
    if (score !== null) scored.push({ result: toResult(entry), score });
  }

  if (user && user.status === "Active") {
    for (const employee of employees) {
      const score = scoreFields(
        [`${employee.name} ${employee.surname}`, employee.employeeNumber],
        [employee.department ?? "", employee.jobTitle ?? ""],
        tokens,
      );
      if (score !== null) scored.push({ result: employeeResult(employee), score });
    }
  }

  scored.sort(
    (a, b) => b.score - a.score || a.result.label.localeCompare(b.result.label),
  );

  // Cap each group so one category cannot push the others off screen
  const counts = new Map<SearchGroup, number>();
  const limited = scored
    .filter(({ result }) => {
      const used = counts.get(result.group) ?? 0;
      counts.set(result.group, used + 1);
      return used < PER_GROUP_LIMIT;
    })
    .map(({ result }) => result);

  return GROUP_ORDER.flatMap((group) =>
    limited.filter((result) => result.group === group),
  );
}
