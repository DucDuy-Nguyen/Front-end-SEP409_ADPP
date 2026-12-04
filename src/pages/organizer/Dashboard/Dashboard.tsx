import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Award, CheckCircle2, ChevronRight, ClipboardCheck, Clock, Gavel, RefreshCw, ShieldAlert, ShieldCheck, Trophy } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import organizerVerificationApi from "../../../api/organizerVerificationApi";
import { AuthContext } from "../../../context/AuthContext";
import { OrganizerCompetitionItem } from "../../../types";
import { badge, errorMessage, roleLabel, statusLabel, surface } from "../shared/organizerUi";

const STATUS_ORDER = ["Draft", "OpenRegistration", "RegistrationClosed", "Ongoing", "Completed", "Cancelled"];

/** /organizer/dashboard: numbers from GET /api/organizer/competitions. */
const OrganizerDashboard: React.FC = () => {
  const auth = useContext(AuthContext);
  const currentUser = auth?.user ?? null;
  const [items, setItems] = useState<OrganizerCompetitionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [verificationState, setVerificationState] = useState<{
    status: string;
    canJudgeMatches: boolean;
  } | null>(() =>
    currentUser
      ? {
          status: String(currentUser.organizerVerificationStatus || "Unverified"),
          canJudgeMatches: Boolean(currentUser.canJudgeMatches),
        }
      : null
  );

  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    organizerVerificationApi
      .getMine()
      .then((res) => {
        if (cancelled || !res?.success || !res.data) return;
        setVerificationState({
          status: String(res.data.verificationStatus || currentUser.organizerVerificationStatus || "Unverified"),
          canJudgeMatches: Boolean(res.data.canJudgeMatches),
        });
      })
      .catch(() => {
        // Fallback to user profile info already in AuthContext
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await organizerApi.getMyCompetitions();
      if (res?.success) setItems(Array.isArray(res.data) ? res.data : []);
      else setError(res?.message || "Không tải được số liệu.");
    } catch (err) {
      setError(errorMessage(err, "Không tải được số liệu."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const byStatus = new Map<string, number>();
    let pending = 0;
    let awaiting = 0;
    for (const c of items) {
      byStatus.set(String(c.status), (byStatus.get(String(c.status)) ?? 0) + 1);
      pending += c.pendingRegistrations ?? 0;
      awaiting += c.matchesAwaitingReview ?? 0;
    }
    const statuses = [...byStatus.entries()].sort(
      ([a], [b]) => (STATUS_ORDER.indexOf(a) + 1 || 99) - (STATUS_ORDER.indexOf(b) + 1 || 99)
    );
    // The list has no creation date; a higher id is a newer competition
    const recent = [...items].sort((a, b) => b.competitionId - a.competitionId).slice(0, 5);
    return { statuses, pending, awaiting, recent };
  }, [items]);

  const tile = `${surface} flex flex-col gap-(--s-2) p-(--s-5)`;

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-6) pb-(--s-8)">
      <section className="space-y-(--s-2) pt-(--s-4)">
        <h1 className="text-(length:--text-hero) font-bold leading-(--leading-tight) tracking-(--tracking-display)">Tổng quan</h1>
        <p className="text-(length:--text-body) text-label-secondary">Các giải bạn làm chủ giải hoặc giám khảo.</p>
      </section>

      {verificationState && (() => {
        const key = verificationState.status.toLowerCase();
        const isVerified = key === "verified" || key === "approved";
        const isTier2 = isVerified && verificationState.canJudgeMatches;
        const isTier1 = isVerified && !verificationState.canJudgeMatches;
        const isPending = key === "pending" || key === "submitted";
        const isRevision = key === "needsrevision" || key === "needs_revision";
        const isRejected = key === "rejected";

        if (isTier2) {
          return (
            <section
              data-testid="organizer-verification-banner"
              data-tier="tier2"
              className="flex flex-col gap-(--s-3) rounded-ap-xl border border-emerald-200/80 bg-emerald-50/70 p-(--s-4) sm:flex-row sm:items-center sm:justify-between dark:border-emerald-800/60 dark:bg-emerald-950/30"
            >
              <div className="flex items-start gap-(--s-3)">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                  <Award size={20} aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      <CheckCircle2 size={12} aria-hidden="true" /> Xác minh Bậc 2
                    </span>
                    <h2 className="text-(length:--text-callout) font-bold text-emerald-950 dark:text-emerald-100">
                      Đã xác minh — Đủ quyền tạo giải &amp; chấm điểm
                    </h2>
                  </div>
                  <p className="text-(length:--text-caption) text-emerald-800/90 dark:text-emerald-200/80">
                    Tài khoản của bạn có đầy đủ quyền tạo, quản lý giải đấu và trực tiếp chấm điểm / ghi đè kết quả AI.
                  </p>
                </div>
              </div>
              <Link
                to="/organizer/verification"
                className="inline-flex min-h-9 shrink-0 items-center gap-1 self-start rounded-ap-pill bg-white px-3.5 text-(length:--text-caption) font-semibold text-emerald-800 shadow-xs transition-colors hover:bg-emerald-100/80 sm:self-center dark:bg-emerald-900/50 dark:text-emerald-200"
              >
                Xem xác minh <ChevronRight size={14} aria-hidden="true" />
              </Link>
            </section>
          );
        }

        if (isTier1) {
          return (
            <section
              data-testid="organizer-verification-banner"
              data-tier="tier1"
              className="flex flex-col gap-(--s-3) rounded-ap-xl border border-blue-200/80 bg-[#EAF2FF]/70 p-(--s-4) sm:flex-row sm:items-center sm:justify-between dark:border-blue-800/60 dark:bg-blue-950/30"
            >
              <div className="flex items-start gap-(--s-3)">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-[#0B5ED7] dark:bg-blue-900/60 dark:text-blue-300">
                  <ShieldCheck size={20} aria-hidden="true" />
                </div>
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0B5ED7] px-2.5 py-0.5 text-[11px] font-bold text-white">
                      <CheckCircle2 size={12} aria-hidden="true" /> Xác minh Bậc 1
                    </span>
                    <h2 className="text-(length:--text-callout) font-bold text-slate-900 dark:text-blue-100">
                      Đã xác minh — Đủ quyền tạo giải
                    </h2>
                  </div>
                  <p className="text-(length:--text-caption) text-slate-600 dark:text-blue-200/80">
                    Bạn đã đủ quyền tạo và quản lý giải đấu (chốt kết quả theo AI). Nâng cấp Bậc 2 để có thêm quyền chấm điểm / ghi đè AI.
                  </p>
                </div>
              </div>
              <Link
                to="/organizer/verification"
                className="inline-flex min-h-9 shrink-0 items-center gap-1 self-start rounded-ap-pill bg-[#0B5ED7] px-3.5 text-(length:--text-caption) font-semibold text-white shadow-xs transition-colors hover:bg-[#0a4fb4] sm:self-center"
              >
                Nâng cấp Bậc 2 <ChevronRight size={14} aria-hidden="true" />
              </Link>
            </section>
          );
        }

        return (
          <section
            data-testid="organizer-verification-banner"
            data-tier="unverified"
            className="flex flex-col gap-(--s-3) rounded-ap-xl border border-amber-200/80 bg-amber-50/70 p-(--s-4) sm:flex-row sm:items-center sm:justify-between dark:border-amber-800/60 dark:bg-amber-950/30"
          >
            <div className="flex items-start gap-(--s-3)">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
                {isPending ? <Clock size={20} aria-hidden="true" /> : <ShieldAlert size={20} aria-hidden="true" />}
              </div>
              <div className="space-y-0.5">
                <h2 className="text-(length:--text-callout) font-bold text-amber-950 dark:text-amber-100">
                  {isPending
                    ? "Hồ sơ xác minh Ban tổ chức đang chờ duyệt"
                    : isRevision
                      ? "Hồ sơ xác minh Ban tổ chức cần bổ sung"
                      : isRejected
                        ? "Hồ sơ xác minh Ban tổ chức bị từ chối"
                        : "Tài khoản chưa xác minh Ban tổ chức"}
                </h2>
                <p className="text-(length:--text-caption) text-amber-800/90 dark:text-amber-200/80">
                  {isPending
                    ? "Quản trị viên đang thẩm định hồ sơ của bạn. Sau khi duyệt Bậc 1 bạn sẽ đủ quyền tạo giải; Bậc 2 để thêm quyền chấm điểm."
                    : "Hoàn tất xác minh Bậc 1 để mở quyền tạo giải đấu, hoặc Bậc 2 để có thêm quyền chấm điểm / ghi đè AI."}
                </p>
              </div>
            </div>
            <Link
              to="/organizer/verification"
              className="inline-flex min-h-9 shrink-0 items-center gap-1 self-start rounded-ap-pill bg-amber-600 px-3.5 text-(length:--text-caption) font-semibold text-white shadow-xs transition-colors hover:bg-amber-700 sm:self-center"
            >
              {isPending ? "Xem hồ sơ" : "Xác minh ngay"} <ChevronRight size={14} aria-hidden="true" />
            </Link>
          </section>
        );
      })()}

      {error && (
        <div role="alert" className="flex items-center justify-between gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <span className="flex items-center gap-(--s-2)">
            <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={() => void load()} className="cursor-pointer font-medium text-accent hover:underline">
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div role="status" className={`${surface} flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
          <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Đang tải...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-(--s-4) sm:grid-cols-3">
            <div className={tile}>
              <span className="flex items-center gap-(--s-2) text-(length:--text-callout) text-label-secondary">
                <Trophy size={16} aria-hidden="true" /> Tổng số giải
              </span>
              <span className="text-(length:--text-section) font-semibold tabular-nums" data-testid="stat-total">
                {items.length}
              </span>
            </div>
            <div className={tile}>
              <span className="flex items-center gap-(--s-2) text-(length:--text-callout) text-label-secondary">
                <ClipboardCheck size={16} aria-hidden="true" /> Đăng ký chờ duyệt
              </span>
              <span className="text-(length:--text-section) font-semibold tabular-nums" data-testid="stat-pending">
                {stats.pending}
              </span>
            </div>
            <Link
              to="/organizer/judging"
              className={`${tile} transition-shadow duration-(--t-base) hover:shadow-ap-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30`}
            >
              <span className="flex items-center justify-between gap-(--s-2) text-(length:--text-callout) text-label-secondary">
                <span className="flex items-center gap-(--s-2)">
                  <Gavel size={16} aria-hidden="true" /> Trận chờ chấm
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </span>
              <span
                className={`text-(length:--text-section) font-semibold tabular-nums ${stats.awaiting > 0 ? "text-ap-danger" : ""}`}
                data-testid="stat-awaiting"
              >
                {stats.awaiting}
              </span>
            </Link>
          </div>

          {stats.statuses.length > 0 && (
            <section aria-labelledby="by-status" className={`${surface} p-(--s-5)`}>
              <h2 id="by-status" className="mb-(--s-3) text-(length:--text-headline) font-semibold">
                Theo trạng thái
              </h2>
              <ul className="flex flex-wrap gap-(--s-2)">
                {stats.statuses.map(([s, n]) => (
                  <li key={s} className={`${badge} bg-canvas-secondary py-1 text-(length:--text-callout) text-label`}>
                    {statusLabel(s)} <span className="font-semibold tabular-nums">{n}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="recent" className={`${surface} overflow-hidden`}>
            <div className="flex items-center justify-between px-(--s-5) pt-(--s-5)">
              <h2 id="recent" className="text-(length:--text-headline) font-semibold">
                Giải gần đây
              </h2>
              <Link to="/organizer/competitions" className="text-(length:--text-callout) font-medium text-accent hover:underline">
                Xem tất cả ›
              </Link>
            </div>
            {stats.recent.length === 0 ? (
              <p className="p-(--s-6) text-center text-label-secondary">Chưa có giải nào.</p>
            ) : (
              <ul className="mt-(--s-3) divide-y divide-separator">
                {stats.recent.map((c) => (
                  <li key={c.competitionId}>
                    <Link
                      to={`/organizer/competitions/${c.competitionId}`}
                      className="flex items-center justify-between gap-(--s-3) px-(--s-5) py-(--s-3) transition-colors hover:bg-canvas-secondary focus-visible:bg-canvas-secondary focus-visible:outline-none"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{c.title}</span>
                        <span className="text-(length:--text-caption) text-label-secondary">
                          {statusLabel(c.status)} · {roleLabel(c.myRole)}
                        </span>
                      </span>
                      {(c.matchesAwaitingReview ?? 0) > 0 && (
                        <span className={`${badge} shrink-0 bg-ap-danger text-white`}>{c.matchesAwaitingReview} chờ chấm</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
};

export default OrganizerDashboard;
