import { accessFor } from "../data/roles";
import type { User } from "../types/authTypes";
import type { AccessLevel, ModuleId } from "../types/systemUser";

/** Returns true only for an active System Administrator. */
export function isSystemAdmin(user: User | null | undefined): boolean {
  return Boolean(user && user.status === "Active" && user.role === "administrator");
}

/** Returns the user's access level (0-3) for a given module based on their role. */
export function getModuleAccess(
  user: User | null | undefined,
  module: ModuleId,
): AccessLevel {
  if (!user || user.status !== "Active") return 0;
  return accessFor(user.role)[module] ?? 0;
}

/** Convenience helper for checking minimum access level on a module. */
export function hasModuleAccess(
  user: User | null | undefined,
  module: ModuleId,
  minLevel: AccessLevel = 1,
): boolean {
  return getModuleAccess(user, module) >= minLevel;
}
