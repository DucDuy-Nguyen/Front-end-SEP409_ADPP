import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronRight, ClipboardCheck, Gavel, RefreshCw, Trophy } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import { OrganizerCompetitionItem } from "../../../types";
import { badge, errorMessage, roleLabel, statusLabel, surface } from "../shared/organizerUi";

const STATUS_ORDER = ["Draft", "OpenRegistration", "RegistrationClosed", "Ongoing", "Completed", "Cancelled"];

/** /organizer/dashboard: numbers from GET /api/organizer/competitions. */
const OrganizerDashboard: React.FC = () => {
  const [items, setItems] = useState<OrganizerCompetitionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
