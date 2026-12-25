import { useState, type ReactNode } from "react";

import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import {
    ActiveCheckbox,
    Field,
    FormError,
    ModalShell,
    inputClass,
} from "../ui/RecordModal";
import {
    DEFAULT_TIME_SETTINGS,
    timeToMinutes,
    useTimeSettings,
    type DaysBasis,
    type Holiday,
    type PayFrequency,
    type Shift,
    type TimeSettings,
} from "../../hooks/useTimeSettings";

const SECTIONS = [
    { id: "week", label: "Working week" },
    { id: "attendance", label: "Attendance rules" },
    { id: "overtime", label: "Overtime" },
    { id: "pay", label: "Pay period" },
    { id: "holidays", label: "Public holidays" },
    { id: "shifts", label: "Shifts" },
    { id: "regional", label: "Regional" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

const WEEK = [
    { day: 1, short: "Mon", long: "Monday" },
    { day: 2, short: "Tue", long: "Tuesday" },
    { day: 3, short: "Wed", long: "Wednesday" },
    { day: 4, short: "Thu", long: "Thursday" },
    { day: 5, short: "Fri", long: "Friday" },
    { day: 6, short: "Sat", long: "Saturday" },
    { day: 0, short: "Sun", long: "Sunday" },
];

const MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

const TIME_ZONES = [
    { value: "Africa/Dar_es_Salaam", label: "Dar es Salaam (UTC+3)" },
    { value: "Africa/Nairobi", label: "Nairobi (UTC+3)" },
    { value: "Africa/Kampala", label: "Kampala (UTC+3)" },
    { value: "Africa/Johannesburg", label: "Johannesburg (UTC+2)" },
    { value: "UTC", label: "UTC" },
];

const monthOptions = MONTHS.map((month, index) => ({
    value: String(index + 1),
    label: month,
}));

const weekdayOptions = WEEK.map((item) => ({
    value: String(item.day),
    label: item.long,
}));

interface TimeSettingsModalProps {
    onClose: () => void;
}

export function TimeSettingsModal({ onClose }: TimeSettingsModalProps) {
    const { settings, loading, error: loadError, saveSettings } = useTimeSettings();

    if (loading) {
        return (
            <ModalShell title="Time settings" onClose={onClose} maxWidth="max-w-4xl">
                <div className="py-16 text-center text-sm text-[var(--color-text-secondary)]">
                    Loading…
                </div>
            </ModalShell>
        );
    }

    if (loadError) {
        return (
            <ModalShell title="Time settings" onClose={onClose} maxWidth="max-w-4xl">
                <div className="py-16 text-center">
                    <FormError message={loadError} />
                </div>
            </ModalShell>
        );
    }

    return (
        <TimeSettingsEditor
            settings={settings}
            onSave={saveSettings}
            onClose={onClose}
        />
    );
}

function TimeSettingsEditor({
    settings,
    onSave,
    onClose,
}: {
    settings: TimeSettings;
    onSave: (next: TimeSettings) => Promise<void>;
    onClose: () => void;
}) {
    const [draft, setDraft] = useState<TimeSettings>(settings);
    const [section, setSection] = useState<SectionId>("week");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [saved, setSaved] = useState(false);

    const dirty = JSON.stringify(draft) !== JSON.stringify(settings);

    const set = <K extends keyof TimeSettings>(key: K, value: TimeSettings[K]) => {
        setDraft((current) => ({ ...current, [key]: value }));
        setSaved(false);
        setError("");
    };

    const save = async () => {
        if (saving) return;
        setSaving(true);
        setError("");

        try {
            await onSave(draft);
            setSaved(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong.");
        } finally {
            setSaving(false);
        }
    };

    const restoreDefaults = () => {
        const confirmed = window.confirm(
            "Restore every setting to its starting value? This also clears the public holidays and shifts you have added.",
        );

        if (!confirmed) return;

        setDraft(DEFAULT_TIME_SETTINGS);
        setSaved(false);
        setError("");
    };

    const requestClose = () => {
        if (saving) return;
        if (dirty && !window.confirm("Discard your unsaved changes?")) return;

        onClose();
    };

    return (
        <ModalShell title="Time settings" onClose={requestClose} maxWidth="max-w-4xl">
        <div className="grid gap-8 lg:grid-cols-[11rem_minmax(0,1fr)]">
            {/* Sections */}
            <nav
            aria-label="Time settings sections"
            className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible"
            >
            {SECTIONS.map((item) => {
                const isActive = item.id === section;

                return (
                <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    aria-current={isActive ? "true" : undefined}
                    className={`whitespace-nowrap rounded-[4px] px-3 py-2 text-left text-sm transition-colors ${
                    isActive
                        ? "bg-[var(--color-surface-hover)] font-medium text-[var(--color-text)]"
                        : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)]"
                    }`}
                >
                    {item.label}
                </button>
                );
            })}
            </nav>

            {/* Section content */}
            <div className="min-w-0">
            {section === "week" && <WorkingWeek draft={draft} set={set} />}
            {section === "attendance" && <AttendanceRules draft={draft} set={set} />}
            {section === "overtime" && <Overtime draft={draft} set={set} />}
            {section === "pay" && <PayPeriod draft={draft} set={set} />}

            {section === "holidays" && (
                <HolidayEditor
                holidays={draft.holidays}
                onChange={(holidays) => set("holidays", holidays)}
                />
            )}

            {section === "shifts" && (
                <ShiftEditor
                shifts={draft.shifts}
                onChange={(shifts) => set("shifts", shifts)}
                />
            )}

            {section === "regional" && <Regional draft={draft} set={set} />}
            </div>
        </div>

        {/* Save bar stays in view while the section scrolls */}
        <div className="sticky bottom-0 -mx-6 -mb-6 mt-8 border-t border-[var(--color-border)] bg-[var(--color-surface-raised)] px-6 py-4">
            {error && (
            <div className="mb-3">
                <FormError message={error} />
            </div>
            )}

            <div className="flex items-center justify-between gap-4">
            <button
                type="button"
                onClick={restoreDefaults}
                disabled={saving}
                className="text-xs text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-text)] disabled:opacity-50"
            >
                Restore defaults
            </button>

            <div className="flex items-center gap-3">
                <span className="text-xs text-[var(--color-text-muted)]">
                {dirty ? "Unsaved changes" : saved ? "Saved" : ""}
                </span>

                <Button type="button" variant="ghost" onClick={requestClose} disabled={saving}>
                Close
                </Button>

                <Button type="button" onClick={save} loading={saving} disabled={!dirty || saving}>
                Save settings
                </Button>
            </div>
            </div>
        </div>
        </ModalShell>
    );
}

type SectionProps = {
    draft: TimeSettings;
    set: <K extends keyof TimeSettings>(key: K, value: TimeSettings[K]) => void;
};

function WorkingWeek({ draft, set }: SectionProps) {
    const toggleDay = (day: number) =>
        set(
        "workingDays",
        draft.workingDays.includes(day)
            ? draft.workingDays.filter((item) => item !== day)
            : [...draft.workingDays, day],
        );

    const start = timeToMinutes(draft.workStart);
    const end = timeToMinutes(draft.workEnd);

    const scheduledHours =
        start !== null && end !== null && Number.isFinite(draft.lunchBreakMinutes)
        ? (end - start - draft.lunchBreakMinutes) / 60
        : null;

    const weekHours = draft.workingDays.length * draft.standardHoursPerDay;

    return (
        <SectionBlock title="Working week">
        <div>
            <p className="mb-2 text-xs font-medium text-[var(--color-text-secondary)]">
            Working days
            </p>

            <div className="flex flex-wrap gap-2">
            {WEEK.map((item) => {
                const isOn = draft.workingDays.includes(item.day);

                return (
                <button
                    key={item.day}
                    type="button"
                    aria-pressed={isOn}
                    onClick={() => toggleDay(item.day)}
                    className={`h-9 w-12 rounded-[4px] border text-sm transition-colors ${
                    isOn
                        ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)] font-medium text-[var(--color-text)]"
                        : "border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]"
                    }`}
                >
                    {item.short}
                </button>
                );
            })}
            </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Working day starts">
            <Input
                type="time"
                value={draft.workStart}
                onChange={(event) => set("workStart", event.target.value)}
            />
            </Field>

            <Field label="Working day ends">
            <Input
                type="time"
                value={draft.workEnd}
                onChange={(event) => set("workEnd", event.target.value)}
            />
            </Field>

            <NumberField
            label="Unpaid break"
            suffix="minutes"
            value={draft.lunchBreakMinutes}
            onChange={(value) => set("lunchBreakMinutes", value)}
            />

            <NumberField
            label="Standard hours per day"
            suffix="hours"
            step={0.5}
            value={draft.standardHoursPerDay}
            onChange={(value) => set("standardHoursPerDay", value)}
            />
        </div>

        <p className="text-xs leading-5 text-[var(--color-text-muted)]">
            {scheduledHours !== null && scheduledHours > 0 && (
            <>
                Start to end, minus the break, is {scheduledHours.toFixed(1)} hours.{" "}
                {Math.abs(scheduledHours - draft.standardHoursPerDay) > 0.01 &&
                "That differs from the standard hours per day. "}
            </>
            )}
            Standard week: {draft.workingDays.length}{" "}
            {draft.workingDays.length === 1 ? "day" : "days"},{" "}
            {Number.isFinite(weekHours) ? weekHours : 0} hours.
        </p>
        </SectionBlock>
    );
}

function AttendanceRules({ draft, set }: SectionProps) {
    return (
        <SectionBlock title="Attendance rules">
        <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
            label="Late grace period"
            suffix="minutes"
            hint="Arriving within this time after report-time isn't marked late."
            value={draft.lateGraceMinutes}
            onChange={(value) => set("lateGraceMinutes", value)}
            />

            <NumberField
            label="Half day when worked less than"
            suffix="hours"
            step={0.5}
            hint="Counted as a half day below this many hours."
            value={draft.halfDayBelowHours}
            onChange={(value) => set("halfDayBelowHours", value)}
            />

            <SelectField
            label="Round check-in and check-out times"
            value={String(draft.roundingMinutes)}
            onChange={(value) => set("roundingMinutes", Number(value))}
            options={[
                { value: "0", label: "Don't round" },
                { value: "5", label: "To the nearest 5 minutes" },
                { value: "10", label: "To the nearest 10 minutes" },
                { value: "15", label: "To the nearest 15 minutes" },
                { value: "30", label: "To the nearest 30 minutes" },
            ]}
            />

            <Field
            label="Automatic check-out time"
            hint="Used when someone forgets to check out. Leave empty to turn off."
            >
            <div className="flex gap-2">
                <Input
                type="time"
                value={draft.autoCheckOutTime}
                onChange={(event) => set("autoCheckOutTime", event.target.value)}
                />

                {draft.autoCheckOutTime && (
                <Button
                    type="button"
                    variant="ghost"
                    onClick={() => set("autoCheckOutTime", "")}
                >
                    Clear
                </Button>
                )}
            </div>
            </Field>
        </div>
        </SectionBlock>
    );
}

function Overtime({ draft, set }: SectionProps) {
    return (
        <SectionBlock title="Overtime">
        <ActiveCheckbox
            checked={draft.overtimeEnabled}
            onChange={(checked) => set("overtimeEnabled", checked)}
            label="Pay overtime"
            hint="When off, hours beyond the standard day aren't paid as overtime."
        />

        {draft.overtimeEnabled && (
            <>
            <div className="grid gap-4 sm:grid-cols-2">
                <NumberField
                label="Overtime starts after"
                suffix="hours a day"
                step={0.5}
                value={draft.overtimeAfterHours}
                onChange={(value) => set("overtimeAfterHours", value)}
                />

                <NumberField
                label="Monthly overtime limit"
                suffix="hours"
                hint="0 means no limit."
                value={draft.overtimeMonthlyCapHours}
                onChange={(value) => set("overtimeMonthlyCapHours", value)}
                />
            </div>

            <div>
                <p className="mb-3 text-sm font-semibold text-[var(--color-text)]">
                Rates
                </p>

                <div className="grid gap-4 sm:grid-cols-3">
                <NumberField
                    label="Working days"
                    suffix="×"
                    step={0.25}
                    min={1}
                    value={draft.overtimeRateWorkday}
                    onChange={(value) => set("overtimeRateWorkday", value)}
                />

                <NumberField
                    label="Rest days"
                    suffix="×"
                    step={0.25}
                    min={1}
                    value={draft.overtimeRateRestDay}
                    onChange={(value) => set("overtimeRateRestDay", value)}
                />

                <NumberField
                    label="Public holidays"
                    suffix="×"
                    step={0.25}
                    min={1}
                    value={draft.overtimeRateHoliday}
                    onChange={(value) => set("overtimeRateHoliday", value)}
                />
                </div>

                <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                Each rate multiplies the normal hourly rate.
                </p>
            </div>
            </>
        )}
        </SectionBlock>
    );
}

function PayPeriod({ draft, set }: SectionProps) {
    return (
        <SectionBlock title="Pay period">
        <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
            label="Employees are paid"
            value={draft.payFrequency}
            onChange={(value) => set("payFrequency", value as PayFrequency)}
            options={[
                { value: "monthly", label: "Monthly" },
                { value: "fortnightly", label: "Every two weeks" },
                { value: "weekly", label: "Weekly" },
            ]}
            />

            {draft.payFrequency === "monthly" ? (
            <>
                <NumberField
                label="Pay day"
                suffix="of the month"
                min={1}
                max={31}
                value={draft.payDay}
                onChange={(value) => set("payDay", value)}
                />

                <NumberField
                label="Cut-off day"
                suffix="of the month"
                min={1}
                max={31}
                hint="Attendance and changes after this day go into the next period."
                value={draft.cutOffDay}
                onChange={(value) => set("cutOffDay", value)}
                />
            </>
            ) : (
            <SelectField
                label="Pay day"
                value={String(draft.payWeekday)}
                onChange={(value) => set("payWeekday", Number(value))}
                options={weekdayOptions}
            />
            )}
        </div>

        <div className="border-t border-[var(--color-border)] pt-6">
            <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
                label="Daily rate is worked out from"
                value={draft.daysBasis}
                onChange={(value) => set("daysBasis", value as DaysBasis)}
                options={[
                { value: "calendar", label: "Calendar days in the month" },
                { value: "working", label: "Working days in the month" },
                { value: "fixed", label: "A fixed number of days" },
                ]}
            />

            {draft.daysBasis === "fixed" && (
                <NumberField
                label="Days per month"
                suffix="days"
                min={1}
                max={31}
                value={draft.fixedDaysPerMonth}
                onChange={(value) => set("fixedDaysPerMonth", value)}
                />
            )}
            </div>
        </div>

        <div className="border-t border-[var(--color-border)] pt-6">
            <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
                label="Financial year starts in"
                value={String(draft.financialYearStartMonth)}
                onChange={(value) => set("financialYearStartMonth", Number(value))}
                options={monthOptions}
            />

            <SelectField
                label="Leave year starts in"
                value={String(draft.leaveYearStartMonth)}
                onChange={(value) => set("leaveYearStartMonth", Number(value))}
                options={monthOptions}
            />
            </div>
        </div>
        </SectionBlock>
    );
}

function Regional({ draft, set }: SectionProps) {
    return (
        <SectionBlock title="Regional">
        <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
            label="Time zone"
            value={draft.timeZone}
            onChange={(value) => set("timeZone", value)}
            options={TIME_ZONES}
            />

            <SelectField
            label="Week starts on"
            value={String(draft.weekStartsOn)}
            onChange={(value) => set("weekStartsOn", Number(value))}
            options={[
                { value: "1", label: "Monday" },
                { value: "0", label: "Sunday" },
                { value: "6", label: "Saturday" },
            ]}
            />
        </div>

        <ActiveCheckbox
            checked={draft.use24HourClock}
            onChange={(checked) => set("use24HourClock", checked)}
            label="Show times on a 24-hour clock"
            hint="For example 17:00 instead of 5:00 PM."
        />
        </SectionBlock>
    );
}

function HolidayEditor({
    holidays,
    onChange,
}: {
    holidays: Holiday[];
    onChange: (holidays: Holiday[]) => void;
}) {
    const [name, setName] = useState("");
    const [date, setDate] = useState("");
    const [repeats, setRepeats] = useState(true);
    const [error, setError] = useState("");

    const add = () => {
        const cleanName = name.trim();

        if (!cleanName || !date) {
        setError("Enter a name and a date.");
        return;
        }

        if (
        holidays.some(
            (holiday) =>
            holiday.date === date &&
            holiday.name.toLowerCase() === cleanName.toLowerCase(),
        )
        ) {
        setError("That holiday is already listed.");
        return;
        }

        onChange([
        ...holidays,
        {
            id: crypto.randomUUID(),
            name: cleanName,
            date,
            repeatsYearly: repeats,
        },
        ]);

        setName("");
        setDate("");
        setError("");
    };

    const sorted = [...holidays].sort((a, b) => a.date.localeCompare(b.date));

    const formatDate = (holiday: Holiday) =>
        new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        ...(holiday.repeatsYearly ? {} : { year: "numeric" }),
        }).format(new Date(`${holiday.date}T00:00:00`));

    return (
        <SectionBlock title="Public holidays">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
            <Field label="Holiday name">
            <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Independence Day"
            />
            </Field>

            <Field label="Date">
            <Input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
            />
            </Field>
        </div>

        <ActiveCheckbox
            checked={repeats}
            onChange={setRepeats}
            label="Repeats every year"
            hint="Turn off for a one-off holiday on this exact date."
        />

        <div className="flex items-center gap-4">
            <Button type="button" variant="secondary" onClick={add}>
            Add holiday
            </Button>

            {error && (
            <p className="text-xs text-[var(--color-danger)]">{error}</p>
            )}
        </div>

        {sorted.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">
            No public holidays added yet.
            </p>
        ) : (
            <ul className="divide-y divide-[var(--color-border)]">
            {sorted.map((holiday) => (
                <li key={holiday.id} className="flex items-center gap-4 py-2.5">
                <span className="w-24 shrink-0 text-sm tabular-nums text-[var(--color-text-secondary)]">
                    {formatDate(holiday)}
                </span>

                <span className="min-w-0 flex-1 truncate text-sm text-[var(--color-text)]">
                    {holiday.name}
                    {holiday.repeatsYearly && (
                    <span className="ml-2 text-xs text-[var(--color-text-muted)]">
                        every year
                    </span>
                    )}
                </span>

                <button
                    type="button"
                    onClick={() =>
                    onChange(holidays.filter((item) => item.id !== holiday.id))
                    }
                    aria-label={`Remove ${holiday.name}`}
                    className="text-xs text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-danger)]"
                >
                    Remove
                </button>
                </li>
            ))}
            </ul>
        )}
        </SectionBlock>
    );
}

function ShiftEditor({
    shifts,
    onChange,
}: {
    shifts: Shift[];
    onChange: (shifts: Shift[]) => void;
}) {
    const [name, setName] = useState("");
    const [start, setStart] = useState("08:00");
    const [end, setEnd] = useState("17:00");
    const [error, setError] = useState("");

    const add = () => {
        const cleanName = name.trim();

        if (!cleanName || !start || !end) {
        setError("Enter a name, a start time and an end time.");
        return;
        }

        if (shifts.some((shift) => shift.name.toLowerCase() === cleanName.toLowerCase())) {
        setError("A shift with that name already exists.");
        return;
        }

        onChange([
        ...shifts,
        { id: crypto.randomUUID(), name: cleanName, start, end },
        ]);

        setName("");
        setError("");
    };

    return (
        <SectionBlock title="Shifts">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem_9rem]">
            <Field label="Shift name">
            <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Night shift"
            />
            </Field>

            <Field label="Starts">
            <Input
                type="time"
                value={start}
                onChange={(event) => setStart(event.target.value)}
            />
            </Field>

            <Field label="Ends">
            <Input
                type="time"
                value={end}
                onChange={(event) => setEnd(event.target.value)}
            />
            </Field>
        </div>

        <div className="flex items-center gap-4">
            <Button type="button" variant="secondary" onClick={add}>
            Add shift
            </Button>

            {error && (
            <p className="text-xs text-[var(--color-danger)]">{error}</p>
            )}
        </div>

        {shifts.length === 0 ? (
            <p className="text-sm text-[var(--color-text-muted)]">
            No shifts added. Everyone follows the working day under Working week.
            </p>
        ) : (
            <ul className="divide-y divide-[var(--color-border)]">
            {shifts.map((shift) => {
                const from = timeToMinutes(shift.start);
                const to = timeToMinutes(shift.end);
                const endsNextDay = from !== null && to !== null && to <= from;

                return (
                <li key={shift.id} className="flex items-center gap-4 py-2.5">
                    <span className="min-w-0 flex-1 truncate text-sm text-[var(--color-text)]">
                    {shift.name}
                    </span>

                    <span className="text-sm tabular-nums text-[var(--color-text-secondary)]">
                    {shift.start} to {shift.end}
                    {endsNextDay && (
                        <span className="ml-2 text-xs text-[var(--color-text-muted)]">
                        ends next day
                        </span>
                    )}
                    </span>

                    <button
                    type="button"
                    onClick={() =>
                        onChange(shifts.filter((item) => item.id !== shift.id))
                    }
                    aria-label={`Remove ${shift.name}`}
                    className="text-xs text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-danger)]"
                    >
                    Remove
                    </button>
                </li>
                );
            })}
            </ul>
        )}
        </SectionBlock>
    );
}

function SectionBlock({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    return (
        <section className="space-y-6">
        <h3 className="text-base font-semibold text-[var(--color-text)]">
            {title}
        </h3>

        {children}
        </section>
    );
}

function NumberField({
    label,
    value,
    onChange,
    suffix,
    hint,
    min = 0,
    max,
    step = 1,
}: {
    label: string;
    value: number;
    onChange: (value: number) => void;
    suffix?: string;
    hint?: string;
    min?: number;
    max?: number;
    step?: number;
}) {
    return (
        <Field label={label} hint={hint}>
        <div className="relative">
            <Input
            type="number"
            min={min}
            max={max}
            step={step}
            value={Number.isNaN(value) ? "" : value}
            onChange={(event) =>
                onChange(event.target.value === "" ? NaN : Number(event.target.value))
            }
            className={suffix ? "pr-24" : ""}
            />

            {suffix && (
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--color-text-muted)]">
                {suffix}
            </span>
            )}
        </div>
        </Field>
    );
}

function SelectField({
    label,
    value,
    onChange,
    options,
    hint,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: { value: string; label: string }[];
    hint?: string;
}) {
    return (
        <Field label={label} hint={hint}>
        <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className={inputClass}
        >
            {options.map((option) => (
            <option key={option.value} value={option.value}>
                {option.label}
            </option>
            ))}
        </select>
        </Field>
    );
}
