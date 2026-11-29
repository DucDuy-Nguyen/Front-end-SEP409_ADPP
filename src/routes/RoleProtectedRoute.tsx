import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { RoleType, User } from "../types";
import { ROLES } from "../utils/constants";
import Loading from "../components/common/Loading";

export interface RoleProtectedRouteProps {
  allowedRoles?: RoleType[];
  children?: React.ReactNode;
  /** Where a signed-in user without the role goes; defaults to the 403 page. */
  unauthorizedRedirect?: string;
}

/**
 * Validates if the authenticated user has at least one of the allowed roles.
 * Matches normalized roles (Administrator, Organizer, Debater) as well as
 * raw backend claims (Admin, Member, Organizer, Debater, etc.).
 */
export const checkUserHasRole = (user: User | null, allowedRoles?: RoleType[]): boolean => {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  if (!user) return false;

  const currentRole = String(user.role).toLowerCase();
  const userRolesList = (user.roles || []).map((r) => r.toLowerCase());

  return allowedRoles.some((roleItem) => {
    const target = String(roleItem).toLowerCase();

    // 1. Direct match
    if (currentRole === target || userRolesList.includes(target)) return true;

    // 2. Admin / Administrator checks
    if (target === "admin" || target === "administrator" || target === ROLES.ADMIN.toLowerCase()) {
      if (currentRole === "administrator" || currentRole === "admin") return true;
      if (userRolesList.includes("admin") || userRolesList.includes("administrator")) return true;
    }

    // 3. Debater / Learner / Member checks
    if (
      target === "debater" ||
      target === "learner" ||
      target === "member" ||
      target === ROLES.DEBATER.toLowerCase()
    ) {
      if (currentRole === "debater" || currentRole === "learner" || currentRole === "member") return true;
      if (
        userRolesList.includes("debater") ||
        userRolesList.includes("learner") ||
        userRolesList.includes("member")
      )
        return true;
    }

    // 4. Organizer / Educator / Lecturer checks
    if (
      target === "organizer" ||
      target === "educator" ||
      target === "lecturer" ||
      target === ROLES.ORGANIZER.toLowerCase()
    ) {
      if (currentRole === "organizer" || currentRole === "educator" || currentRole === "lecturer")
        return true;
      if (
        userRolesList.includes("organizer") ||
        userRolesList.includes("educator") ||
        userRolesList.includes("lecturer")
      )
        return true;
    }

    return false;
  });
};

/**
 * Role-Based Access Control Protected Route.
 * - Redirects unauthenticated users to /login with return state.
 * - Redirects authenticated users without required roles to /unauthorized (403 Forbidden).
 * - Renders children or Outlet if authorized.
 */
const RoleProtectedRoute: React.FC<RoleProtectedRouteProps> = ({ allowedRoles, children, unauthorizedRedirect }) => {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Loading fullScreen message="Đang xác thực quyền truy cập..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const isAuthorized = checkUserHasRole(user, allowedRoles);

  if (!isAuthorized) {
    return <Navigate to={unauthorizedRedirect ?? "/unauthorized"} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

export default RoleProtectedRoute;
