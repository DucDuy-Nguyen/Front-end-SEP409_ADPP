import React, { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import { useAuth } from "../../hooks/useAuth";
import { persistActiveWorkspace, resolveActiveWorkspace } from "../../utils/roleRedirect";
import DashboardHeader from "./DashboardHeader";
import CompetitionStartedToast from "../competition/common/CompetitionStartedToast";
import NotificationToaster from "../notifications/NotificationToaster";
import { NotificationProvider } from "../../context/NotificationContext";
import { useNotificationCreated } from "../../hooks/useNotificationCreated";
import organizerVerificationApi from "../../api/organizerVerificationApi";

// v2: everyone starts with the labelled sidebar again (the old icon-only choice is not carried over)
const COLLAPSED_KEY = "adpp_sidebar_collapsed_v2";

const DashboardLayout: React.FC = () => {
  const location = useLocation();
  const { user, role, setUser } = useAuth();
  const isDebateRoom = /^\/debater\/debate\/[^/]+$/.test(location.pathname);

  // Realtime sync of Organizer Tier 1 / Tier 2 verification status across every Organizer page
  useNotificationCreated((n) => {
    if (!user || !n.type.toUpperCase().includes("VERIFICATION")) return;
    const isOrganizerAccount =
      role === "Organizer" ||
      user.role === "Organizer" ||
      user.roles?.some((r) => r.toLowerCase() === "organizer");
    if (!isOrganizerAccount) return;
    organizerVerificationApi
      .getMine()
      .then((res) => {
        if (!res?.success || !res.data) return;
        const nextStatus = String(res.data.verificationStatus ?? "");
        const nextCanJudge = Boolean(res.data.canJudgeMatches);
        if (user.organizerVerificationStatus !== nextStatus || Boolean(user.canJudgeMatches) !== nextCanJudge) {
          setUser({
            ...user,
            organizerVerificationStatus: nextStatus,
            organizerVerifiedAt: res.data.verifiedAt ?? user.organizerVerifiedAt,
            canJudgeMatches: nextCanJudge,
          });
        }
      })
      .catch(() => {});
  });

  React.useEffect(() => {
    const active = resolveActiveWorkspace(location.pathname, user, role);
    persistActiveWorkspace(active);
  }, [location.pathname, user, role]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSED_KEY) === "true";
    } catch {
      return false;
    }
  });

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSED_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  return (
    <NotificationProvider>
    <div className="page-modern relative min-h-screen flex bg-canvas font-apple text-label selection:bg-accent selection:text-accent-contrast">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        isCollapsed={isCollapsed}
        onToggleCollapse={toggleCollapse}
      />
      <div
        className={`relative flex-1 flex flex-col min-h-screen min-w-0 transition-[margin] duration-(--t-slow) ease-ap ${
          isCollapsed ? "lg:ml-[76px]" : "lg:ml-[264px]"
        }`}
      >
        {/* A soft light behind the page: the only decoration */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[420px] overflow-hidden">
          <div
            className="absolute -top-40 right-[-8%] h-[460px] w-[460px] rounded-full blur-3xl"
            style={{ background: "color-mix(in srgb, var(--accent) 12%, transparent)" }}
          />
          <div
            className="absolute -top-48 left-[10%] h-[400px] w-[400px] rounded-full blur-3xl"
            style={{ background: "color-mix(in srgb, var(--accent-2) 10%, transparent)" }}
          />
        </div>

        <DashboardHeader onMenuClick={() => setSidebarOpen(!sidebarOpen)} />
        <main
          className={`relative flex-1 w-full mx-auto animate-fade-in motion-reduce:animate-none ${
            isDebateRoom ? "max-w-none p-2 sm:p-3 lg:p-4" : "p-5 sm:p-7 lg:p-8 max-w-7xl"
          }`}
        >
          <Outlet />
          <CompetitionStartedToast />
        </main>
      </div>
      <NotificationToaster />
    </div>
    </NotificationProvider>
  );
};

export default DashboardLayout;
