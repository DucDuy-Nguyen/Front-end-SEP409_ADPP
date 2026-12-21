import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Coins,
  CreditCard,
  Gift,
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
import NotificationBell from "../notifications/NotificationBell";
import { useTheme } from "../../hooks/useTheme";
import { useAuth } from "../../hooks/useAuth";
import { isJudgeOnly } from "../../utils/judgeOnly";
import { useCredit } from "../../hooks/useCredit";
import paymentApi from "../../api/paymentApi";
import type { RewardStatusResponse } from "../../types";
import { getAvailableWorkspaces, resolveActiveWorkspace } from "../../utils/roleRedirect";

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
  { match: /^\/(debater|organizer)\/notifications/, section: "Tài khoản", label: "Thông báo" },
  { match: /^\/debater\/evidence/, section: "Học viên", label: "Ngân hàng dẫn chứng" },
  { match: /^\/debater\/matches/, section: "Thi đấu", label: "Thi đấu trực tuyến" },
  { match: /^\/debater\/competitions/, section: "Giải đấu", label: "Cuộc thi & Giải đấu" },
  { match: /^\/debater\/history/, section: "Học tập", label: "Lịch sử luyện tập" },
  { match: /^\/debater\/progress/, section: "Học tập", label: "Tiến độ & Thống kê" },
  { match: /^\/debater\/payments/, section: "Tài chính", label: "Ví & Thanh toán" },
  { match: /^\/debater\/profile/, section: "Tài khoản", label: "Hồ sơ cá nhân" },
  { match: /^\/debater\/settings/, section: "Tài khoản", label: "Cài đặt" },
  { match: /^\/organizer\/dashboard/, section: "Ban tổ chức", label: "Bảng điều khiển" },
  { match: /^\/organizer\/payments/, section: "Ban tổ chức", label: "Gói tổ chức & Thanh toán" },
  { match: /^\/organizer\/topics/, section: "Ban tổ chức", label: "Quản lý chủ đề" },
  { match: /^\/organizer\/knowledge-base/, section: "Ban tổ chức", label: "Kho tri thức" },
  { match: /^\/organizer\/competitions/, section: "Ban tổ chức", label: "Quản lý cuộc thi" },
  { match: /^\/judge\/competitions/, section: "Giám khảo", label: "Giải đấu" },
  { match: /^\/organizer\/events/, section: "Ban tổ chức", label: "Quản lý sự kiện" },
  { match: /^\/admin\/dashboard/, section: "Quản trị", label: "Bảng điều khiển" },
  { match: /^\/admin\/users/, section: "Quản trị", label: "Quản lý người dùng" },
  { match: /^\/admin\/topics/, section: "Quản trị", label: "Quản lý chủ đề" },
  { match: /^\/admin\/knowledge-base/, section: "Quản trị", label: "Kho tri thức" },
  { match: /^\/admin\/payments/, section: "Quản trị", label: "Quản lý giao dịch" },
  { match: /^\/admin\/competition-reviews/, section: "Quản trị", label: "Duyệt giải đấu" },
  { match: /^\/admin\/competitions/, section: "Quản trị", label: "Quản lý cuộc thi" },
  { match: /^\/admin\/system/, section: "Quản trị", label: "Cấu hình hệ thống" },
];

const iconButton =
  "relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-[background-color,color,transform] duration-(--t-fast) ease-ap hover:bg-canvas-secondary hover:text-label active:scale-95 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";

const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  title,
  subtitle,
  action,
  onMenuClick,
}) => {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { user, role } = useAuth();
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
  const activeWorkspace = resolveActiveWorkspace(location.pathname, user, role);
  const availableWorkspaces = getAvailableWorkspaces(user);
  const isAdminWorkspace = activeWorkspace === "Admin";
  const isOrganizerWorkspace = activeWorkspace === "Organizer";
  const hasOrganizerAccess = availableWorkspaces.includes("Organizer");
  const [resourceOpen, setResourceOpen] = useState(false);
  const [redeemingPass, setRedeemingPass] = useState(false);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [rewardStatus, setRewardStatus] = useState<RewardStatusResponse | null>(null);
  const [redeemFeedback, setRedeemFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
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
  const redeemPassCost = rewardStatus?.redeemDebatePassCost ?? 200;
  const redeemablePasses = rewardPoints !== null ? Math.floor(rewardPoints / redeemPassCost) : null;

  useEffect(() => {
    if (!resourceOpen || isOrganizerWorkspace || isAdminWorkspace) return;
    let cancelled = false;
    Promise.resolve(paymentApi.getRewardStatus?.())
      .then((res) => {
        if (!cancelled && res?.success && res.data) {
          setRewardStatus(res.data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [resourceOpen, isOrganizerWorkspace, isAdminWorkspace]);

  const handleQuickClaimDaily = async () => {
    if (claimingDaily || !rewardStatus?.canClaimDailyLogin) return;
    setClaimingDaily(true);
    setRedeemFeedback(null);
    try {
      const res = await paymentApi.claimDailyLoginReward();
      if (res?.success && res.data) {
        await refreshBalance();
        const refreshed = await paymentApi.getRewardStatus().catch(() => null);
        if (refreshed?.success && refreshed.data) {
          setRewardStatus(refreshed.data);
        } else {
          setRewardStatus((prev) =>
            prev
              ? { ...prev, canClaimDailyLogin: false, currentStreak: (prev.currentStreak ?? 0) + 1 }
              : prev
          );
        }
        setRedeemFeedback({
          type: "success",
          text: `Đã nhận +${(res.data.creditAmount ?? rewardStatus.dailyLoginAmount).toLocaleString("vi-VN")} điểm thưởng điểm danh hôm nay!`,
        });
      } else {
        setRedeemFeedback({
          type: "error",
          text: res?.message || "Không thể nhận điểm thưởng hôm nay.",
        });
      }
    } catch (err: unknown) {
      const e = err as { message?: string; response?: { data?: { message?: string } } };
      setRedeemFeedback({
        type: "error",
        text: e?.response?.data?.message || e?.message || "Không thể nhận điểm thưởng hôm nay.",
      });
    } finally {
      setClaimingDaily(false);
    }
  };

  const handleQuickRedeemPass = async () => {
    if (redeemingPass || (rewardPoints ?? 0) < redeemPassCost) return;
    setRedeemingPass(true);
    setRedeemFeedback(null);
    try {
      const res = await paymentApi.redeemDebatePass(1);
      if (res?.success && res.data) {
        await Promise.all([refreshBalance(), refreshEntitlements()]);
        setRedeemFeedback({
          type: "success",
          text: `Đã đổi thành công ${res.data.passesGranted} lượt Tranh biện AI (-${res.data.pointsSpent} điểm)!`,
        });
      } else {
        setRedeemFeedback({
          type: "error",
          text: res?.message || "Không thể đổi điểm thưởng lúc này.",
        });
      }
    } catch (err: unknown) {
      const e = err as { message?: string; response?: { data?: { message?: string } } };
      setRedeemFeedback({
        type: "error",
        text: e?.response?.data?.message || e?.message || "Không thể đổi điểm thưởng lúc này.",
      });
    } finally {
      setRedeemingPass(false);
    }
  };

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
    <header className="sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between gap-2 sm:gap-3 border-b border-separator bg-canvas/80 px-2.5 backdrop-blur-xl backdrop-saturate-150 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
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
            <h1 className="truncate text-(length:--text-headline) font-semibold text-label">
              {title}
            </h1>
            {subtitle && (
              <p className="truncate text-(length:--text-caption) text-label-secondary">
                {subtitle}
              </p>
            )}
          </div>
        ) : matchedRoute ? (
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-(length:--text-callout) min-w-0">
            <span className="hidden sm:inline font-medium text-label-secondary">
              {matchedRoute.section}
            </span>
            <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-label-tertiary shrink-0" aria-hidden="true" />
            <span className="truncate font-semibold text-label">
              {matchedRoute.label}
            </span>
          </nav>
        ) : (
          <p className="hidden truncate text-(length:--text-callout) font-medium text-label-secondary sm:block">
            Nền tảng luyện tập tranh biện AI
          </p>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {action && <div>{action}</div>}

        {/* A judge-only account buys nothing: no credit, rights or payments */}
        {user && !isAdminWorkspace && !isJudgeOnly(user) && (
          <div className="relative flex items-center gap-2" ref={popoverRef}>
            <button
              type="button"
              data-testid="header-resource-trigger"
              aria-expanded={resourceOpen}
              aria-haspopup="dialog"
              onClick={() => setResourceOpen((prev) => !prev)}
              className="group inline-flex h-11 cursor-pointer items-center gap-2 rounded-ap-pill bg-canvas-secondary px-3 sm:px-4 text-(length:--text-callout) font-medium text-label transition-colors duration-(--t-fast) ease-ap hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
              title="Xem chi tiết tài nguyên tài khoản"
            >
              <span className="inline-flex items-center gap-1 sm:hidden">
                {isOrganizerWorkspace ? (
                  <Trophy size={14} className="text-ap-warning" aria-hidden="true" />
                ) : (
                  <Swords size={14} className="text-accent" aria-hidden="true" />
                )}
                <span>{isOrganizerWorkspace ? "Quyền tổ chức" : "Tài nguyên"}</span>
              </span>

              {isOrganizerWorkspace ? (
                <span className="hidden sm:inline-flex items-center gap-1 text-label">
                  <Trophy size={14} className="text-ap-warning" aria-hidden="true" />
                  <span className="tabular-nums">
                    {organizerLoading && totalOrgRights === null ? (
                      <Loader2 size={13} className="inline animate-spin" aria-label="Đang tải quyền tổ chức" />
                    ) : organizerError && totalOrgRights === null ? (
                      <span className="text-ap-danger">Lỗi quyền</span>
                    ) : totalOrgRights !== null ? (
                      `${totalOrgRights} quyền`
                    ) : (
                      "Không tải được"
                    )}
                  </span>
                </span>
              ) : (
                <>
                  <span className="hidden sm:inline-flex items-center gap-1">
                    <Swords size={14} className="text-accent" aria-hidden="true" />
                    <span className="tabular-nums">
                      {passesLoading && remainingPasses === null ? (
                        <Loader2 size={13} className="inline animate-spin" aria-label="Đang tải lượt AI" />
                      ) : passesError && remainingPasses === null ? (
                        <span className="text-ap-danger">Không tải được</span>
                      ) : remainingPasses !== null ? (
                        `${remainingPasses} lượt`
                      ) : (
                        "Không tải được"
                      )}
                    </span>
                  </span>

                  <span className="hidden h-3.5 w-px bg-separator sm:inline-block" />

                  <span className="hidden sm:inline-flex items-center gap-1 text-label">
                    <Coins size={13} className="text-ap-success" aria-hidden="true" />
                    <span className="tabular-nums">
                      {walletLoading && rewardPoints === null ? (
                        <Loader2 size={13} className="inline animate-spin" aria-label="Đang tải điểm thưởng" />
                      ) : walletError && rewardPoints === null ? (
                        <span className="text-ap-danger">Lỗi điểm</span>
                      ) : rewardPoints !== null ? (
                        `${rewardPoints.toLocaleString("vi-VN")} điểm`
                      ) : (
                        "Không tải được"
                      )}
                    </span>
                  </span>
                </>
              )}

              <ChevronDown
                size={14}
                className={`text-label-tertiary transition-transform ${resourceOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </button>

            <Link
              to={isOrganizerWorkspace ? "/organizer/payments" : "/debater/payments?tab=debater"}
              className="hidden sm:inline-flex h-11 items-center gap-1.5 rounded-ap-pill bg-accent px-(--s-4) text-(length:--text-callout) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
            >
              <PlusCircle size={15} aria-hidden="true" />
              <span>{isOrganizerWorkspace ? "Mua thêm quyền" : "Mua thêm"}</span>
            </Link>

            {resourceOpen && (
              <div
                role="dialog"
                aria-label="Chi tiết tài nguyên tài khoản"
                data-testid="header-resource-popover"
                className="fixed left-3 right-3 top-16 z-50 sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-96 rounded-ap-xl bg-elevated p-4 shadow-ap-lg ring-1 ring-separator"
              >
                <div className="flex items-center justify-between border-b border-separator pb-2.5">
                  <span className="text-(length:--text-caption) font-medium uppercase tracking-wider text-label-tertiary">
                    Tài nguyên tài khoản
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void refreshEntitlements();
                      void refreshBalance();
                    }}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1 text-(length:--text-caption) font-medium text-accent hover:underline"
                  >
                    <RefreshCw size={12} className={passesLoading || walletLoading ? "animate-spin" : ""} />
                    <span>Làm mới</span>
                  </button>
                </div>

                <div className="mt-3 space-y-2.5 text-(length:--text-callout)">
                  {!isOrganizerWorkspace && (
                    <>
                      {/* Nhóm 1: AI Debate */}
                      <div className="rounded-ap-lg bg-accent-soft p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Swords size={15} className="text-accent" />
                            <span className="font-semibold text-label">Tranh biện AI</span>
                          </div>
                          {passesLoading && remainingPasses === null ? (
                            <Loader2 size={14} className="animate-spin text-accent" />
                          ) : passesError && remainingPasses === null ? (
                            <button
                              type="button"
                              onClick={() => void refreshEntitlements()}
                              className="inline-flex items-center gap-1 text-(length:--text-caption) font-medium text-ap-danger hover:underline"
                            >
                              <AlertCircle size={12} /> Không tải được • Thử lại
                            </button>
                          ) : (
                            <span className="text-(length:--text-callout) font-semibold tabular-nums text-accent">
                              {remainingPasses} lượt còn lại
                            </span>
                          )}
                        </div>

                        {remainingPasses !== null && (
                          <div className="mt-1.5 space-y-1 text-(length:--text-caption) text-label-secondary">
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
                              <p className="truncate text-label-secondary">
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
                            className="inline-flex min-h-9 items-center gap-1 text-(length:--text-caption) font-medium text-accent hover:underline"
                          >
                            <CreditCard size={12} />
                            <span>Mua thêm lượt</span>
                          </Link>
                        </div>
                      </div>

                      {/* Nhóm 2: Reward Points */}
                      <div className="space-y-2.5 rounded-ap-lg border border-ap-success/20 bg-ap-success/10 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Coins size={15} className="shrink-0 text-ap-success" />
                            <span className="font-semibold text-label">Điểm thưởng</span>
                          </div>
                          {walletLoading && rewardPoints === null ? (
                            <Loader2 size={14} className="animate-spin text-ap-success" />
                          ) : walletError && rewardPoints === null ? (
                            <button
                              type="button"
                              onClick={() => void refreshBalance()}
                              className="inline-flex items-center gap-1 text-(length:--text-caption) font-medium text-ap-danger hover:underline"
                            >
                              <AlertCircle size={12} /> Không tải được • Thử lại
                            </button>
                          ) : (
                            <span className="whitespace-nowrap text-(length:--text-callout) font-bold tabular-nums text-ap-success">
                              {rewardPoints !== null ? `${rewardPoints.toLocaleString("vi-VN")} điểm khả dụng` : "Không tải được"}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-(length:--text-caption) text-label-secondary">
                          {rewardPoints !== null && (
                            <span>
                              <strong>{redeemPassCost} điểm</strong> = 1 lượt AI (đổi được{" "}
                              <strong>{(redeemablePasses ?? 0).toLocaleString("vi-VN")} lượt</strong>)
                            </span>
                          )}
                          {rewardStatus && (rewardStatus.currentStreak ?? 0) > 0 && (
                            <span className="inline-flex items-center whitespace-nowrap rounded-full bg-ap-warning/15 px-2 py-0.5 text-[11px] font-semibold text-ap-warning">
                              Chuỗi {rewardStatus.currentStreak} ngày
                            </span>
                          )}
                        </div>

                        <div className="rounded-ap-md bg-elevated/75 px-2.5 py-2 text-[11px] leading-relaxed text-label-secondary">
                          <p>
                            <strong className="text-label">Điểm danh:</strong> Ngày 1{" "}
                            <strong className="text-ap-success">+100đ</strong> • Ngày 2+ liên tiếp{" "}
                            <strong className="text-ap-success">+200đ/ngày</strong>
                          </p>
                          <p className="text-label-tertiary">
                            Bỏ lỡ 1 ngày sẽ đặt lại chuỗi về mốc ngày 1.
                          </p>
                        </div>

                        {redeemFeedback && (
                          <p
                            role="status"
                            className={`text-(length:--text-caption) font-medium ${
                              redeemFeedback.type === "success" ? "text-ap-success" : "text-ap-danger"
                            }`}
                          >
                            {redeemFeedback.text}
                          </p>
                        )}

                        <div className={`grid gap-2 ${rewardStatus ? "grid-cols-2" : "grid-cols-1"}`}>
                          {rewardStatus && (
                            <button
                              type="button"
                              disabled={claimingDaily || !rewardStatus.canClaimDailyLogin}
                              onClick={() => void handleQuickClaimDaily()}
                              className={`inline-flex min-h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-ap-pill px-2.5 py-1.5 text-(length:--text-caption) font-semibold transition-opacity ${
                                rewardStatus.canClaimDailyLogin
                                  ? "cursor-pointer bg-accent text-accent-contrast hover:opacity-90"
                                  : "cursor-default bg-canvas-secondary text-label-secondary"
                              } disabled:opacity-60`}
                            >
                              {claimingDaily ? (
                                <Loader2 size={12} className="shrink-0 animate-spin" />
                              ) : (
                                <Gift size={12} className="shrink-0" />
                              )}
                              <span className="truncate">
                                {claimingDaily
                                  ? "Đang nhận..."
                                  : rewardStatus.canClaimDailyLogin
                                    ? `Điểm danh +${rewardStatus.dailyLoginAmount}đ`
                                    : "Đã điểm danh"}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={redeemingPass || (rewardPoints ?? 0) < redeemPassCost}
                            onClick={() => void handleQuickRedeemPass()}
                            className="inline-flex min-h-9 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-ap-pill bg-ap-success px-2.5 py-1.5 text-(length:--text-caption) font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {redeemingPass ? (
                              <Loader2 size={12} className="shrink-0 animate-spin" />
                            ) : (
                              <Swords size={12} className="shrink-0" />
                            )}
                            <span className="truncate">
                              {redeemingPass ? "Đang đổi..." : `Đổi ${redeemPassCost}đ → 1 lượt`}
                            </span>
                          </button>
                        </div>

                        <div className="flex justify-end border-t border-ap-success/15 pt-1.5">
                          <Link
                            to="/debater/payments?tab=rewards"
                            onClick={() => setResourceOpen(false)}
                            className="inline-flex min-h-7 items-center gap-1 text-(length:--text-caption) font-medium text-ap-success hover:underline"
                          >
                            <History size={12} />
                            <span>Xem lịch sử điểm thưởng</span>
                          </Link>
                        </div>
                      </div>

                      <div className="rounded-ap-lg border border-separator bg-canvas-secondary/60 px-3 py-2 text-(length:--text-caption)">
                        <Link
                          to={hasOrganizerAccess ? "/organizer/dashboard" : "/debater/payments?upgrade=organizer"}
                          onClick={() => setResourceOpen(false)}
                          className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline"
                        >
                          <Trophy size={13} />
                          <span>{hasOrganizerAccess ? "Chuyển sang Khu vực Người tổ chức" : "Trở thành Người tổ chức"}</span>
                        </Link>
                      </div>
                    </>
                  )}

                  {isOrganizerWorkspace && (
                    /* Nhóm Organizer: Quyền tổ chức */
                    <div className="rounded-ap-lg bg-ap-warning/10 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Trophy size={15} className="text-ap-warning" />
                          <span className="font-semibold text-label">Quyền tổ chức</span>
                        </div>
                        {organizerLoading && totalOrgRights === null ? (
                          <Loader2 size={14} className="animate-spin text-ap-warning" />
                        ) : organizerError && totalOrgRights === null ? (
                          <button
                            type="button"
                            onClick={() => void refreshEntitlements()}
                            className="inline-flex items-center gap-1 text-(length:--text-caption) font-medium text-ap-danger hover:underline"
                          >
                            <AlertCircle size={12} /> Không tải được • Thử lại
                          </button>
                        ) : (
                          <span className="text-(length:--text-callout) font-semibold tabular-nums text-ap-warning">
                            {totalOrgRights !== null ? `${totalOrgRights} quyền` : "Không tải được"}
                          </span>
                        )}
                      </div>
                      {totalOrgRights !== null && (
                        <div className="mt-1.5 flex items-center justify-between text-(length:--text-caption) text-label-secondary">
                          <span>Nhỏ: <strong>{scaleCounts.SMALL ?? 0}</strong></span>
                          <span>Trung bình: <strong>{scaleCounts.MEDIUM ?? 0}</strong></span>
                          <span>Lớn: <strong>{scaleCounts.LARGE ?? 0}</strong></span>
                        </div>
                      )}
                      <div className="mt-2">
                        <Link
                          to="/organizer/payments"
                          onClick={() => setResourceOpen(false)}
                          className="inline-flex min-h-9 items-center gap-1 text-(length:--text-caption) font-medium text-ap-warning hover:underline"
                        >
                          <PlusCircle size={12} />
                          <span>Mua gói tổ chức</span>
                        </Link>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-separator pt-3">
                  <Link
                    to={isOrganizerWorkspace ? "/organizer/payments" : "/debater/payments?tab=debater"}
                    onClick={() => setResourceOpen(false)}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-ap-pill bg-accent px-3 text-(length:--text-callout) font-medium text-accent-contrast transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
                  >
                    <CreditCard size={13} />
                    <span>{isOrganizerWorkspace ? "Mua thêm quyền" : "Mua thêm"}</span>
                  </Link>
                  <Link
                    to={isOrganizerWorkspace ? "/organizer/payments?tab=payment-history" : "/debater/payments?tab=payment-history"}
                    onClick={() => setResourceOpen(false)}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-ap-pill bg-canvas-secondary px-3 text-(length:--text-callout) font-medium text-label transition-colors hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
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
            <Sun size={19} className="text-ap-warning" aria-hidden="true" />
          ) : (
            <Moon size={19} aria-hidden="true" />
          )}
        </button>

        <NotificationBell />

        <div className="pl-1">
          <UserAvatarDropdown />
        </div>
      </div>
    </header>
  );
};

export default DashboardHeader;
