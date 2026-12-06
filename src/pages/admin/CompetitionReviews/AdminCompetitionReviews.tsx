import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, ChevronLeft, ChevronRight, Loader2, Search } from "lucide-react";
import adminApi from "../../../api/adminApi";
import AppToast from "../../../components/common/AppToast";
import CompetitionCover from "../../../components/competition/cover/CompetitionCover";
import { useDebounce } from "../../../hooks/useDebounce";
import { useNotificationCreated } from "../../../hooks/useNotificationCreated";
import { useCompetitionUpdated } from "../../../hooks/useCompetitionStarted";
import type { AdminCompetitionReviewItem, AdminCompetitionReviewList, AdminReviewStatusFilter } from "../../../types/competitionReview.types";
import { formatLocalDateTime } from "../../../utils/competitionTime";
import { approvalLabel, approvalTone, hoursUntil } from "../../../utils/competitionReview";
import { badge, errorMessage, fieldClass, secondaryBtn, surface, typeLabel } from "../../organizer/shared/organizerUi";

const PAGE_SIZE = 20;

const TABS: { id: AdminReviewStatusFilter; label: string }[] = [
  { id: "Pending", label: "Chờ duyệt" },
  { id: "Approved", label: "Đã duyệt" },
  { id: "Rejected", label: "Từ chối" },
  { id: "All", label: "Tất cả" },
];

/** The "Hạn dự kiến" cell: red and "Quá hạn" when overdue, orange when less than 24 hours are left. */
export const DeadlineCell: React.FC<{ item: Pick<AdminCompetitionReviewItem, "approvalStatus" | "expectedReviewBy" | "isOverdue"> }> = ({ item }) => {
  if (!item.expectedReviewBy) return <span className="text-label-tertiary">—</span>;
  const text = formatLocalDateTime(item.expectedReviewBy);
  if (item.approvalStatus !== "Pending") return <span>{text}</span>;
  if (item.isOverdue) {
    return (
      <span data-testid="deadline-overdue" className="font-medium text-ap-danger">
        {text} <span className={`${badge} bg-ap-danger/10`}>Quá hạn</span>
      </span>
    );
  }
  const left = hoursUntil(item.expectedReviewBy);
  if (left !== null && left < 24) {
    return (
      <span data-testid="deadline-soon" className="font-medium text-ap-warning">
        {text}
      </span>
    );
  }
  return <span>{text}</span>;
};

/** /admin/competition-reviews: the queue of competitions waiting for approval. */
const AdminCompetitionReviews: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState<AdminReviewStatusFilter>("Pending");
  const [keyword, setKeyword] = useState("");
  const debounced = useDebounce(keyword, 350);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminCompetitionReviewList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState((location.state as { notice?: string } | null)?.notice ?? "");
  // A late answer of an older query must not overwrite the current one
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.getCompetitionReviews({ status: tab, keyword: debounced.trim(), page, pageSize: PAGE_SIZE });
      if (id !== requestId.current) return;
      if (res?.success && res.data) setData(res.data);
      else setError(res?.message || "Không tải được danh sách.");
    } catch (err) {
      if (id === requestId.current) setError(errorMessage(err, "Không tải được danh sách."));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [tab, debounced, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useNotificationCreated((n) => {
    if (n.type === "COMPETITION_REVIEW_SUBMITTED") {
      void load();
    }
  });

  useCompetitionUpdated((e) => {
    if (e.kind === "review" || e.kind === "status" || e.kind === "cancelled") {
      void load();
    }
  });

  useEffect(() => {
    setPage(1);
  }, [tab, debounced]);

  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.totalCount ?? 0) / PAGE_SIZE));
  const open = (id: number) => navigate(`/admin/competition-reviews/${id}`);

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-5) pb-(--s-8)">
      <header className="space-y-(--s-1) pt-(--s-4)">
        <h1 className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">Duyệt giải đấu</h1>
        <p className="text-(length:--text-callout) text-label-secondary">
          {data ? (
            <>
              <span className="tabular-nums">{data.pendingCount}</span> giải đang chờ duyệt
              {data.overdueCount > 0 && (
                <>
                  {" · "}
                  <span className="font-medium tabular-nums text-ap-danger">{data.overdueCount} quá hạn</span>
                </>
              )}
            </>
          ) : (
            "Giải mới tạo phải được duyệt mới mở được đăng ký."
          )}
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
        <div role="tablist" aria-label="Lọc theo trạng thái duyệt" className="flex gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                tab === t.id ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="relative block w-full sm:w-80">
          <span className="sr-only">Tìm theo tên giải, tên hoặc email ban tổ chức</span>
          <Search size={16} className="pointer-events-none absolute left-(--s-4) top-1/2 -translate-y-1/2 text-label-tertiary" aria-hidden="true" />
          <input
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tên giải, tên hoặc email ban tổ chức"
            className={`${fieldClass} pl-10`}
          />
        </label>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" onClick={() => void load()} className={secondaryBtn}>
            Thử lại
          </button>
        </div>
      )}

      <div className={`${surface} overflow-x-auto`}>
        {loading && !data ? (
          <div role="status" className="flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary">
            <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Đang tải...
          </div>
        ) : items.length === 0 ? (
          <p className="py-(--s-8) text-center text-(length:--text-callout) text-label-secondary">
            {tab === "Pending" ? "Không có giải nào đang chờ duyệt." : "Không có giải nào."}
          </p>
        ) : (
          <table className="w-full min-w-[820px] text-left text-(length:--text-callout)">
            <thead className="border-b border-separator text-(length:--text-caption) text-label-secondary">
              <tr>
                <th scope="col" className="px-(--s-4) py-(--s-3) font-medium">Giải</th>
                <th scope="col" className="px-(--s-4) py-(--s-3) font-medium">Ban tổ chức</th>
                <th scope="col" className="px-(--s-4) py-(--s-3) font-medium">Gửi lúc</th>
                <th scope="col" className="px-(--s-4) py-(--s-3) font-medium">Hạn dự kiến</th>
                <th scope="col" className="px-(--s-4) py-(--s-3) font-medium">Ngày mở đăng ký</th>
                <th scope="col" className="px-(--s-4) py-(--s-3) text-right font-medium">Giấy tờ</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-separator ${loading ? "opacity-60" : ""}`}>
              {items.map((c) => (
                <tr
                  key={c.competitionId}
                  data-testid="review-row"
                  onClick={() => open(c.competitionId)}
                  className="cursor-pointer transition-colors duration-(--t-fast) hover:bg-canvas-secondary"
                >
                  <td className="px-(--s-4) py-(--s-3)">
                    <div className="flex items-start gap-(--s-3)">
                    <CompetitionCover imageUrl={c.imageUrl} title={c.title} size="thumb" className="aspect-video w-16 shrink-0 rounded-ap-sm" />
                    <div className="min-w-0">
                    <Link
                      to={`/admin/competition-reviews/${c.competitionId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium text-label hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                    >
                      {c.title}
                    </Link>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{typeLabel(c.competitionType)}</span>
                      {c.approvalStatus !== "Pending" && <span className={`${badge} ${approvalTone(c.approvalStatus)}`}>{approvalLabel(c.approvalStatus)}</span>}
                    </div>
                    </div>
                    </div>
                  </td>
                  <td className="px-(--s-4) py-(--s-3)">
                    <p className="font-medium">{c.organizerName}</p>
                    <p className="text-(length:--text-caption) text-label-secondary">{c.organizerEmail}</p>
                  </td>
                  <td className="px-(--s-4) py-(--s-3) text-label-secondary">{formatLocalDateTime(c.submittedAt) || "—"}</td>
                  <td className="px-(--s-4) py-(--s-3)">
                    <DeadlineCell item={c} />
                  </td>
                  <td className="px-(--s-4) py-(--s-3) text-label-secondary">{formatLocalDateTime(c.registrationStart) || "—"}</td>
                  <td className="px-(--s-4) py-(--s-3) text-right tabular-nums">{c.documentCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-(--s-3)">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} aria-label="Trang trước" className={`${secondaryBtn} !px-3`}>
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <span className="text-(length:--text-callout) tabular-nums text-label-secondary">
            Trang {page}/{totalPages}
          </span>
          <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages} aria-label="Trang sau" className={`${secondaryBtn} !px-3`}>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default AdminCompetitionReviews;
