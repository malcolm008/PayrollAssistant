import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Globe,
  Loader2,
  RotateCcw,
  Undo2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { defaultBands } from "../../data/taxBand";
import { useAuth } from "../../hooks/useAuth";
import { usePayrollPeriod } from "../../hooks/usePayrollPeriod";
import {
  fetchIncomeTaxBands,
  resolveTaxBandsForPeriod,
  saveIncomeTaxBands,
} from "../../services/incomeTax";
import type { IncomeTaxBandRecord, TaxBand } from "../../types/taxBand";
import { ModalShell } from "../ui/ModalShell";

const BAND_COUNT = 13;
const GLOBAL_SCOPE = "global";

const padBands = (bands: TaxBand[]): TaxBand[] =>
  Array.from({ length: BAND_COUNT }, (_, index) => {
    const existing = bands[index];
    return existing
      ? { ...existing, category: index + 1 }
      : {
          category: index + 1,
          min: 0,
          max: 0,
          percent: 0,
          addAmount: 0,
        };
  });

const isActive = (band: TaxBand) =>
  band.min > 0 || band.max > 0 || band.percent > 0 || band.addAmount > 0;

const formatNumber = (value: number, decimals: number) =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);

function NumberCell({
  value,
  decimals,
  invalid,
  disabled,
  onChange,
}: {
  value: number;
  decimals: number;
  invalid?: boolean;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");

  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      value={focused ? draft : formatNumber(value, decimals)}
      onFocus={(event) => {
        setDraft(value === 0 ? "" : String(value));
        setFocused(true);
        event.target.select();
      }}
      onBlur={() => setFocused(false)}
      onChange={(event) => {
        const raw = event.target.value.replace(/,/g, "");

        if (raw !== "" && !/^\d*\.?\d*$/.test(raw)) return;

        setDraft(raw);
        const parsed = parseFloat(raw);
        onChange(Number.isNaN(parsed) ? 0 : parsed);
      }}
      className={`h-9 w-full rounded-lg border bg-[var(--color-bg)] px-3 text-right text-xs tabular-nums text-[var(--color-text)] outline-none transition-colors focus:border-[var(--color-brand)] disabled:cursor-not-allowed disabled:opacity-60 ${
        invalid
          ? "border-[var(--color-danger)]/60"
          : "border-[var(--color-border-strong)]"
      }`}
    />
  );
}

interface IncomeTaxParametersModalProps {
  onClose: () => void;
}

export function IncomeTaxParametersModal({
  onClose,
}: IncomeTaxParametersModalProps) {
  const { user } = useAuth();
  const companyId = user?.companyId ?? "";
  const { periods, activePeriod } = usePayrollPeriod();

  const [allRecords, setAllRecords] = useState<IncomeTaxBandRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [scope, setScope] = useState<string>(GLOBAL_SCOPE);
  const [bands, setBands] = useState<TaxBand[]>(() => padBands(defaultBands));
  const [baseline, setBaseline] = useState<TaxBand[]>(() =>
    padBands(defaultBands),
  );

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const applyScopeBands = useCallback(
    (records: IncomeTaxBandRecord[], targetScope: string) => {
      const periodId = targetScope === GLOBAL_SCOPE ? null : targetScope;
      const resolved = resolveTaxBandsForPeriod(records, periodId);
      const padded = padBands(resolved.bands);
      setBands(padded);
      setBaseline(padded);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!companyId) {
        setLoadError("No active company selected.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError(null);

      try {
        const records = await fetchIncomeTaxBands(companyId);
        if (cancelled) return;

        setAllRecords(records);

        const activeHasOverride = Boolean(
          activePeriod &&
            records.some((row) => row.payrollPeriodId === activePeriod.id),
        );
        const initialScope =
          activeHasOverride && activePeriod ? activePeriod.id : GLOBAL_SCOPE;

        setScope(initialScope);
        applyScopeBands(records, initialScope);
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Failed to load income tax parameters.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [companyId, activePeriod, refreshKey, applyScopeBands]);

  const periodOverrideIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of allRecords) {
      if (row.payrollPeriodId) ids.add(row.payrollPeriodId);
    }
    return ids;
  }, [allRecords]);

  const hasSavedGeneral = useMemo(
    () => allRecords.some((row) => row.payrollPeriodId === null),
    [allRecords],
  );

  const selectedPeriod = useMemo(
    () =>
      scope === GLOBAL_SCOPE
        ? null
        : (periods.find((p) => p.id === scope) ?? null),
    [scope, periods],
  );

  const hasSelectedPeriodOverride = Boolean(
    selectedPeriod && periodOverrideIds.has(selectedPeriod.id),
  );

  const isLocked = selectedPeriod?.status === "Locked";

  const dirty = JSON.stringify(bands) !== JSON.stringify(baseline);

  const handleScopeChange = (nextScope: string) => {
    if (
      dirty &&
      !window.confirm("Discard unsaved changes before switching scope?")
    ) {
      return;
    }
    setScope(nextScope);
    applyScopeBands(allRecords, nextScope);
    setSaveError(null);
    setSavedMessage(null);
  };

  const updateBand = (
    index: number,
    field: keyof Omit<TaxBand, "category">,
    value: number,
  ) => {
    setBands((current) =>
      current.map((band, i) =>
        i === index ? { ...band, [field]: value } : band,
      ),
    );
    setSavedMessage(null);
    setSaveError(null);
  };

  const { errors, warnings } = useMemo(() => {
    const errs: Record<number, string> = {};
    const warns: Record<number, string> = {};
    let previousActive: TaxBand | null = null;

    bands.forEach((band, index) => {
      if (!isActive(band)) return;

      if (band.max <= band.min) {
        errs[index] = "Maximum must be greater than minimum";
      } else if (band.percent < 0 || band.percent > 100) {
        errs[index] = "Percent must be between 0 and 100";
      } else if (previousActive && band.min !== previousActive.max) {
        warns[index] =
          `Minimum doesn't match band ${previousActive.category} maximum`;
      }

      previousActive = band;
    });

    return { errors: errs, warnings: warns };
  }, [bands]);

  const hasErrors = Object.keys(errors).length > 0;
  const issueEntries = [
    ...Object.entries(errors).map(([index, message]) => ({
      index: Number(index),
      message,
      level: "error" as const,
    })),
    ...Object.entries(warnings).map(([index, message]) => ({
      index: Number(index),
      message,
      level: "warning" as const,
    })),
  ].sort((a, b) => a.index - b.index);

  const activeBandsToSave = bands.filter(isActive);
  const activeCount = activeBandsToSave.length;

  const canSave =
    !saving &&
    !isLocked &&
    !hasErrors &&
    activeCount > 0 &&
    (dirty ||
      (scope === GLOBAL_SCOPE && !hasSavedGeneral) ||
      (scope !== GLOBAL_SCOPE && !hasSelectedPeriodOverride));

  const handleSave = async () => {
    if (!canSave) return;
    const periodId = scope === GLOBAL_SCOPE ? null : scope;

    setSaving(true);
    setSaveError(null);
    setSavedMessage(null);

    try {
      const savedRows = await saveIncomeTaxBands(periodId, activeBandsToSave);

      const nextRecords = [
        ...allRecords.filter((row) => row.payrollPeriodId !== periodId),
        ...savedRows,
      ];
      setAllRecords(nextRecords);

      const padded = padBands(
        savedRows.map((row) => ({
          category: row.category,
          min: row.min,
          max: row.max,
          percent: row.percent,
          addAmount: row.addAmount,
        })),
      );
      setBands(padded);
      setBaseline(padded);
      setSavedMessage(
        selectedPeriod
          ? `Saved custom parameters for ${selectedPeriod.name}.`
          : "Saved general parameters for all payroll periods.",
      );
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "Failed to save income tax parameters.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRevertToGeneral = async () => {
    if (!selectedPeriod || saving || isLocked) return;
    if (
      !window.confirm(
        `Remove custom tax parameters for ${selectedPeriod.name} and revert to the General schedule?`,
      )
    ) {
      return;
    }

    setSaving(true);
    setSaveError(null);
    setSavedMessage(null);

    try {
      await saveIncomeTaxBands(selectedPeriod.id, []);
      const nextRecords = allRecords.filter(
        (row) => row.payrollPeriodId !== selectedPeriod.id,
      );
      setAllRecords(nextRecords);
      applyScopeBands(nextRecords, selectedPeriod.id);
      setSavedMessage(
        `${selectedPeriod.name} now inherits the General schedule.`,
      );
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : "Failed to revert period parameters.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLoadDefaults = () => {
    setBands(padBands(defaultBands));
    setSaveError(null);
    setSavedMessage(null);
  };

  const requestClose = () => {
    if (saving) return;
    if (dirty && !window.confirm("Discard your unsaved changes?")) return;
    onClose();
  };

  return (
    <ModalShell
      title="Income Tax Parameters"
      onClose={requestClose}
      maxWidth="max-w-3xl"
    >
      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2
            size={24}
            className="animate-spin text-[var(--color-text-muted)]"
          />
        </div>
      )}

      {!loading && loadError && (
        <div className="space-y-4 py-10 text-center">
          <AlertCircle
            size={24}
            className="mx-auto text-[var(--color-danger)]"
          />
          <p className="text-sm text-[var(--color-text)]">{loadError}</p>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="rounded-lg border border-[var(--color-border-strong)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)]"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !loadError && (
        <div className="space-y-5">
          {/* Scope Selector */}
          <div className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                {scope === GLOBAL_SCOPE ? (
                  <Globe size={15} className="text-[var(--color-brand)]" />
                ) : (
                  <CalendarDays
                    size={15}
                    className="text-[var(--color-brand)]"
                  />
                )}
                <span className="text-xs font-semibold text-[var(--color-text)]">
                  Applies To
                </span>
              </div>

              <div className="relative sm:w-80">
                <select
                  value={scope}
                  onChange={(e) => handleScopeChange(e.target.value)}
                  disabled={saving}
                  className="h-9 w-full appearance-none rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 pr-8 text-xs font-medium text-[var(--color-text)] outline-none focus:border-[var(--color-brand)]"
                >
                  <option value={GLOBAL_SCOPE}>
                    All Payroll Periods (General
                    {hasSavedGeneral ? " · Saved" : ""})
                  </option>
                  {periods.map((period) => {
                    const flags: string[] = [];
                    if (activePeriod?.id === period.id) flags.push("Active");
                    if (periodOverrideIds.has(period.id)) {
                      flags.push("Custom");
                    }
                    if (period.status !== "Open") flags.push(period.status);
                    const suffix =
                      flags.length > 0 ? ` (${flags.join(" · ")})` : "";
                    return (
                      <option key={period.id} value={period.id}>
                        {period.name}
                        {suffix}
                      </option>
                    );
                  })}
                </select>
                <ChevronDown
                  size={14}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {scope === GLOBAL_SCOPE ? (
                  <>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        hasSavedGeneral
                          ? "bg-[var(--color-success)]/10 text-[var(--color-success)]"
                          : "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                      }`}
                    >
                      {hasSavedGeneral ? "General Schedule" : "Default Baseline"}
                    </span>
                    <span className="text-[var(--color-text-secondary)]">
                      Applies to all payroll periods unless a period defines a
                      custom override.
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                        hasSelectedPeriodOverride
                          ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                          : "bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)]"
                      }`}
                    >
                      {hasSelectedPeriodOverride
                        ? "Custom Period Override"
                        : "Inheriting General"}
                    </span>
                    <span className="text-[var(--color-text-secondary)]">
                      {hasSelectedPeriodOverride
                        ? `Applies specifically to ${selectedPeriod?.name}.`
                        : `Uses the General schedule until saved specifically for ${selectedPeriod?.name}.`}
                    </span>
                  </>
                )}
              </div>

              {selectedPeriod && hasSelectedPeriodOverride && !isLocked && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleRevertToGeneral}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text)] disabled:opacity-50"
                >
                  <Undo2 size={12} />
                  Revert to General
                </button>
              )}
            </div>
          </div>

          {isLocked && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/[0.06] px-4 py-3 text-xs text-[var(--color-warning)]">
              <AlertCircle size={15} className="shrink-0" />
              This payroll period is locked. Its income tax parameters are
              read-only.
            </div>
          )}

          {/* Band count + Load defaults */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[var(--color-text-muted)]">
              {activeCount} of {BAND_COUNT} bands in use
            </span>

            {!isLocked && (
              <button
                type="button"
                disabled={saving}
                onClick={handleLoadDefaults}
                className="text-xs font-medium text-[var(--color-brand)] hover:underline disabled:opacity-50"
              >
                Load Standard PAYE Defaults
              </button>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--color-border)]">
            <div className="min-w-[620px]">
              <div className="grid grid-cols-[44px_1fr_1fr_88px_1fr] gap-3 border-b border-[var(--color-border)] bg-[var(--color-bg)] px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--color-text-muted)]">
                <span>#</span>
                <span className="text-right">Minimum</span>
                <span className="text-right">Maximum</span>
                <span className="text-right">Percent</span>
                <span className="text-right">Add Amount</span>
              </div>

              <div className="max-h-[380px] overflow-y-auto">
                {bands.map((band, index) => {
                  const active = isActive(band);
                  const invalid = Boolean(errors[index]);

                  return (
                    <div
                      key={band.category}
                      className={`grid grid-cols-[44px_1fr_1fr_88px_1fr] items-center gap-3 border-b border-[var(--color-border)] px-4 py-2 last:border-b-0 ${
                        active ? "" : "opacity-60 focus-within:opacity-100"
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-md text-[10px] font-semibold ${
                          active
                            ? "bg-[var(--color-brand-soft)] text-[var(--color-brand)]"
                            : "bg-[var(--color-surface-hover)] text-[var(--color-text-muted)]"
                        }`}
                      >
                        {band.category}
                      </span>

                      <NumberCell
                        value={band.min}
                        decimals={2}
                        invalid={invalid}
                        disabled={isLocked || saving}
                        onChange={(v) => updateBand(index, "min", v)}
                      />
                      <NumberCell
                        value={band.max}
                        decimals={2}
                        invalid={invalid}
                        disabled={isLocked || saving}
                        onChange={(v) => updateBand(index, "max", v)}
                      />
                      <NumberCell
                        value={band.percent}
                        decimals={1}
                        invalid={
                          invalid && (band.percent < 0 || band.percent > 100)
                        }
                        disabled={isLocked || saving}
                        onChange={(v) => updateBand(index, "percent", v)}
                      />
                      <NumberCell
                        value={band.addAmount}
                        decimals={2}
                        disabled={isLocked || saving}
                        onChange={(v) => updateBand(index, "addAmount", v)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Validation */}
          {issueEntries.length > 0 && (
            <div
              className={`rounded-xl border p-4 ${
                hasErrors
                  ? "border-[var(--color-danger)]/30 bg-[var(--color-danger)]/[0.05]"
                  : "border-[var(--color-warning)]/30 bg-[var(--color-warning)]/[0.05]"
              }`}
            >
              <div className="flex gap-3">
                <AlertCircle
                  size={16}
                  className={`mt-0.5 shrink-0 ${
                    hasErrors
                      ? "text-[var(--color-danger)]"
                      : "text-[var(--color-warning)]"
                  }`}
                />

                <ul className="space-y-1 text-xs text-[var(--color-text-secondary)]">
                  {issueEntries.map((issue) => (
                    <li key={`${issue.level}-${issue.index}`}>
                      <span className="font-semibold text-[var(--color-text)]">
                        Band {bands[issue.index].category}:
                      </span>{" "}
                      {issue.message}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {saveError && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger)]/[0.05] px-4 py-3 text-xs text-[var(--color-danger)]">
              <AlertCircle size={15} className="shrink-0" />
              {saveError}
            </div>
          )}

          {savedMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/[0.06] px-4 py-3 text-xs text-[var(--color-success)]">
              <CheckCircle2 size={15} className="shrink-0" />
              {savedMessage}
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-[var(--color-border)] pt-5">
            <button
              type="button"
              onClick={() => {
                setBands(baseline);
                setSaveError(null);
                setSavedMessage(null);
              }}
              disabled={!dirty || saving}
              className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text)] disabled:opacity-40 disabled:hover:text-[var(--color-text-muted)]"
            >
              <RotateCcw size={13} />
              Reset
            </button>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={requestClose}
                disabled={saving}
                className="rounded-lg border border-[var(--color-border-strong)] px-4 py-2 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:opacity-40"
              >
                Close
              </button>

              {!isLocked && (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!canSave}
                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-brand)] px-4 py-2 text-xs font-semibold text-[var(--color-bg)] transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  {saving && <Loader2 size={13} className="animate-spin" />}
                  {selectedPeriod
                    ? `Save for ${selectedPeriod.name}`
                    : "Save General Parameters"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </ModalShell>
  );
}
