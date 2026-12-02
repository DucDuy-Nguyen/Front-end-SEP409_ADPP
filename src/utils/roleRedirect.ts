import { ROLES } from "./constants";
import type { RoleType, User } from "../types";

export type WorkspaceType = "Debater" | "Organizer" | "Admin";

/**
 * Resolves the post-authentication dashboard path from a verified Backend role.
 * Never reads client-selected registration choices or localStorage flags alone.
 */
export function getDefaultDashboardPath(role?: string | null): string {
  const normalized = String(role || "").trim().toLowerCase();
  if (
    normalized === "administrator" ||
    normalized === "admin" ||
    normalized === ROLES.ADMIN.toLowerCase()
  ) {
    return "/admin/dashboard";
  }
  if (
    normalized === "organizer" ||
    normalized === "educator" ||
    normalized === "lecturer" ||
    normalized === ROLES.ORGANIZER.toLowerCase()
  ) {
    return "/organizer/dashboard";
  }
  return "/debater/dashboard";
}

/**
 * Derives authorized workspaces strictly from verified Backend roles.
 */
export function getAvailableWorkspaces(user?: User | null): WorkspaceType[] {
  if (!user) return [];
  const rawRoles = [
    ...(user.roles || []),
    ...(user.role ? [String(user.role)] : []),
  ].map((r) => r.toLowerCase());

  const workspaces: WorkspaceType[] = [];
  if (rawRoles.some((r) => r === "member" || r === "debater" || r === "learner")) {
    workspaces.push("Debater");
  }
  if (rawRoles.some((r) => r === "lecturer" || r === "organizer" || r === "educator")) {
    workspaces.push("Organizer");
  }
  if (rawRoles.some((r) => r === "admin" || r === "administrator")) {
    workspaces.push("Admin");
  }
  return workspaces;
}

/**
 * Resolves the active workspace from the current route path, constrained to authorized roles.
 */
export function resolveActiveWorkspace(
  pathname: string,
  user?: User | null,
  fallbackRole?: RoleType | null
): WorkspaceType {
  const available = getAvailableWorkspaces(user);
  if (pathname.startsWith("/admin") && available.includes("Admin")) return "Admin";
  if (pathname.startsWith("/organizer") && available.includes("Organizer")) return "Organizer";
  if (pathname.startsWith("/debater") && available.includes("Debater")) return "Debater";

  if (fallbackRole === ROLES.ADMIN) return "Admin";
  if (fallbackRole === ROLES.ORGANIZER) return "Organizer";
  return "Debater";
}
