import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  applyPendingSwUpdate,
  clearDeferredInstallPrompt,
  detectPwaPlatform,
  getDeferredInstallPrompt,
  hasPendingSwUpdate,
  isRunningStandalone,
  subscribeInstallPrompt,
  subscribeSwUpdate,
} from "../lib/pwa";
import { PwaContext } from "./PwaContext";

export function PwaProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();

  const [canInstall, setCanInstall] = useState(
    () => getDeferredInstallPrompt() !== null,
  );
  const [isInstalled, setIsInstalled] = useState(() => isRunningStandalone());
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );
  const [updateAvailable, setUpdateAvailable] = useState(() =>
    hasPendingSwUpdate(),
  );
  const [platform] = useState(() => detectPwaPlatform());

  useEffect(() => {
    const syncPrompt = () => {
      setCanInstall(getDeferredInstallPrompt() !== null);
      setIsInstalled(isRunningStandalone());
    };

    const unsubPrompt = subscribeInstallPrompt(syncPrompt);
    const unsubUpdate = subscribeSwUpdate(() => {
      setUpdateAvailable(hasPendingSwUpdate());
    });

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const standaloneQuery = window.matchMedia("(display-mode: standalone)");
    const wcoQuery = window.matchMedia(
      "(display-mode: window-controls-overlay)",
    );
    const handleDisplayChange = () => setIsInstalled(isRunningStandalone());

    standaloneQuery.addEventListener("change", handleDisplayChange);
    wcoQuery.addEventListener("change", handleDisplayChange);

    return () => {
      unsubPrompt();
      unsubUpdate();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      standaloneQuery.removeEventListener("change", handleDisplayChange);
      wcoQuery.removeEventListener("change", handleDisplayChange);
    };
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    const handleMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; path?: string } | null;
      if (data?.type === "PWA_NAVIGATE" && typeof data.path === "string") {
        navigate(data.path);
      }
    };

    navigator.serviceWorker.addEventListener("message", handleMessage);
    return () => {
      navigator.serviceWorker.removeEventListener("message", handleMessage);
    };
  }, [navigate]);

  const promptInstall = useCallback(async (): Promise<
    "accepted" | "dismissed" | "unavailable"
  > => {
    const promptEvent = getDeferredInstallPrompt();
    if (!promptEvent) return "unavailable";

    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      clearDeferredInstallPrompt();
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
      }
      return choice.outcome;
    } catch {
      return "unavailable";
    }
  }, []);

  const applyUpdate = useCallback(() => {
    applyPendingSwUpdate();
  }, []);

  return (
    <PwaContext.Provider
      value={{
        canInstall,
        isInstalled,
        isOffline,
        platform,
        updateAvailable,
        promptInstall,
        applyUpdate,
      }}
    >
      {children}
    </PwaContext.Provider>
  );
}
