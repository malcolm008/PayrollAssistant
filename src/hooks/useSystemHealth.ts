import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

export type SystemHealthStatus = "checking" | "operational" | "degraded" | "offline";

export interface SystemHealthState {
  status: SystemHealthStatus;
  latencyMs: number | null;
  lastCheckedAt: Date | null;
  message: string;
}

const CHECK_INTERVAL_MS = 45_000;
const DEGRADED_LATENCY_MS = 2_500;
const TIMEOUT_MS = 8_000;

function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return (
    err.name === "AbortError" ||
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("load failed") ||
    msg.includes("timeout")
  );
}

async function probeSystemHealth(): Promise<SystemHealthState> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return {
      status: "offline",
      latencyMs: null,
      lastCheckedAt: new Date(),
      message: "System offline — no network connection",
    };
  }

  const started = performance.now();
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const { error } = await supabase
      .from("companies")
      .select("id", { head: true, count: "exact" })
      .limit(1)
      .abortSignal(controller.signal);

    const elapsed = Math.max(1, Math.round(performance.now() - started));

    if (error) {
      if (isNetworkFailure(new Error(error.message))) {
        return {
          status: "offline",
          latencyMs: null,
          lastCheckedAt: new Date(),
          message: "System offline — server unreachable",
        };
      }

      const isServerError =
        error.code?.startsWith("5") ||
        error.message.toLowerCase().includes("internal") ||
        error.message.toLowerCase().includes("unavailable");

      return {
        status: isServerError ? "degraded" : "operational",
        latencyMs: elapsed,
        lastCheckedAt: new Date(),
        message: isServerError
          ? `Degraded connection (${elapsed}ms)`
          : `System operational · ${elapsed}ms`,
      };
    }

    if (elapsed > DEGRADED_LATENCY_MS) {
      return {
        status: "degraded",
        latencyMs: elapsed,
        lastCheckedAt: new Date(),
        message: `Slow connection · ${elapsed}ms`,
      };
    }

    return {
      status: "operational",
      latencyMs: elapsed,
      lastCheckedAt: new Date(),
      message: `System operational · ${elapsed}ms`,
    };
  } catch (err) {
    return {
      status: isNetworkFailure(err) ? "offline" : "degraded",
      latencyMs: null,
      lastCheckedAt: new Date(),
      message: isNetworkFailure(err)
        ? "System offline — cannot reach server"
        : "Degraded connection",
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export function useSystemHealth() {
  const [health, setHealth] = useState<SystemHealthState>(() => {
    const online = typeof navigator !== "undefined" ? navigator.onLine : true;
    return {
      status: online ? "checking" : "offline",
      latencyMs: null,
      lastCheckedAt: null,
      message: online ? "Checking system status..." : "System offline",
    };
  });

  const refresh = useCallback(async () => {
    const next = await probeSystemHealth();
    setHealth(next);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const runCheck = () => {
      void probeSystemHealth().then((next) => {
        if (!cancelled) {
          setHealth(next);
        }
      });
    };

    runCheck();

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        runCheck();
      }
    }, CHECK_INTERVAL_MS);

    const handleOnline = () => {
      runCheck();
    };

    const handleOffline = () => {
      setHealth({
        status: "offline",
        latencyMs: null,
        lastCheckedAt: new Date(),
        message: "System offline — no network connection",
      });
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        runCheck();
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  return {
    ...health,
    refresh,
  };
}
