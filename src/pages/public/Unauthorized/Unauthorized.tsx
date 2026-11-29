import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import { ROLES } from "../../../utils/constants";
import { LogOut, Home } from "lucide-react";
import AdppMascot from "../../../components/common/AdppMascot";

const Unauthorized: React.FC = () => {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();

  const getFallbackPath = () => {
    if (role === ROLES.ADMIN) return "/admin/dashboard";
    if (role === ROLES.ORGANIZER) return "/organizer/competitions";
    if (role === ROLES.DEBATER) return "/debater/dashboard";
    return "/";
  };

  const getRoleLabel = () => {
    if (role === ROLES.ADMIN) return "Quản trị viên (Administrator)";
    if (role === ROLES.ORGANIZER) return "Ban tổ chức (Organizer)";
    if (role === ROLES.DEBATER) return "Học viên (Debater)";
    return "Chưa xác định";
  };

  const handleLogoutAndSwitch = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12 bg-[#F8FAFC] dark:bg-[#050A13]">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-7 sm:p-8 text-center shadow-xl shadow-slate-900/[0.04]">
        <div className="mb-4 flex justify-center">
          <AdppMascot mood="thinking" size="md" />
        </div>

        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold tracking-wider uppercase bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/40 text-rose-600 dark:text-rose-400 mb-3">
          Mã lỗi 403 • Truy cập bị từ chối
        </span>

        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
          Không đủ quyền truy cập
        </h1>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
          Trang bạn đang cố gắng truy cập yêu cầu quyền hạn cao hơn. Tài khoản hiện tại không có vai trò phù hợp để xem nội dung này.
        </p>

        {user && (
          <div className="mt-5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-left text-xs space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Tài khoản:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[200px]">
                {user.email}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Vai trò hiện tại:</span>
              <span className="font-semibold text-indigo-600 dark:text-cyan-400">
                {getRoleLabel()}
              </span>
            </div>
          </div>
        )}

        <div className="mt-6 space-y-2.5">
          <Link
            to={getFallbackPath()}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#172554] hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold transition-all shadow-md cursor-pointer"
          >
            <Home size={15} />
            <span>Quay về bảng điều khiển của tôi</span>
          </Link>

          <button
            type="button"
            onClick={handleLogoutAndSwitch}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-all cursor-pointer"
          >
            <LogOut size={14} />
            <span>Đăng xuất &amp; đổi tài khoản khác</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default Unauthorized;
