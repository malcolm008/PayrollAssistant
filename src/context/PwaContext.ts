import { createContext } from "react";
import type { PwaPlatform } from "../lib/pwa";

export interface PwaContextValue {
  canInstall: boolean;
  isInstalled: boolean;
  isOffline: boolean;
  platform: PwaPlatform;
  updateAvailable: boolean;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;
  applyUpdate: () => void;
}

export const PwaContext = createContext<PwaContextValue | null>(null);
