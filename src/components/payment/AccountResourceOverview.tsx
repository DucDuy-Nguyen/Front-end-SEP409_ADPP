import React from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarClock,
  Coins,
  Lightbulb,
  Sparkles,
  Swords,
  Trophy,
} from "lucide-react";
import { useCredit } from "../../hooks/useCredit";
import aiOpponent3D from "../../assets/images/ai-opponent-3d.webp";
import aiCoaching3D from "../../assets/images/ai-coaching-3d.webp";
import competition3D from "../../assets/images/competition-3d.webp";

export interface AccountResourceOverviewProps {
  variant?: "dashboard" | "payments";
  workspace?: "debater" | "organizer";
  onOpenPaymentTab?: (tab: "debater" | "custom" | "organizer" | "payment-history" | "usage-history" | "rewards") => void;
}

const AI_HINT_POINT_COST = 5;

export const AccountResourceOverview: React.FC<AccountResourceOverviewProps> = ({
  variant = "dashboard",
  workspace = "debater",
  onOpenPaymentTab,
}) => {
  const isOrganizerWorkspace = workspace === "organizer";
  const {
    balance,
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

  const isLoadingPasses = passesLoading && debatePasses === null;
  const isLoadingWallet = walletLoading && balance === null;
  const isLoadingOrg = organizerLoading && organizerEntitlements === null;

  const remainingPasses = debatePasses?.totalRemainingPasses ?? 0;
  const totalGrantedPasses = debatePasses?.totalGrantedPasses ?? 0;
  const totalUsedPasses =
    debatePasses?.totalUsedPasses ?? Math.max(0, totalGrantedPasses - remainingPasses);
  const purchasedPasses = debatePasses?.totalPurchasedPasses ?? 0;
  const adminGrantedPasses = debatePasses?.totalAdminGrantedPasses ?? 0;
  const expiringSoonPasses = debatePasses?.expiringSoonPasses ?? 0;

  const totalOrgRights = organizerEntitlements?.totalRemainingRights ?? 0;
  const totalOrgGranted = organizerEntitlements?.totalGrantedRights ?? totalOrgRights;
  const totalOrgUsed =
    organizerEntitlements?.totalUsedRights ?? Math.max(0, totalOrgGranted - totalOrgRights);
  const scaleCounts = organizerEntitlements?.remainingByScale ?? {};

  const rewardBalance = balance ?? 0;
  const estimatedHints = Math.floor(rewardBalance / AI_HINT_POINT_COST);

  const debateProgressPct =
    totalGrantedPasses > 0
      ? Math.min(100, Math.round((remainingPasses / totalGrantedPasses) * 100))
      : null;

  const activeDebatePackages = (debatePasses?.entitlements ?? []).slice(0, variant === "payments" ? 4 : 2);
  const activeOrgPackages = (organizerEntitlements?.entitlements ?? []).slice(0, 2);

  return (
    <section aria-label="Tài nguyên của bạn" className="space-y-4">
      {variant === "dashboard" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Tài nguyên của bạn
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Đồng bộ trực tiếp từ hệ thống: lượt AI Debate, gợi ý AI Hint, quyền tổ chức và điểm thưởng.
            </p>
          </div>
          <Link
            to={isOrganizerWorkspace ? "/organizer/payments" : "/debater/payments"}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-indigo-600 hover:text-indigo-700 dark:text-cyan-400"
          >
            <span>Quản lý gói &amp; lịch sử</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      <div
        className={`grid grid-cols-1 gap-4 ${
          isOrganizerWorkspace ? "max-w-2xl" : "sm:grid-cols-2 lg:grid-cols-3"
        }`}
      >
        {!isOrganizerWorkspace && (
        <>
        {/* Card 1: AI Debate */}
        <div
          data-testid="resource-card-ai-debate"
          className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-indigo-200/80 bg-indigo-50/75 p-5 shadow-xs dark:border-indigo-800/50 dark:bg-indigo-950/30"
        >
          <img
            src={aiOpponent3D}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -top-3 h-20 w-20 object-contain opacity-25 dark:opacity-20"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                <Swords className="h-4 w-4" />
                AI Debate
              </span>
              {activeDebatePackages.length > 0 && (
                <span className="rounded-full bg-indigo-600/10 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300">
                  Đang sở hữu
                </span>
              )}
            </div>

            {isLoadingPasses ? (
              <div className="mt-3 h-9 w-28 animate-pulse rounded-xl bg-indigo-200/60 dark:bg-indigo-900/60" />
            ) : passesError && debatePasses === null ? (
              <div className="mt-2 space-y-1">
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Không tải được số lượt
                </p>
                <button
                  type="button"
                  onClick={() => void refreshEntitlements()}
                  className="text-[11px] font-semibold text-indigo-700 underline dark:text-cyan-400"
                >
                  Thử lại
                </button>
              </div>
            ) : (
              <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {remainingPasses}{" "}
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  lượt còn lại
                </span>
              </p>
            )}

            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
              <span>
                Đã cấp: <strong className="tabular-nums">{totalGrantedPasses}</strong>
              </span>
              <span>
                Đã dùng: <strong className="tabular-nums">{totalUsedPasses}</strong>
              </span>
              {purchasedPasses > 0 && (
                <span>
                  Đã mua: <strong className="tabular-nums">{purchasedPasses}</strong>
                </span>
              )}
              {adminGrantedPasses > 0 && (
                <span>
                  Tặng/Cấp: <strong className="tabular-nums">{adminGrantedPasses}</strong>
                </span>
              )}
            </div>

            {debateProgressPct !== null && (
              <div className="mt-3">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-200/70 dark:bg-indigo-900/60">
                  <div
                    className="h-full rounded-full bg-indigo-600 dark:bg-cyan-400 transition-all"
                    style={{ width: `${debateProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            {expiringSoonPasses > 0 && (
              <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <CalendarClock className="h-3.5 w-3.5" />
                {expiringSoonPasses} lượt sắp hết hạn (trong 7 ngày)
              </p>
            )}

            {variant === "payments" && activeDebatePackages.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-indigo-200/60 pt-2.5 dark:border-indigo-800/50">
                {activeDebatePackages.map((item) => (
                  <div
                    key={item.entitlementId}
                    className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-300"
                  >
                    <span className="truncate font-medium">
                      {item.packageName || item.packageCode || "Lượt tự do"}
                      {item.expiresAt
                        ? ` (HSD: ${new Date(item.expiresAt).toLocaleDateString("vi-VN")})`
                        : " (Không thời hạn)"}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {item.remainingUses}/{item.grantedUses}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="relative z-10 mt-4 pt-1">
            {onOpenPaymentTab ? (
              <button
                type="button"
                onClick={() => onOpenPaymentTab("debater")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-800 dark:text-cyan-400"
              >
                <span>Mua thêm lượt</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <Link
                to="/debater/payments?tab=debater"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-800 dark:text-cyan-400"
              >
                <span>Mua thêm lượt</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>

        {/* Card 2: AI Hint */}
        <div
          data-testid="resource-card-ai-hint"
          className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-cyan-200/80 bg-cyan-50/75 p-5 shadow-xs dark:border-cyan-800/50 dark:bg-cyan-950/25"
        >
          <img
            src={aiCoaching3D}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -top-3 h-20 w-20 object-contain opacity-25 dark:opacity-20"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
                <Lightbulb className="h-4 w-4" />
                Gợi ý AI Hint
              </span>
              <span className="rounded-full bg-cyan-600/10 px-2.5 py-0.5 text-[10px] font-bold text-cyan-800 dark:bg-cyan-400/15 dark:text-cyan-300">
                {AI_HINT_POINT_COST} điểm / lần
              </span>
            </div>

            {isLoadingWallet ? (
              <div className="mt-3 h-9 w-28 animate-pulse rounded-xl bg-cyan-200/60 dark:bg-cyan-900/60" />
            ) : (
              <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                ~{estimatedHints.toLocaleString("vi-VN")}{" "}
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  lần khả dụng
                </span>
              </p>
            )}

            <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              AI Hint trừ trực tiếp <strong>{AI_HINT_POINT_COST} điểm thưởng</strong> mỗi lần yêu cầu gợi ý lập luận trong trận.
            </p>
          </div>

          <div className="relative z-10 mt-4 pt-1">
            {onOpenPaymentTab ? (
              <button
                type="button"
                onClick={() => onOpenPaymentTab("rewards")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-800 hover:text-cyan-900 dark:text-cyan-300"
              >
                <span>Nhận thêm điểm thưởng</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <Link
                to="/debater/payments?tab=rewards"
                className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-800 hover:text-cyan-900 dark:text-cyan-300"
              >
                <span>Nhận thêm điểm thưởng</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
        </>
        )}

        {isOrganizerWorkspace && (
        /* Card 3: Organizer Rights */
        <div
          data-testid="resource-card-organizer"
          className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-amber-200/80 bg-amber-50/75 p-5 shadow-xs dark:border-amber-800/50 dark:bg-amber-950/25"
        >
          <img
            src={competition3D}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 -top-3 h-20 w-20 object-contain opacity-25 dark:opacity-20"
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                <Trophy className="h-4 w-4" />
                Quyền tổ chức
              </span>
              {activeOrgPackages.length > 0 && (
                <span className="rounded-full bg-amber-600/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                  Đang hoạt động
                </span>
              )}
            </div>

            {isLoadingOrg ? (
              <div className="mt-3 h-9 w-28 animate-pulse rounded-xl bg-amber-200/60 dark:bg-amber-900/60" />
            ) : organizerError && organizerEntitlements === null ? (
              <div className="mt-2 space-y-1">
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Không tải được quyền
                </p>
                <button
                  type="button"
                  onClick={() => void refreshEntitlements()}
                  className="text-[11px] font-semibold text-amber-800 underline dark:text-amber-300"
                >
                  Thử lại
                </button>
              </div>
            ) : (
              <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {totalOrgRights}{" "}
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  quyền
                </span>
              </p>
            )}

            <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
              {(["SMALL", "MEDIUM", "LARGE"] as const).map((scale) => (
                <div
                  key={scale}
                  className="rounded-xl bg-white/85 px-2 py-1 dark:bg-slate-900/75"
                >
                  <span className="block text-[10px] font-semibold text-slate-500">{scale}</span>
                  <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                    {scaleCounts[scale] ?? 0}
                  </span>
                </div>
              ))}
            </div>

            {totalOrgUsed > 0 && (
              <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300">
                Đã sử dụng: <strong>{totalOrgUsed}</strong>/{totalOrgGranted} quyền
              </p>
            )}
          </div>

          <div className="relative z-10 mt-4 pt-1">
            {totalOrgRights > 0 ? (
              <Link
                to="/organizer/competitions"
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-900 dark:text-amber-300"
              >
                <span>Tổ chức cuộc thi</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : onOpenPaymentTab ? (
              <button
                type="button"
                onClick={() => onOpenPaymentTab("organizer")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-900 dark:text-amber-300"
              >
                <span>Mua gói Organizer</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <Link
                to="/organizer/payments"
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-900 dark:text-amber-300"
              >
                <span>Mua gói Organizer</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
        )}

        {!isOrganizerWorkspace && (
        <div
          data-testid="resource-card-reward-points"
          className="relative flex flex-col justify-between overflow-hidden rounded-3xl border border-emerald-200/80 bg-emerald-50/75 p-5 shadow-xs dark:border-emerald-800/50 dark:bg-emerald-950/25"
        >
          <div className="relative z-10">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                <Coins className="h-4 w-4" />
                Điểm thưởng
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300">
                <Sparkles className="h-3 w-3" />
                Reward Wallet
              </span>
            </div>

            {isLoadingWallet ? (
              <div className="mt-3 h-9 w-28 animate-pulse rounded-xl bg-emerald-200/60 dark:bg-emerald-900/60" />
            ) : walletError && balance === null ? (
              <div className="mt-2 space-y-1">
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Không tải được điểm
                </p>
                <button
                  type="button"
                  onClick={() => void refreshBalance()}
                  className="text-[11px] font-semibold text-emerald-800 underline dark:text-emerald-300"
                >
                  Thử lại
                </button>
              </div>
            ) : (
              <p className="mt-2 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                {rewardBalance.toLocaleString("vi-VN")}{" "}
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  điểm
                </span>
              </p>
            )}

            <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              Điểm thưởng dùng cho AI Hint. Không phải tiền thật, tách biệt hoàn toàn với lượt AI Debate.
            </p>
          </div>

          <div className="relative z-10 mt-4 pt-1">
            {onOpenPaymentTab ? (
              <button
                type="button"
                onClick={() => onOpenPaymentTab("rewards")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-900 dark:text-emerald-300"
              >
                <span>Xem lịch sử điểm thưởng</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <Link
                to="/debater/payments?tab=rewards"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-900 dark:text-emerald-300"
              >
                <span>Xem lịch sử điểm thưởng</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
        )}
      </div>
    </section>
  );
};

export default AccountResourceOverview;
