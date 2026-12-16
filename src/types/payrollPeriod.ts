import type { PayFrequency } from "../services/timeSettings";

export type PayrollPeriodStatus = "Open" | "Closed" | "Locked";
export type PayrollPeriodFrequency = "Monthly" | "Fortnightly" | "Weekly";

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export interface PayrollPeriod {
  id: string;
  companyId: string;
  periodCode: string;
  name: string;
  frequency: PayrollPeriodFrequency;
  startDate: string;
  endDate: string;
  paymentDate: string;
  inputCutoffDate: string;
  status: PayrollPeriodStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayrollPeriodDraft {
  companyId: string;
  periodCode: string;
  name: string;
  frequency: PayrollPeriodFrequency;
  startDate: string;
  endDate: string;
  paymentDate: string;
  inputCutoffDate: string;
  notes: string;
}

const pad2 = (value: number) => String(value).padStart(2, "0");

export function formatLocalDate(year: number, month: number, day: number) {
  return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

export function toPeriodFrequency(payFrequency?: PayFrequency): PayrollPeriodFrequency {
  if (payFrequency === "fortnightly") return "Fortnightly";
  if (payFrequency === "weekly") return "Weekly";
  return "Monthly";
}

export function buildMonthlyPeriodDraft(
  year: number,
  month: number,
  options?: {
    payFrequency?: PayFrequency;
    payDay?: number;
    cutOffDay?: number;
    companyId?: string;
  },
): PayrollPeriodDraft {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startDate = formatLocalDate(year, month, 1);
  const endDate = formatLocalDate(year, month, daysInMonth);
  const frequency = toPeriodFrequency(options?.payFrequency);

  const clampDay = (day?: number) =>
    day && Number.isInteger(day) && day >= 1
      ? formatLocalDate(year, month, Math.min(day, daysInMonth))
      : endDate;

  return {
    companyId:       options?.companyId || "",
    periodCode:      `PER-${year}${pad2(month + 1)}`,
    name:            `${MONTHS[month]} ${year}`,
    frequency,
    startDate,
    endDate,
    paymentDate:     frequency === "Monthly" ? clampDay(options?.payDay) : endDate,
    inputCutoffDate: frequency === "Monthly" ? clampDay(options?.cutOffDay) : endDate,
    notes:           "",
  };
}
