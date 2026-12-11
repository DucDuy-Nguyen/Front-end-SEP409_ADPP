import React from "react";
import { Routes, Route, Navigate, useSearchParams } from "react-router-dom";
import PublicLayout from "../components/layout/PublicLayout";
import DashboardLayout from "../components/layout/DashboardLayout";
import AdminLayout from "../components/layout/AdminLayout";
import RoleProtectedRoute from "./RoleProtectedRoute";
import GuestRoute from "./GuestRoute";
import { ROLES } from "../utils/constants";
import { useAuth } from "../hooks/useAuth";

// Public pages
import Home from "../pages/public/Home/Home";
import Login from "../pages/public/Login/Login";
import Register from "../pages/public/Register/Register";
import RegisterRoleSelect from "../pages/public/Register/RegisterRoleSelect";
import ForgotPassword from "../pages/public/ForgotPassword/ForgotPassword";
import ResetPassword from "../pages/public/ResetPassword/ResetPassword";
import JudgeSetup from "../pages/public/JudgeSetup/JudgeSetup";
import VerifyOtp from "../pages/public/VerifyOtp/VerifyOtp";
import NotFound from "../pages/public/NotFound/NotFound";
import Unauthorized from "../pages/public/Unauthorized/Unauthorized";

// Child portals
import DebaterRoutes from "./DebaterRoutes";
import OrganizerRoutes from "./OrganizerRoutes";
import JudgeRoutes from "./JudgeRoutes";

// Admin pages & Reusable Profile/Settings
import AdminDashboard from "../pages/admin/Dashboard/Dashboard";
import UserManagement from "../pages/admin/UserManagement/UserManagement";
import RoleManagement from "../pages/admin/RoleManagement/RoleManagement";
import AdminTopicManagement from "../pages/admin/TopicManagement/TopicManagement";
import PaymentManagement from "../pages/admin/PaymentManagement/PaymentManagement";
import DebateManagement from "../pages/admin/DebateManagement/DebateManagement";
import ReportManagement from "../pages/admin/ReportManagement/ReportManagement";
import AdminEventManagement from "../pages/admin/EventManagement/EventManagement";
import AdminCompetitionManagement from "../pages/admin/CompetitionManagement/CompetitionManagement";
import AdminCompetitionDetail from "../pages/admin/CompetitionManagement/AdminCompetitionDetail";
import AdminCompetitionReviews from "../pages/admin/CompetitionReviews/AdminCompetitionReviews";
import AdminCompetitionReviewDetail from "../pages/admin/CompetitionReviews/AdminCompetitionReviewDetail";
import TermsPage from "../pages/public/Terms/TermsPage";
import VerifyCertificatePage from "../pages/public/VerifyCertificate/VerifyCertificatePage";
import AdminCertificateManagement from "../pages/admin/CertificateManagement/CertificateManagement";
import AdminOrganizerVerifications from "../pages/admin/OrganizerVerifications/AdminOrganizerVerifications";
import OrganizerTermsGate from "../components/terms/OrganizerTermsGate";
import SystemManagement from "../pages/admin/SystemManagement/SystemManagement";
import AuditMonitoring from "../pages/admin/AuditMonitoring/AuditMonitoring";
import KnowledgeBaseManagement from "../pages/shared/KnowledgeBase/KnowledgeBaseManagement";
import DebaterProfile from "../pages/debater/Profile/Profile";
import DebaterSettings from "../pages/debater/Settings/Settings";

/**
 * Smart redirect for /profile based on authenticated role.
 */
const ProfileRedirect: React.FC = () => {
  const { role } = useAuth();
  if (role === ROLES.ADMIN) return <Navigate to="/admin/profile" replace />;
  if (role === ROLES.ORGANIZER) return <Navigate to="/organizer/profile" replace />;
  return <Navigate to="/debater/profile" replace />;
};

/**
 * PayOS redirect handler: forwards user back to /debater/payments with query params intact.
 */
const PaymentReturnRedirect: React.FC<{ defaultRoute?: "success" | "cancel" }> = ({ defaultRoute }) => {
  const [searchParams] = useSearchParams();
  const { role } = useAuth();
  const savedWorkspace =
    typeof sessionStorage !== "undefined"
      ? sessionStorage.getItem("adpp_payos_return_workspace")
      : null;
  if (typeof sessionStorage !== "undefined" && savedWorkspace) {
    sessionStorage.removeItem("adpp_payos_return_workspace");
  }
  const paymentsPath =
    savedWorkspace === "organizer" || (!savedWorkspace && role === ROLES.ORGANIZER)
      ? "/organizer/payments"
      : "/debater/payments";
  const nextParams = new URLSearchParams(searchParams);
  if (defaultRoute === "cancel") {
    nextParams.set("cancel", "true");
    nextParams.set("payos_route", "cancel");
  } else if (defaultRoute === "success") {
    nextParams.set("payos_route", "success");
  }
  const query = nextParams.toString();
  return <Navigate to={`${paymentsPath}${query ? `?${query}` : ""}`} replace />;
};

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Direct /profile shortcut: protected, redirects to portal matching user role */}
      <Route
        path="/profile"
        element={
          <RoleProtectedRoute>
            <ProfileRedirect />
          </RoleProtectedRoute>
        }
      />

      {/* PayOS Return & Cancel redirects */}
      <Route path="/payment/success" element={<PaymentReturnRedirect defaultRoute="success" />} />
      <Route path="/payment/cancel" element={<PaymentReturnRedirect defaultRoute="cancel" />} />

      {/* Public Pages wrapped in PublicLayout */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/unauthorized" element={<Unauthorized />} />
        <Route path="/403" element={<Unauthorized />} />
        <Route path="/terms/:type" element={<TermsPage />} />
        <Route path="/verify-certificate" element={<VerifyCertificatePage />} />
        <Route path="/verify-certificate/:certificateCode" element={<VerifyCertificatePage />} />
        {/* A judge invited by email sets the password of the account created for them (no sign-in) */}
        <Route path="/judge-setup" element={<JudgeSetup />} />

        {/* Guest Only Routes (Redirects to role dashboard if already authenticated) */}
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<RegisterRoleSelect />} />
          <Route path="/register/debater" element={<Register accountType="Debater" />} />
          <Route path="/register/organizer" element={<Register accountType="Organizer" />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-otp" element={<VerifyOtp />} />
        </Route>
      </Route>

      {/* Protected Debater Portal (Debater & Admin can preview) */}
      <Route
        path="/debater/*"
        element={
          <RoleProtectedRoute allowedRoles={[ROLES.DEBATER, ROLES.ADMIN]} unauthorizedRedirect="/organizer/competitions">
            <DashboardLayout />
          </RoleProtectedRoute>
        }
      >
        <Route path="*" element={<DebaterRoutes />} />
      </Route>

      {/* Organizer Portal: any signed-in user (competition owners and judges);
          the Organizer-only pages check the role inside OrganizerRoutes */}
      <Route
        path="/organizer/*"
        element={
          <RoleProtectedRoute>
            <OrganizerTermsGate>
              <DashboardLayout />
            </OrganizerTermsGate>
          </RoleProtectedRoute>
        }
      >
        <Route path="*" element={<OrganizerRoutes />} />
      </Route>

      {/* The judge's own pages (judge-only accounts): their competitions, matches and bracket */}
      <Route
        path="/judge/*"
        element={
          <RoleProtectedRoute>
            <OrganizerTermsGate>
              <DashboardLayout />
            </OrganizerTermsGate>
          </RoleProtectedRoute>
        }
      >
        <Route path="*" element={<JudgeRoutes />} />
      </Route>

      {/* Protected Administrator Portal (Strictly Admin only: Debaters redirected to 403) */}
      <Route
        path="/admin"
        element={
          <RoleProtectedRoute allowedRoles={[ROLES.ADMIN]}>
            <AdminLayout />
          </RoleProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="users" element={<UserManagement />} />
        <Route path="roles" element={<RoleManagement />} />
        <Route path="topics" element={<AdminTopicManagement />} />
        <Route path="knowledge-base" element={<KnowledgeBaseManagement />} />
        <Route path="payments" element={<PaymentManagement />} />

        {/* Reusable Profile & Settings for Admin */}
        <Route path="profile" element={<DebaterProfile />} />
        <Route path="settings" element={<DebaterSettings />} />

        {/* Preserved routes (hidden from sidebar but accessible) */}
        <Route path="debates" element={<DebateManagement />} />
        <Route path="reports" element={<ReportManagement />} />
        <Route path="events" element={<AdminEventManagement />} />
        {/* Every competition: look, hide, block. The approval queue is its own page */}
        <Route path="competitions" element={<AdminCompetitionManagement />} />
        <Route path="competitions/:id" element={<AdminCompetitionDetail />} />
        <Route path="competition-reviews" element={<AdminCompetitionReviews />} />
        <Route path="competition-reviews/:id" element={<AdminCompetitionReviewDetail />} />
        <Route path="organizer-verifications" element={<AdminOrganizerVerifications />} />
        <Route path="certificates" element={<AdminCertificateManagement />} />
        <Route path="audit-monitoring" element={<AuditMonitoring />} />
        <Route path="system" element={<SystemManagement />} />

        <Route path="*" element={<Navigate to="dashboard" replace />} />
      </Route>

      {/* 404 Not Found Page */}
      <Route path="/404" element={<NotFound />} />
      <Route path="*" element={<Navigate to="/404" replace />} />
    </Routes>
  );
};

export default AppRoutes;
