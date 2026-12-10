import React, { useState, useRef, useEffect } from "react";
import { UserCodeTag } from "../common/UserCode";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { isJudgeOnly } from "../../utils/judgeOnly";
import { ROLES } from "../../utils/constants";
import { resolveAvatarUrl } from "../../utils/avatarImage";
import { resolveActiveWorkspace } from "../../utils/roleRedirect";
import { User, Settings, LogOut, ChevronDown, ShieldCheck, Loader2, Coins } from "lucide-react";

export interface UserAvatarDropdownProps {
  className?: string;
}

const UserAvatarDropdown: React.FC<UserAvatarDropdownProps> = ({ className = "" }) => {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [isOpen, setIsOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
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
    resolveAvatarUrl(user?.avatarUrl) ||
    resolveAvatarUrl(user?.email ? localStorage.getItem(`adpp_user_avatar_${user.email}`) : null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [effectiveAvatar]);

  const activeWorkspace = resolveActiveWorkspace(location.pathname, user, role);
  const isOrganizerWorkspace = activeWorkspace === "Organizer";
  const paymentLinkPath = isOrganizerWorkspace ? "/organizer/payments" : "/debater/payments";
  const paymentLinkLabel = isOrganizerWorkspace ? "Gói tổ chức & Thanh toán" : "Gói lượt & Điểm thưởng";

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex min-h-11 items-center gap-2.5 p-1.5 sm:px-3 rounded-ap-pill hover:bg-canvas-secondary transition-colors duration-(--t-fast) cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <div className="relative">
          {effectiveAvatar && !avatarFailed ? (
            <img
              src={effectiveAvatar}
              alt={displayName}
              onError={() => setAvatarFailed(true)}
              className="w-8 h-8 rounded-full object-cover ring-1 ring-separator"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-accent text-accent-contrast font-semibold text-xs flex items-center justify-center">
              {displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-ap-success ring-2 ring-canvas" />
        </div>

        <div className="hidden sm:flex flex-col text-left">
          <span className="text-(length:--text-callout) font-semibold text-label leading-tight max-w-[120px] truncate">
            {displayName}
          </span>
          <span className="text-(length:--text-caption) text-accent font-medium leading-tight">
            {getRoleLabel()}
          </span>
        </div>

        <ChevronDown
          size={14}
          className={`text-label-tertiary transition-transform duration-(--t-fast) ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 origin-top-right rounded-ap-xl bg-elevated ring-1 ring-separator shadow-ap-lg py-2 z-50 animate-fade-in motion-reduce:animate-none divide-y divide-separator">
          {/* Top User Info */}
          <div className="px-4 py-3 flex items-center gap-3">
            {effectiveAvatar && !avatarFailed ? (
              <img
                src={effectiveAvatar}
                alt={displayName}
                onError={() => setAvatarFailed(true)}
                className="w-10 h-10 rounded-full object-cover ring-1 ring-separator shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-accent text-accent-contrast font-semibold text-sm flex items-center justify-center shrink-0">
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="flex-1 min-w-0">
              <p className="text-(length:--text-callout) font-semibold text-label truncate">
                {displayName}
              </p>
              <p className="text-(length:--text-caption) text-label-secondary truncate">
                {displayEmail}
              </p>
              <UserCodeTag code={user?.userCode} className="block text-(length:--text-caption) text-label-secondary" />
              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-ap-pill bg-accent-soft text-(length:--text-caption) font-medium text-accent">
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
                className="flex min-h-11 items-center gap-2.5 px-4 text-(length:--text-callout) font-medium text-accent hover:bg-accent-soft transition-colors"
              >
                <ShieldCheck size={16} className="text-accent" />
                <span>Cổng Quản trị</span>
              </Link>
            )}

            {!isJudgeOnly(user) && (
              <Link
                to={paymentLinkPath}
                onClick={() => setIsOpen(false)}
                className="flex min-h-11 items-center gap-2.5 px-4 text-(length:--text-callout) font-medium text-label hover:bg-canvas-secondary transition-colors focus-visible:outline-none focus-visible:bg-canvas-secondary"
              >
                <Coins size={16} className="text-ap-warning" />
                <span>{paymentLinkLabel}</span>
              </Link>
            )}

            <Link
              to={getProfilePath()}
              onClick={() => setIsOpen(false)}
              className="flex min-h-11 items-center gap-2.5 px-4 text-(length:--text-callout) font-medium text-label hover:bg-canvas-secondary transition-colors focus-visible:outline-none focus-visible:bg-canvas-secondary"
            >
              <User size={16} className="text-label-tertiary" />
              <span>Hồ sơ cá nhân</span>
            </Link>

            <Link
              to={getSettingsPath()}
              onClick={() => setIsOpen(false)}
              className="flex min-h-11 items-center gap-2.5 px-4 text-(length:--text-callout) font-medium text-label hover:bg-canvas-secondary transition-colors focus-visible:outline-none focus-visible:bg-canvas-secondary"
            >
              <Settings size={16} className="text-label-tertiary" />
              <span>Cài đặt & Tùy chọn</span>
            </Link>
          </div>

          {/* Logout Action */}
          <div className="py-1">
            <button
              type="button"
              onClick={handleDirectLogout}
              disabled={loggingOut}
              className="w-full flex min-h-11 items-center gap-2.5 px-4 text-(length:--text-callout) font-medium text-label hover:bg-canvas-secondary transition-colors cursor-pointer text-left disabled:opacity-50 focus-visible:outline-none focus-visible:bg-canvas-secondary"
            >
              {loggingOut ? (
                <>
                  <Loader2 size={16} className="text-label-tertiary animate-spin" />
                  <span className="text-label-secondary">Đang đăng xuất...</span>
                </>
              ) : (
                <>
                  <LogOut size={16} className="text-label-tertiary" />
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
