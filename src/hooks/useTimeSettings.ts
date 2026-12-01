import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./useAuth";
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

export function useTimeSettings() {
  const { user } = useAuth();
  const companyId = user?.companyId ?? null;

  const [settings, setSettings] = useState<TimeSettings>(DEFAULT_TIME_SETTINGS);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loading = Boolean(companyId) && loadedCompanyId !== companyId;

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
    return () => {
      cancelled = true;
    };
  }, [companyId]);

  const saveSettings = useCallback(
    async (next: TimeSettings) => {
      if (!companyId) throw new Error("No active company selected.");
      const saved = await upsertTimeSettings(companyId, next);
      setSettings(saved);
    },
    [companyId],
  );

  return {
    settings: companyId ? settings : DEFAULT_TIME_SETTINGS,
    loading,
    error,
    saveSettings,
  };
}