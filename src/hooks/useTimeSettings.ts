import { useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "./useAuth";
import { PayrollPeriodContext } from "../context/PayrollPeriodContext";
import { buildMonthlyPeriodDraft } from "../types/payrollPeriod";
import {
  DEFAULT_TIME_SETTINGS,
  fetchTimeSettings,
  timeToMinutes,
  upsertTimeSettings,
  validateTimeSettings,
  type DaysBasis,
  type Holiday,
  type PayFrequency,
  type Shift,
  type TimeSettings,
} from "../services/timeSettings";

export {
  DEFAULT_TIME_SETTINGS,
  timeToMinutes,
  validateTimeSettings,
  type DaysBasis,
  type Holiday,
  type PayFrequency,
  type Shift,
  type TimeSettings,
};

const TIME_SETTINGS_UPDATED_EVENT = "payroll:time-settings-updated";

export function useTimeSettings() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;
  const periodContext = useContext(PayrollPeriodContext);

  const [settings, setSettings] = useState<TimeSettings>(DEFAULT_TIME_SETTINGS);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

  const refresh = useCallback(async (): Promise<TimeSettings> => {
    if (!companyId) return DEFAULT_TIME_SETTINGS;
    const fetched = await fetchTimeSettings(companyId);
    setSettings(fetched);
    setLoadedCompanyId(companyId);
    setError("");
    return fetched;
  }, [companyId]);

  useEffect(() => {
    if (!companyId) return;

    let cancelled = false;

    async function load() {
      try {
        const fetched = await fetchTimeSettings(companyId!);
        if (!cancelled) {
          setSettings(fetched);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load time settings.",
          );
        }
      } finally {
        if (!cancelled) setLoadedCompanyId(companyId);
      }
    }

    load();

    const handleUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{ companyId: string; settings: TimeSettings }>
      ).detail;
      if (detail?.companyId === companyId && detail.settings) {
        setSettings(detail.settings);
        setLoadedCompanyId(companyId);
        setError("");
      }
    };

    window.addEventListener(TIME_SETTINGS_UPDATED_EVENT, handleUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(TIME_SETTINGS_UPDATED_EVENT, handleUpdated);
    };
  }, [companyId]);

  const saveSettings = useCallback(
    async (next: TimeSettings) => {
      if (!companyId) throw new Error("No active company selected.");
      const saved = await upsertTimeSettings(companyId, next);
      setSettings(saved);
      window.dispatchEvent(
        new CustomEvent(TIME_SETTINGS_UPDATED_EVENT, {
          detail: { companyId, settings: saved },
        }),
      );

      // Keep any currently active Open payroll period aligned with the new Time Settings.
      const active = periodContext?.activePeriod;
      if (active && active.status === "Open" && periodContext) {
        const start = new Date(`${active.startDate}T00:00:00`);
        const expected = buildMonthlyPeriodDraft(
          start.getFullYear(),
          start.getMonth(),
          {
            payFrequency: saved.payFrequency,
            payDay: saved.payDay,
            cutOffDay: saved.cutOffDay,
          },
        );

        const changed =
          active.frequency !== expected.frequency ||
          active.paymentDate !== expected.paymentDate ||
          active.inputCutoffDate !== expected.inputCutoffDate;

        if (changed) {
          await periodContext.syncActivePeriodDates({
            frequency: expected.frequency,
            paymentDate: expected.paymentDate,
            inputCutoffDate: expected.inputCutoffDate,
          });
        }
      }
    },
    [companyId, periodContext],
  );

  return {
    settings: companyId ? settings : DEFAULT_TIME_SETTINGS,
    loading,
    error,
    refresh,
    saveSettings,
  };
}