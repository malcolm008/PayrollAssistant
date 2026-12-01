import { supabase } from "../lib/supabase";

// ── Types & Defaults ─────────────────────────────────────────

export interface Holiday {
  id: string;
  name: string;
  date: string;
  repeatsYearly: boolean;
}

export interface Shift {
  id: string;
  name: string;
  start: string;
  end: string;
}

export type PayFrequency = "monthly" | "fortnightly" | "weekly";
export type DaysBasis = "calendar" | "working" | "fixed";

export interface TimeSettings {
  workingDays: number[];
  workStart: string;
  workEnd: string;
  lunchBreakMinutes: number;
  standardHoursPerDay: number;

  lateGraceMinutes: number;
  halfDayBelowHours: number;
  roundingMinutes: number;
  autoCheckOutTime: string;

  overtimeEnabled: boolean;
  overtimeAfterHours: number;
  overtimeRateWorkday: number;
  overtimeRateRestDay: number;
  overtimeRateHoliday: number;
  overtimeMonthlyCapHours: number;

  payFrequency: PayFrequency;
  payDay: number;
  cutOffDay: number;
  payWeekday: number;
  daysBasis: DaysBasis;
  fixedDaysPerMonth: number;
  financialYearStartMonth: number;
  leaveYearStartMonth: number;

  timeZone: string;
  weekStartsOn: number;
  use24HourClock: boolean;

  holidays: Holiday[];
  shifts: Shift[];
}

export const DEFAULT_TIME_SETTINGS: TimeSettings = {
  workingDays: [1, 2, 3, 4, 5],
  workStart: "08:00",
  workEnd: "17:00",
  lunchBreakMinutes: 60,
  standardHoursPerDay: 8,

  lateGraceMinutes: 15,
  halfDayBelowHours: 5,
  roundingMinutes: 0,
  autoCheckOutTime: "",

  overtimeEnabled: true,
  overtimeAfterHours: 8,
  overtimeRateWorkday: 1.5,
  overtimeRateRestDay: 1.5,
  overtimeRateHoliday: 2,
  overtimeMonthlyCapHours: 0,

  payFrequency: "monthly",
  payDay: 25,
  cutOffDay: 20,
  payWeekday: 5,
  daysBasis: "calendar",
  fixedDaysPerMonth: 26,
  financialYearStartMonth: 1,
  leaveYearStartMonth: 1,

  timeZone: "Africa/Dar_es_Salaam",
  weekStartsOn: 1,
  use24HourClock: true,

  holidays: [],
  shifts: [],
};

// ── Validation ───────────────────────────────────────────────

export function timeToMinutes(time: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

const isDayOfMonth = (value: number) =>
  Number.isInteger(value) && value >= 1 && value <= 31;

const isMonth = (value: number) =>
  Number.isInteger(value) && value >= 1 && value <= 12;

export function validateTimeSettings(s: TimeSettings): string | null {
  if (s.workingDays.length === 0) return "Choose at least one working day.";

  const start = timeToMinutes(s.workStart);
  const end = timeToMinutes(s.workEnd);

  if (start === null || end === null) {
    return "Enter the day's start and end times.";
  }

  if (end <= start) return "The working day must end after it starts.";

  if (
    !Number.isFinite(s.lunchBreakMinutes) ||
    s.lunchBreakMinutes < 0 ||
    s.lunchBreakMinutes >= end - start
  ) {
    return "The break must be shorter than the working day.";
  }

  if (
    !Number.isFinite(s.standardHoursPerDay) ||
    s.standardHoursPerDay <= 0 ||
    s.standardHoursPerDay > 24
  ) {
    return "Standard hours per day must be above 0 and at most 24.";
  }

  if (!Number.isFinite(s.lateGraceMinutes) || s.lateGraceMinutes < 0) {
    return "The late grace period can't be negative.";
  }

  if (
    !Number.isFinite(s.halfDayBelowHours) ||
    s.halfDayBelowHours <= 0 ||
    s.halfDayBelowHours > s.standardHoursPerDay
  ) {
    return "The half-day limit must be above 0 and no more than the standard hours.";
  }

  if (s.autoCheckOutTime && timeToMinutes(s.autoCheckOutTime) === null) {
    return "Enter a valid automatic check-out time, or leave it empty.";
  }

  if (s.overtimeEnabled) {
    if (!Number.isFinite(s.overtimeAfterHours) || s.overtimeAfterHours < 0) {
      return "Overtime must start after zero or more hours.";
    }

    const rates = [
      s.overtimeRateWorkday,
      s.overtimeRateRestDay,
      s.overtimeRateHoliday,
    ];

    if (rates.some((rate) => !Number.isFinite(rate) || rate < 1)) {
      return "Overtime rates can't be below 1.";
    }

    if (!Number.isFinite(s.overtimeMonthlyCapHours) || s.overtimeMonthlyCapHours < 0) {
      return "The monthly overtime limit can't be negative.";
    }
  }

  if (s.payFrequency === "monthly") {
    if (!isDayOfMonth(s.payDay) || !isDayOfMonth(s.cutOffDay)) {
      return "Pay day and cut-off day must be whole numbers from 1 to 31.";
    }
  }

  if (
    s.daysBasis === "fixed" &&
    (!Number.isFinite(s.fixedDaysPerMonth) ||
      s.fixedDaysPerMonth < 1 ||
      s.fixedDaysPerMonth > 31)
  ) {
    return "Days per month must be between 1 and 31.";
  }

  if (!isMonth(s.financialYearStartMonth) || !isMonth(s.leaveYearStartMonth)) {
    return "Financial and leave year start months must be between 1 and 12.";
  }

  if (
    s.holidays.some((holiday) => !holiday.name.trim() || !holiday.date)
  ) {
    return "Every public holiday needs a name and a date.";
  }

  if (
    s.shifts.some(
      (shift) =>
        !shift.name.trim() ||
        timeToMinutes(shift.start) === null ||
        timeToMinutes(shift.end) === null,
    )
  ) {
    return "Every shift needs a name, a start time and an end time.";
  }

  return null;
}

// ── Supabase Mapper & Queries ────────────────────────────────

interface TimeSettingsRow {
  working_days: number[];
  work_start: string;
  work_end: string;
  lunch_break_minutes: number;
  standard_hours_per_day: number | string;
  late_grace_minutes: number;
  half_day_below_hours: number | string;
  rounding_minutes: number;
  auto_check_out_time: string;
  overtime_enabled: boolean;
  overtime_after_hours: number | string;
  overtime_rate_workday: number | string;
  overtime_rate_rest_day: number | string;
  overtime_rate_holiday: number | string;
  overtime_monthly_cap_hours: number | string;
  pay_frequency: PayFrequency;
  pay_day: number;
  cut_off_day: number;
  pay_weekday: number;
  days_basis: DaysBasis;
  fixed_days_per_month: number;
  financial_year_start_month: number;
  leave_year_start_month: number;
  time_zone: string;
  week_starts_on: number;
  use_24_hour_clock: boolean;
  holidays: Holiday[] | null;
  shifts: Shift[] | null;
}

const COLUMNS = [
  "working_days",
  "work_start",
  "work_end",
  "lunch_break_minutes",
  "standard_hours_per_day",
  "late_grace_minutes",
  "half_day_below_hours",
  "rounding_minutes",
  "auto_check_out_time",
  "overtime_enabled",
  "overtime_after_hours",
  "overtime_rate_workday",
  "overtime_rate_rest_day",
  "overtime_rate_holiday",
  "overtime_monthly_cap_hours",
  "pay_frequency",
  "pay_day",
  "cut_off_day",
  "pay_weekday",
  "days_basis",
  "fixed_days_per_month",
  "financial_year_start_month",
  "leave_year_start_month",
  "time_zone",
  "week_starts_on",
  "use_24_hour_clock",
  "holidays",
  "shifts",
].join(", ");

const mapRow = (row: TimeSettingsRow): TimeSettings => ({
  workingDays:             Array.isArray(row.working_days) ? row.working_days : DEFAULT_TIME_SETTINGS.workingDays,
  workStart:               row.work_start,
  workEnd:                 row.work_end,
  lunchBreakMinutes:       Number(row.lunch_break_minutes),
  standardHoursPerDay:     Number(row.standard_hours_per_day),
  lateGraceMinutes:        Number(row.late_grace_minutes),
  halfDayBelowHours:       Number(row.half_day_below_hours),
  roundingMinutes:         Number(row.rounding_minutes),
  autoCheckOutTime:        row.auto_check_out_time ?? "",
  overtimeEnabled:         row.overtime_enabled,
  overtimeAfterHours:      Number(row.overtime_after_hours),
  overtimeRateWorkday:     Number(row.overtime_rate_workday),
  overtimeRateRestDay:     Number(row.overtime_rate_rest_day),
  overtimeRateHoliday:     Number(row.overtime_rate_holiday),
  overtimeMonthlyCapHours: Number(row.overtime_monthly_cap_hours),
  payFrequency:            row.pay_frequency,
  payDay:                  Number(row.pay_day),
  cutOffDay:               Number(row.cut_off_day),
  payWeekday:              Number(row.pay_weekday),
  daysBasis:               row.days_basis,
  fixedDaysPerMonth:       Number(row.fixed_days_per_month),
  financialYearStartMonth: Number(row.financial_year_start_month),
  leaveYearStartMonth:     Number(row.leave_year_start_month),
  timeZone:                row.time_zone,
  weekStartsOn:            Number(row.week_starts_on),
  use24HourClock:          row.use_24_hour_clock,
  holidays:                Array.isArray(row.holidays) ? row.holidays : [],
  shifts:                  Array.isArray(row.shifts) ? row.shifts : [],
});

export async function fetchTimeSettings(companyId: string): Promise<TimeSettings> {
  const { data, error } = await supabase
    .from("time_settings")
    .select(COLUMNS)
    .eq("company_id", companyId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return DEFAULT_TIME_SETTINGS;
  return mapRow(data as unknown as TimeSettingsRow);
}

export async function upsertTimeSettings(
  companyId: string,
  settings: TimeSettings,
): Promise<TimeSettings> {
  const problem = validateTimeSettings(settings);
  if (problem) throw new Error(problem);

  const payload = {
    company_id:                 companyId,
    working_days:               settings.workingDays,
    work_start:                 settings.workStart,
    work_end:                   settings.workEnd,
    lunch_break_minutes:        settings.lunchBreakMinutes,
    standard_hours_per_day:     settings.standardHoursPerDay,
    late_grace_minutes:         settings.lateGraceMinutes,
    half_day_below_hours:       settings.halfDayBelowHours,
    rounding_minutes:           settings.roundingMinutes,
    auto_check_out_time:        settings.autoCheckOutTime,
    overtime_enabled:           settings.overtimeEnabled,
    overtime_after_hours:       settings.overtimeAfterHours,
    overtime_rate_workday:      settings.overtimeRateWorkday,
    overtime_rate_rest_day:     settings.overtimeRateRestDay,
    overtime_rate_holiday:      settings.overtimeRateHoliday,
    overtime_monthly_cap_hours: settings.overtimeMonthlyCapHours,
    pay_frequency:              settings.payFrequency,
    pay_day:                    settings.payDay,
    cut_off_day:                settings.cutOffDay,
    pay_weekday:                settings.payWeekday,
    days_basis:                 settings.daysBasis,
    fixed_days_per_month:       settings.fixedDaysPerMonth,
    financial_year_start_month: settings.financialYearStartMonth,
    leave_year_start_month:     settings.leaveYearStartMonth,
    time_zone:                  settings.timeZone,
    week_starts_on:             settings.weekStartsOn,
    use_24_hour_clock:          settings.use24HourClock,
    holidays:                   settings.holidays,
    shifts:                     settings.shifts,
    updated_at:                 new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("time_settings")
    .upsert(payload, { onConflict: "company_id" })
    .select(COLUMNS)
    .single();

  if (error) throw new Error(error.message);
  return mapRow(data as unknown as TimeSettingsRow);
}
