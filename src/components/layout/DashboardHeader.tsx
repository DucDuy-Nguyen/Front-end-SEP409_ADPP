import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  AlertCircle,
  Bell,
  ChevronDown,
  ChevronRight,
  Coins,
  CreditCard,
  History,
  Loader2,
  Menu,
  Moon,
  PlusCircle,
  RefreshCw,
  Sun,
  Swords,
  Trophy,
} from "lucide-react";
import UserAvatarDropdown from "./UserAvatarDropdown";
import { useTheme } from "../../hooks/useTheme";
import { useAuth } from "../../hooks/useAuth";
import { useCredit } from "../../hooks/useCredit";

export interface DashboardHeaderProps {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  onMenuClick?: () => void;
}

const ROUTE_TITLES: Array<{ match: RegExp; section: string; label: string }> = [
  { match: /^\/debater\/dashboard/, section: "Học viên", label: "Bảng điều khiển" },
  { match: /^\/debater\/topics\/.+/, section: "Học viên", label: "Chi tiết chủ đề" },
  { match: /^\/debater\/topics/, section: "Học viên", label: "Kho đề tài" },
  { match: /^\/debater\/debate\/[^/]+\/result/, section: "Luyện tập", label: "Kết quả & Đánh giá AI" },
  { match: /^\/debater\/debate\/[^/]+/, section: "Phòng thi", label: "Phòng tranh biện" },
  { match: /^\/debater\/debate/, section: "Luyện tập", label: "Tranh biện với AI" },
  { match: /^\/debater\/debate-1v1/, section: "Thi đấu", label: "Tranh biện 1 vs 1" },
  { match: /^\/debater\/debate-2v2/, section: "Thi đấu", label: "Tranh biện 2 vs 2" },
  { match: /^\/debater\/competitions/, section: "Giải đấu", label: "Cuộc thi & Giải đấu" },
  { match: /^\/debater\/history/, section: "Học tập", label: "Lịch sử luyện tập" },
  { match: /^\/debater\/progress/, section: "Học tập", label: "Tiến độ & Thống kê" },
  { match: /^\/debater\/payments/, section: "Tài chính", label: "Ví Credit & Thanh toán" },
  { match: /^\/debater\/profile/, section: "Tài khoản", label: "Hồ sơ cá nhân" },
  { match: /^\/debater\/settings/, section: "Tài khoản", label: "Cài đặt" },
  { match: /^\/organizer\/dashboard/, section: "Giảng viên", label: "Bảng điều khiển" },
  { match: /^\/organizer\/topics/, section: "Giảng viên", label: "Quản lý chủ đề" },
  { match: /^\/organizer\/knowledge-base/, section: "Giảng viên", label: "Kho tri thức" },
  { match: /^\/organizer\/competitions/, section: "Giảng viên", label: "Quản lý cuộc thi" },
  { match: /^\/organizer\/events/, section: "Giảng viên", label: "Quản lý sự kiện" },
  { match: /^\/admin\/dashboard/, section: "Quản trị", label: "Bảng điều khiển" },
  { match: /^\/admin\/users/, section: "Quản trị", label: "Quản lý người dùng" },
  { match: /^\/admin\/topics/, section: "Quản trị", label: "Quản lý chủ đề" },
  { match: /^\/admin\/knowledge-base/, section: "Quản trị", label: "Kho tri thức" },
  { match: /^\/admin\/payments/, section: "Quản trị", label: "Quản lý giao dịch" },
  { match: /^\/admin\/competitions/, section: "Quản trị", label: "Quản lý cuộc thi" },
  { match: /^\/admin\/system/, section: "Quản trị", label: "Cấu hình hệ thống" },
];

const iconButton =
  "relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-600 dark:text-slate-300 transition-all hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/30";

const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  title,
  subtitle,
  action,
  onMenuClick,
}) => {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { user } = useAuth();
  const {
    balance: rewardPoints,
    debatePasses,
    organizerEntitlements,
    walletLoading,
    walletError,
    passesLoading,
    passesError,
    organizerLoading,
    organizerError,
    refreshBalance,
    refreshEntitlements,
  } = useCredit();
  const location = useLocation();
  const [resourceOpen, setResourceOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const remainingPasses = debatePasses?.totalRemainingPasses ?? null;
  const totalGrantedPasses = debatePasses?.totalGrantedPasses ?? null;
  const totalPurchasedPasses = debatePasses?.totalPurchasedPasses ?? null;
  const totalAdminGrantedPasses = debatePasses?.totalAdminGrantedPasses ?? null;
  const totalUsedPasses =
    debatePasses?.totalUsedPasses ??
    (totalGrantedPasses !== null && remainingPasses !== null
      ? Math.max(0, totalGrantedPasses - remainingPasses)
      : null);
  const activeDebatePkg = debatePasses?.entitlements?.[0] ?? null;

  const totalOrgRights = organizerEntitlements?.totalRemainingRights ?? null;
  const scaleCounts = organizerEntitlements?.remainingByScale ?? {};
  const estimatedHints = rewardPoints !== null ? Math.floor(rewardPoints / 5) : null;

  useEffect(() => {
    setResourceOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!resourceOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setResourceOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setResourceOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [resourceOpen]);

  const matchedRoute = ROUTE_TITLES.find((r) => r.match.test(location.pathname));

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            className={`${iconButton} lg:hidden`}
            aria-label="Mở menu"
            title="Mở menu"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        )}

        {title ? (
          <div className="min-w-0">
            <h1 className="truncate text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
        ) : matchedRoute ? (
          <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
            <span className="font-medium text-slate-500 dark:text-slate-400">
              {matchedRoute.section}
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="truncate font-semibold text-slate-900 dark:text-white">
              {matchedRoute.label}
            </span>
          </nav>
        ) : (
          <p className="hidden truncate text-sm font-medium text-slate-500 dark:text-slate-400 sm:block">
            Nền tảng luyện tập tranh biện AI
          </p>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {action && <div>{action}</div>}

        {user && (
          <div className="relative flex items-center gap-2" ref={popoverRef}>
            <button
              type="button"
              data-testid="header-resource-trigger"
              aria-expanded={resourceOpen}
              aria-haspopup="dialog"
              onClick={() => setResourceOpen((prev) => !prev)}
              className="group inline-flex h-9 sm:h-10 items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50/85 dark:border-indigo-800/60 dark:bg-indigo-950/40 px-2.5 sm:px-3.5 text-xs font-semibold text-indigo-950 dark:text-indigo-100 transition-colors hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50"
              title="Xem chi tiết tài nguyên tài khoản"
            >
              <span className="inline-flex items-center gap-1 sm:hidden">
                <Swords size={14} className="text-indigo-600 dark:text-cyan-400" aria-hidden="true" />
                <span>Tài nguyên</span>
              </span>

              <span className="hidden sm:inline-flex items-center gap-1">
                <Swords size={14} className="text-indigo-600 dark:text-cyan-400" aria-hidden="true" />
                <span className="tabular-nums">
                  {passesLoading && remainingPasses === null ? (
                    <Loader2 size={13} className="inline animate-spin" aria-label="Đang tải lượt AI" />
                  ) : passesError && remainingPasses === null ? (
                    <span className="text-rose-600 dark:text-rose-400">Không tải được</span>
                  ) : remainingPasses !== null ? (
                    `${remainingPasses} lượt`
                  ) : (
                    "Không tải được"
                  )}
                </span>
              </span>

              <span className="hidden h-3.5 w-px bg-indigo-200 dark:bg-indigo-800 sm:inline-block" />

              <span className="hidden sm:inline-flex items-center gap-1 text-teal-800 dark:text-teal-300">
                <Coins size={13} className="text-teal-600 dark:text-teal-400" aria-hidden="true" />
                <span className="tabular-nums">
                  {walletLoading && rewardPoints === null ? (
                    <Loader2 size={13} className="inline animate-spin" aria-label="Đang tải điểm thưởng" />
                  ) : walletError && rewardPoints === null ? (
                    <span className="text-rose-600 dark:text-rose-400">Lỗi điểm</span>
                  ) : rewardPoints !== null ? (
                    `${rewardPoints.toLocaleString("vi-VN")} điểm`
                  ) : (
                    "Không tải được"
                  )}
                </span>
              </span>

              <span className="hidden xl:inline-block h-3.5 w-px bg-indigo-200 dark:bg-indigo-800" />

              <span className="hidden xl:inline-flex items-center gap-1 text-amber-800 dark:text-amber-300">
                <Trophy size={13} className="text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span className="tabular-nums">
                  {organizerLoading && totalOrgRights === null ? (
                    <Loader2 size={13} className="inline animate-spin" aria-label="Đang tải quyền tổ chức" />
                  ) : organizerError && totalOrgRights === null ? (
                    <span className="text-rose-600 dark:text-rose-400">Lỗi quyền</span>
                  ) : totalOrgRights !== null ? (
                    `${totalOrgRights} quyền`
                  ) : (
                    "Không tải được"
                  )}
                </span>
              </span>

              <ChevronDown
                size={14}
                className={`text-slate-500 transition-transform ${resourceOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>

            <Link
              to="/debater/payments?tab=debater"
              className="hidden md:inline-flex h-9 items-center gap-1 rounded-full bg-[#172554] dark:bg-indigo-600 px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
            >
              <PlusCircle size={13} aria-hidden="true" />
              <span>Mua thêm</span>
            </Link>

            {resourceOpen && (
              <div
                role="dialog"
                aria-label="Chi tiết tài nguyên tài khoản"
                data-testid="header-resource-popover"
                className="fixed left-3 right-3 top-16 z-50 sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-96 rounded-3xl border border-slate-200/90 bg-white p-4 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Tài nguyên tài khoản
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void refreshEntitlements();
                      void refreshBalance();
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-cyan-400"
                  >
                    <RefreshCw size={12} className={passesLoading || walletLoading ? "animate-spin" : ""} />
                    <span>Làm mới</span>
                  </button>
                </div>

                <div className="mt-3 space-y-2.5 text-xs">
                  {/* Nhóm 1: AI Debate */}
                  <div className="rounded-2xl bg-indigo-50/80 p-3 dark:bg-indigo-950/35">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Swords size={15} className="text-indigo-600 dark:text-cyan-400" />
                        <span className="font-bold text-slate-900 dark:text-white">AI Debate</span>
                      </div>
                      {passesLoading && remainingPasses === null ? (
                        <Loader2 size={14} className="animate-spin text-indigo-600" />
                      ) : passesError && remainingPasses === null ? (
                        <button
                          type="button"
                          onClick={() => void refreshEntitlements()}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                        >
                          <AlertCircle size={12} /> Không tải được • Thử lại
                        </button>
                      ) : (
                        <span className="text-sm font-bold tabular-nums text-indigo-700 dark:text-cyan-300">
                          {remainingPasses} lượt còn lại
                        </span>
                      )}
                    </div>

                    {remainingPasses !== null && (
                      <div className="mt-1.5 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                          {totalPurchasedPasses !== null ? (
                            <span>Đã mua: <strong>{totalPurchasedPasses}</strong></span>
                          ) : totalGrantedPasses !== null ? (
                            <span>Đã cấp: <strong>{totalGrantedPasses}</strong></span>
                          ) : null}
                          {totalAdminGrantedPasses !== null && totalAdminGrantedPasses > 0 && (
                            <span>Cấp/Tặng: <strong>{totalAdminGrantedPasses}</strong></span>
                          )}
                          {totalUsedPasses !== null && (
                            <span>Đã sử dụng: <strong>{totalUsedPasses}</strong></span>
                          )}
                        </div>
                        {activeDebatePkg && (
                          <p className="truncate text-indigo-700 dark:text-indigo-300">
                            Gói: <strong>{activeDebatePkg.packageName || activeDebatePkg.packageCode}</strong>
                            {activeDebatePkg.expiresAt
                              ? ` • HSD ${new Date(activeDebatePkg.expiresAt).toLocaleDateString("vi-VN")}`
                              : " • Không thời hạn"}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="mt-2">
                      <Link
                        to="/debater/payments?tab=debater"
                        onClick={() => setResourceOpen(false)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline dark:text-cyan-400"
                      >
                        <CreditCard size={12} />
                        <span>Mua thêm lượt</span>
                      </Link>
                    </div>
                  </div>

                  {/* Nhóm 2: Reward Points */}
                  <div className="rounded-2xl bg-emerald-50/80 p-3 dark:bg-emerald-950/30">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Coins size={15} className="text-emerald-600 dark:text-emerald-400" />
                        <span className="font-bold text-slate-900 dark:text-white">Reward Points</span>
                      </div>
                      {walletLoading && rewardPoints === null ? (
                        <Loader2 size={14} className="animate-spin text-emerald-600" />
                      ) : walletError && rewardPoints === null ? (
                        <button
                          type="button"
                          onClick={() => void refreshBalance()}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                        >
                          <AlertCircle size={12} /> Không tải được • Thử lại
                        </button>
                      ) : (
                        <span className="text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                          {rewardPoints !== null ? `${rewardPoints.toLocaleString("vi-VN")} điểm khả dụng` : "Không tải được"}
                        </span>
                      )}
                    </div>
                    {rewardPoints !== null && (
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                        AI Hint: <strong>5 điểm/lần</strong> • Ước tính tối đa{" "}
                        <strong>~{(estimatedHints ?? 0).toLocaleString("vi-VN")} lần</strong>
                      </p>
                    )}
                    <div className="mt-2">
                      <Link
                        to="/debater/payments?tab=rewards"
                        onClick={() => setResourceOpen(false)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
                      >
                        <History size={12} />
                        <span>Xem lịch sử điểm thưởng</span>
                      </Link>
                    </div>
                  </div>

                  {/* Nhóm 3: Quyền tổ chức */}
                  <div className="rounded-2xl bg-amber-50/80 p-3 dark:bg-amber-950/30">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Trophy size={15} className="text-amber-600 dark:text-amber-400" />
                        <span className="font-bold text-slate-900 dark:text-white">Quyền tổ chức</span>
                      </div>
                      {organizerLoading && totalOrgRights === null ? (
                        <Loader2 size={14} className="animate-spin text-amber-600" />
                      ) : organizerError && totalOrgRights === null ? (
                        <button
                          type="button"
                          onClick={() => void refreshEntitlements()}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                        >
                          <AlertCircle size={12} /> Không tải được • Thử lại
                        </button>
                      ) : (
                        <span className="text-sm font-bold tabular-nums text-amber-700 dark:text-amber-300">
                          {totalOrgRights !== null ? `${totalOrgRights} quyền` : "Không tải được"}
                        </span>
                      )}
                    </div>
                    {totalOrgRights !== null && (
                      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                        <span>SMALL: <strong>{scaleCounts.SMALL ?? 0}</strong></span>
                        <span>MEDIUM: <strong>{scaleCounts.MEDIUM ?? 0}</strong></span>
                        <span>LARGE: <strong>{scaleCounts.LARGE ?? 0}</strong></span>
                      </div>
                    )}
                    <div className="mt-2">
                      <Link
                        to="/debater/payments?tab=organizer"
                        onClick={() => setResourceOpen(false)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:underline dark:text-amber-300"
                      >
                        <PlusCircle size={12} />
                        <span>Mua gói Organizer</span>
                      </Link>
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <Link
                    to="/debater/payments?tab=debater"
                    onClick={() => setResourceOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#172554] px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-600"
                  >
                    <CreditCard size={13} />
                    <span>Mua thêm</span>
                  </Link>
                  <Link
                    to="/debater/payments?tab=payment-history"
                    onClick={() => setResourceOpen(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <History size={13} />
                    <span>Lịch sử thanh toán</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          className={iconButton}
          title={resolvedTheme === "dark" ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
          aria-label={resolvedTheme === "dark" ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối"}
        >
          {resolvedTheme === "dark" ? (
            <Sun size={18} className="text-amber-400" aria-hidden="true" />
          ) : (
            <Moon size={18} aria-hidden="true" />
          )}
        </button>

        <button type="button" className={iconButton} title="Thông báo" aria-label="Thông báo">
          <Bell size={18} aria-hidden="true" />
          <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-indigo-600 ring-2 ring-white dark:ring-slate-950" />
        </button>

        <div className="pl-1">
          <UserAvatarDropdown />
        </div>
      </div>
    </header>
  );
};

export default DashboardHeader;
