import React, { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import AdminSidebar from "../admin/AdminSidebar";
import DashboardHeader from "./DashboardHeader";
import NotificationToaster from "../notifications/NotificationToaster";
import { NotificationProvider } from "../../context/NotificationContext";
import { persistActiveWorkspace } from "../../utils/roleRedirect";

const AdminLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    persistActiveWorkspace("Admin");
  }, []);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("adpp_admin_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("adpp_admin_sidebar_collapsed", String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  return (
    <NotificationProvider>
      <div className="min-h-screen flex bg-[#F5F8FD] dark:bg-[#050A15] text-slate-800 dark:text-slate-100 selection:bg-[#0B5ED7] selection:text-white transition-colors duration-200">
        <AdminSidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          isCollapsed={isCollapsed}
          onToggleCollapse={toggleCollapse}
        />
        <div
          className={`flex-1 flex flex-col min-h-screen min-w-0 transition-all duration-300 ease-in-out ${
            isCollapsed ? "lg:ml-[76px]" : "lg:ml-[260px]"
          }`}
        >
          <DashboardHeader
            title="Bảng điều khiển Quản trị viên"
            subtitle="Cổng kiểm soát toàn diện Nền tảng Luyện tập Tranh biện AI (ADPP)"
            onMenuClick={() => setSidebarOpen(!sidebarOpen)}
          />
          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-fade-in">
            <Outlet />
          </main>
        </div>
        <NotificationToaster />
      </div>
    </NotificationProvider>
  );
};

export default AdminLayout;
