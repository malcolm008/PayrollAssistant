import { useEffect, useState } from "react";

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

export type PayFrequency = "monthly" | "fortnight" | "weekly";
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

const STORAGE_KEY = "payroll_time_settings";

export function timeToMinutes(time: string) {
    const match = /^(\d{2}):(\d{2})$/.exec(time);

    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

const isDayOfMonth = (value: number) => Number.isInteger(value) && value >= 1 && value <= 31;

const isMonth = (value: number) => Number.isInteger(value) && value >= 1 && value <= 12;

export function validateTimeSettings(s: TimeSettings): string | null {
    if (s.workingDays.length === 0) return "Choose al least one working day.";

    const start = timeToMinutes(s.workStart);
    const end = timeToMinutes(s.workEnd);

    if (start === null || end === null ) {
        return "Enter the day's start and end times.";
    }

    if (end <= start) return "The working day must end after it starts.";

    if (!Number.isFinite(s.lunchBreakMinutes) || s.lunchBreakMinutes < 0 || s.lunchBreakMinutes >= end - start ) {
        return "The break must be shorter than the working day.";
    }

    if (!Number.isFinite(s.standardHoursPerDay) || s.standardHoursPerDay <= 0 || s.standardHoursPerDay > 24) {
        return "Standard hours per day must be above 0 and at most 24.";
    }

    if (!Number.isFinite(s.lateGraceMinutes) || s.lateGraceMinutes < 0) {
        return "The late grace period can't be negative.";
    }

    if (!Number.isFinite(s.halfDayBelowHours) || s.halfDayBelowHours <= 0 || s.halfDayBelowHours > s.standardHoursPerDay) {
        return "The half-day limit must be above 0 and no more than the standard bours.";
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
            return "The monthlt overtime limit can't be negative.";
        }
    }

    if (s.payFrequency === "monthly") {
        if (!isDayOfMonth(s.payDay) || !isDayOfMonth(s.cutOffDay)) {
            return "Pay day and cut-off day must be whole numbers from 1 to 31.";
        }
    }

    if (s.daysBasis === "fixed" && (!Number.isFinite(s.fixedDaysPerMonth) || s.fixedDaysPerMonth < 1 || s.fixedDaysPerMonth > 31)) {
        return "Days per month bust be between 1 and 31.";
    }

    if (!isMonth(s.financialYearStartMonth) || !isMonth(s.leaveYearStartMonth)) {
        return "Every public holiday seeds a name and a date.";
    }

    if ( s.shifts.some((shift) => !shift.name.trim() || timeToMinutes(shift.start) === null || timeToMinutes(shift.end) === null )) {
        return "Every shift needs a name, a start time and an end time.";
    }

    return null;
}

function load(): TimeSettings {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (!saved) return DEFAULT_TIME_SETTINGS;

        return { ...DEFAULT_TIME_SETTINGS, ...JSON.parse(saved) };
    } catch {
        return DEFAULT_TIME_SETTINGS;
    }
}

export function useTimeSettings() {
    const [settings, setSettings] = useState<TimeSettings>(load);

    useEffect(() => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    }, [settings]);

    const saveSettings = (next: TimeSettings) => {
        const problem = validateTimeSettings(next);

        if (problem) throw new Error(problem);

        setSettings(next);
    };

    return { settings, saveSettings };
}