export const HELP_SITE_BASE_URL =
  import.meta.env.VITE_HELP_SITE_URL?.trim() ||
  "https://help.payrollassistant.com";

export const SUPPORT_CONTACT = {
  email:
    import.meta.env.VITE_SUPPORT_EMAIL?.trim() ||
    "support@mecs.co.tz",
  phone: import.meta.env.VITE_SUPPORT_PHONE?.trim() || "+255 700 000 000",
  hours: "Mon - Fri, 08:00 - 17:30 EAT",
};

export interface HelpTopicLink {
  id: string;
  title: string;
  summary: string;
  path: string;
}

export const HELP_TOPICS: HelpTopicLink[] = [
  {
    id: "getting-started",
    title: "Workspace Setup & Permissions",
    summary:
      "Configure company details, approving managers, departments, and payment variables.",
    path: "/getting-started",
  },
  {
    id: "payroll-engine",
    title: "Payroll Input, Registration & PAYE",
    summary:
      "Understand employee payroll inputs, tax bands, pension rules, and monthly runs.",
    path: "/payroll-processing",
  },
  {
    id: "leave-attendance",
    title: "Leave Calendar & RFID Attendance",
    summary:
      "Seed public holidays, approve leave applications, and connect RFID readers.",
    path: "/attendance-and-leave",
  },
  {
    id: "reports-compliance",
    title: "Statutory Schedules & Report Branding",
    summary:
      "Customize company logos, required signatory blocks, and export PDF/CSV reports.",
    path: "/reports-and-compliance",
  },
];

export function buildHelpUrl(path = ""): string {
  const base = HELP_SITE_BASE_URL.replace(/\/+$/, "");
  if (!path) return base;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}
