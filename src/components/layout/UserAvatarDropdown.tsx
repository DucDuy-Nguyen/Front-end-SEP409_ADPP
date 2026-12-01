import React, { useState, useRef, useEffect } from "react";
import { UserCodeTag } from "../common/UserCode";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { ROLES } from "../../utils/constants";
import { User, Settings, LogOut, ChevronDown, ShieldCheck, Loader2, Coins } from "lucide-react";

export interface UserAvatarDropdownProps {
  className?: string;
}

const UserAvatarDropdown: React.FC<UserAvatarDropdownProps> = ({ className = "" }) => {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getProfilePath = () => {
    const userRole = String(role);
    if (userRole === "Administrator" || userRole === "Admin" || userRole === ROLES.ADMIN) {
      return "/admin/profile";
    }
    if (userRole === "Organizer" || userRole === ROLES.ORGANIZER) {
      return "/organizer/profile";
    }
    return "/debater/profile";
  };

  const getSettingsPath = () => {
    const userRole = String(role);
    if (userRole === "Administrator" || userRole === "Admin" || userRole === ROLES.ADMIN) {
      return "/admin/settings";
    }
    if (userRole === "Organizer" || userRole === ROLES.ORGANIZER) {
      return "/organizer/settings";
    }
    return "/debater/settings";
  };

  const getRoleLabel = () => {
    const userRole = String(role);
    if (userRole === "Administrator" || userRole === "Admin" || userRole === ROLES.ADMIN) {
      return "Quản trị viên";
    }
    if (userRole === "Organizer" || userRole === ROLES.ORGANIZER) {
      return "Ban tổ chức";
    }
    return "Học viên";
  };

  const handleDirectLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      // Optional brief delay for smooth UI feedback
      await logout();
      setIsOpen(false);
      navigate("/login", { state: { message: "Đã đăng xuất thành công" }, replace: true });
    } catch (err) {
      console.error("Logout failed:", err);
      setLoggingOut(false);
    }
  };

  const displayName = user?.fullName || user?.email?.split("@")[0] || "Người dùng";
  const displayEmail = user?.email || "";
  const effectiveAvatar =
    (user?.avatarUrl && user.avatarUrl !== "string" ? user.avatarUrl : null) ||
    (user?.email ? localStorage.getItem(`adpp_user_avatar_${user.email}`) : null);

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 p-1.5 sm:px-3 sm:py-2 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all duration-200 cursor-pointer focus:outline-none"
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <div className="relative">
          {effectiveAvatar ? (
            <img
              src={effectiveAvatar}
              alt={displayName}
              className="w-8 h-8 rounded-full object-cover border border-[#0B5ED7]/30 shadow-xs"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#0B5ED7] text-white font-bold text-xs flex items-center justify-center shadow-xs">
              {displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#3B82F6] ring-2 ring-white dark:ring-slate-900" />
        </div>

        <div className="hidden sm:flex flex-col text-left">
          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight max-w-[120px] truncate">
            {displayName}
          </span>
          <span className="text-[10px] text-[#0B5ED7] dark:text-blue-400 font-semibold leading-tight">
            {getRoleLabel()}
          </span>
        </div>

        <ChevronDown
          size={14}
          className={`text-slate-400 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 origin-top-right rounded-2xl bg-white dark:bg-[#0C131F] border border-slate-200 dark:border-[rgba(148,163,184,0.18)] shadow-xl shadow-slate-900/10 dark:shadow-black/50 py-2 z-50 animate-fade-in divide-y divide-slate-100 dark:divide-[rgba(148,163,184,0.15)] transition-all duration-200">
          {/* Top User Info */}
          <div className="px-4 py-3 flex items-center gap-3">
            {effectiveAvatar ? (
              <img
                src={effectiveAvatar}
                alt={displayName}
                className="w-10 h-10 rounded-full object-cover border border-[#0B5ED7]/40 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#0B5ED7] text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                {displayName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-[#94A3B8] truncate">
                {displayEmail}
              </p>
              <UserCodeTag code={user?.userCode} className="block text-[11px] text-slate-500 dark:text-[#94A3B8]" />
              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EAF2FF] dark:bg-[rgba(59,130,246,0.12)] text-[10px] font-bold text-[#0B5ED7] dark:text-[#60A5FA] border border-[#0B5ED7]/20 dark:border-[rgba(59,130,246,0.25)]">
                <ShieldCheck size={11} />
                <span>{getRoleLabel()}</span>
              </div>
            </div>
          </div>

          {/* Nav Items */}
          <div className="py-1">
            {(user?.roles?.length ? user.roles : [String(role)]).some((r) => ["admin", "administrator"].includes(r.toLowerCase())) && (
              <Link
                to="/admin/dashboard"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
              >
                <ShieldCheck size={16} className="text-[#0B5ED7]" />
                <span>Cổng Quản trị (Admin)</span>
              </Link>
            )}

            <Link
              to={String(role) === ROLES.ORGANIZER ? "/organizer/payments" : "/debater/payments"}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#131D30] hover:text-[#0B5ED7] dark:hover:text-[#60A5FA] transition-colors"
            >
              <Coins size={16} className="text-amber-500" />
              <span>Nạp điểm tín chỉ</span>
            </Link>

            <Link
              to={getProfilePath()}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#131D30] hover:text-[#0B5ED7] dark:hover:text-[#60A5FA] transition-colors"
            >
              <User size={16} className="text-slate-400" />
              <span>Hồ sơ cá nhân</span>
            </Link>

            <Link
              to={getSettingsPath()}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#131D30] hover:text-[#0B5ED7] dark:hover:text-[#60A5FA] transition-colors"
            >
              <Settings size={16} className="text-slate-400" />
              <span>Cài đặt & Tùy chọn</span>
            </Link>
          </div>

          {/* Logout Action */}
          <div className="py-1">
            <button
              type="button"
              onClick={handleDirectLogout}
              disabled={loggingOut}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#131D30] hover:text-[#0B5ED7] dark:hover:text-[#60A5FA] transition-colors cursor-pointer text-left disabled:opacity-50"
            >
              {loggingOut ? (
                <>
                  <Loader2 size={16} className="text-slate-400 animate-spin" />
                  <span className="text-slate-500">Đang đăng xuất...</span>
                </>
              ) : (
                <>
                  <LogOut size={16} className="text-slate-400" />
                  <span>Đăng xuất</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

export default UserAvatarDropdown;
