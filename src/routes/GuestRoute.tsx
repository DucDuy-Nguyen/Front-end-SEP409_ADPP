import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { ROLES } from "../utils/constants";
import { getDefaultDashboardPath } from "../utils/roleRedirect";
import Loading from "../components/common/Loading";

export interface GuestRouteProps {
  children?: React.ReactNode;
}

/**
 * GuestRoute prevents authenticated users from accessing guest-only pages
 * like /login, /register, /forgot-password.
 * If user is already authenticated, redirects them to their respective dashboard.
 */
const GuestRoute: React.FC<GuestRouteProps> = ({ children }) => {
  const { isAuthenticated, user, role, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Loading fullScreen message="Đang kiểm tra phiên đăng nhập..." />;
  }

  const isOrganizerGoogleFlow =
    typeof sessionStorage !== "undefined" &&
    sessionStorage.getItem("adpp_org_google_flow") === "1";

  const needsOrganizerOnboarding =
    isAuthenticated &&
    location.pathname === "/register/organizer" &&
    (isOrganizerGoogleFlow ||
      (role === ROLES.ORGANIZER &&
        (!user?.phoneNumber ||
          !user?.organizationType ||
          (user.organizationType !== "Individual" && !user?.organizationName))));

  if (isAuthenticated && !needsOrganizerOnboarding) {
    return <Navigate to={getDefaultDashboardPath(role)} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

export default GuestRoute;
