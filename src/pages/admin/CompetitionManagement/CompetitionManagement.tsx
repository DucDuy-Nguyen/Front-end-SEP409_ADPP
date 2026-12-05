import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ChevronLeft, ChevronRight, ClipboardCheck, EyeOff, Loader2, Lock, MoreHorizontal, Search } from "lucide-react";
import adminApi from "../../../api/adminApi";
import AppToast from "../../../components/common/AppToast";
import CompetitionCover from "../../../components/competition/cover/CompetitionCover";
import CompetitionStatusBadge from "../../../components/competition/common/CompetitionStatusBadge";
import ModerationDialog, { MODERATION_COPY, runModeration, type CompetitionModerationAction } from "../../../components/competition/moderation/ModerationDialog";
import VisibilityBadge from "../../../components/competition/moderation/VisibilityBadge";
import { useDebounce } from "../../../hooks/useDebounce";
import type { AdminCompetitionList, AdminCompetitionListItem, AdminCompetitionModeration, AdminCompetitionVisibility } from "../../../types/adminCompetition.types";
import { approvalLabel, approvalTone } from "../../../utils/competitionReview";
import { formatLocalDateTime } from "../../../utils/competitionTime";
import { badge, errorMessage, fieldClass, secondaryBtn, surface, typeLabel } from "../../organizer/shared/organizerUi";

const PAGE_SIZE = 20;

const STATUS_OPTIONS = [
  ["", "Mọi trạng thái giải"],
  ["Draft", "Bản nháp"],
  ["OpenRegistration", "Đang mở đăng ký"],
  ["RegistrationClosed", "Đã đóng đăng ký"],
  ["Ongoing", "Đang diễn ra"],
  ["Completed", "Đã hoàn thành"],
  ["Cancelled", "Đã hủy"],
] as const;

const APPROVAL_OPTIONS = [
  ["", "Mọi trạng thái duyệt"],
  ["NotSubmitted", "Chưa gửi duyệt"],
  ["Pending", "Chờ duyệt"],
  ["Approved", "Đã duyệt"],
  ["Rejected", "Bị từ chối"],
] as const;

const TYPE_OPTIONS = [
  ["", "Mọi thể thức"],
  ["INDIVIDUAL", "Cá nhân"],
  ["TEAM", "Đồng đội"],
] as const;

const VISIBILITY_OPTIONS: [AdminCompetitionVisibility, string][] = [
  ["all", "Tất cả"],
  ["visible", "Đang hiện"],
  ["hidden", "Đang ẩn"],
  ["blocked", "Đang khóa"],
];

const Stat: React.FC<{ label: string; value?: number; icon: React.ReactNode; onClick: () => void; active?: boolean; testId: string }> = ({ label, value, icon, onClick, active, testId }) => (
  <button
    type="button"
    onClick={onClick}
    data-testid={testId}
    aria-pressed={active}
    className={`${surface} flex min-h-11 cursor-pointer items-center gap-(--s-3) p-(--s-4) text-left transition-[box-shadow,transform] duration-(--t-fast) ease-ap hover:shadow-ap-md active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
      active ? "ring-2 ring-accent" : ""
    }`}
  >
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ap-md bg-canvas-secondary text-label-secondary">{icon}</span>
    <span className="min-w-0">
      <span className="block text-(length:--text-title) font-bold tabular-nums leading-none">{value ?? "—"}</span>
      <span className="mt-1 block text-(length:--text-caption) text-label-secondary">{label}</span>
    </span>
  </button>
);

/** The "…" menu of a row: hide / unhide and block / unblock, nothing else. */
const RowMenu: React.FC<{ item: AdminCompetitionListItem; onPick: (a: CompetitionModerationAction) => void }> = ({ item, onPick }) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (a: CompetitionModerationAction) => {
    setOpen(false);
    onPick(a);
  };
  const entry = "flex min-h-11 w-full cursor-pointer items-center px-(--s-4) text-left text-(length:--text-callout) hover:bg-canvas-secondary focus-visible:outline-none focus-visible:bg-canvas-secondary";

  return (
    <div ref={box} className="relative inline-block" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-label={`Thêm thao tác cho ${item.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${secondaryBtn} !px-3`}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1 w-52 overflow-hidden rounded-ap-md bg-elevated py-1 shadow-ap-lg ring-1 ring-separator">
          <button type="button" role="menuitem" onClick={() => pick(item.isHidden ? "unhide" : "hide")} className={entry}>
            {item.isHidden ? "Hiện lại" : "Ẩn khỏi trang chính"}
          </button>
          <button type="button" role="menuitem" onClick={() => pick(item.isBlocked ? "unblock" : "block")} className={`${entry} ${item.isBlocked ? "" : "text-ap-danger"}`}>
            {item.isBlocked ? "Mở khóa" : "Khóa giải"}
          </button>
        </div>
      )}
    </div>
  );
};

/** /admin/competitions: every competition. Look, hide, block, send to review; nothing here edits a competition. */
const AdminCompetitionManagement: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const approval = params.get("approval") ?? "";
  const type = params.get("type") ?? "";
  const rawVisibility = params.get("visibility");
  const visibility: AdminCompetitionVisibility = VISIBILITY_OPTIONS.some(([v]) => v === rawVisibility) ? (rawVisibility as AdminCompetitionVisibility) : "all";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [keyword, setKeyword] = useState(params.get("q") ?? "");
  const debounced = useDebounce(keyword, 300);

  const [data, setData] = useState<AdminCompetitionList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [pending, setPending] = useState<{ item: AdminCompetitionListItem; action: CompetitionModerationAction } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const requestId = useRef(0);

  const setParam = useCallback(
    (patch: Record<string, string>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v && v !== "all") next.set(k, v);
            else next.delete(k);
          }
          return next;
        },
        { replace: true }
      );
    },
    [setParams]
  );

  // The search box writes to the URL after the debounce, and a new search goes back to page 1
  useEffect(() => {
    if (debounced.trim() !== (params.get("q") ?? "")) setParam({ q: debounced.trim(), page: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const q = params.get("q") ?? "";
  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.getCompetitions({
        keyword: q,
        status,
        approvalStatus: approval,
        competitionType: type,
        visibility,
        page,
        pageSize: PAGE_SIZE,
      });
      if (id !== requestId.current) return;
      if (res?.success && res.data) setData(res.data);
      else setError(res?.message || "Không tải được danh sách.");
    } catch (err) {
      if (id === requestId.current) setError(errorMessage(err, "Không tải được danh sách."));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [q, status, approval, type, visibility, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.totalCount ?? 0) / PAGE_SIZE));
  const filtered = Boolean(q || status || approval || type || visibility !== "all");

  const apply = (moderation: AdminCompetitionModeration | undefined, id: number) => {
    if (!moderation) return;
    setData((d) =>
      d ? { ...d, items: d.items.map((c) => (c.competitionId === id ? { ...c, isHidden: moderation.isHidden, isBlocked: moderation.isBlocked } : c)) } : d
    );
  };

  const submit = async (reason: string) => {
    if (!pending) return;
    const { item, action } = pending;
    setBusy(true);
    setDialogError("");
    try {
      const res = await runModeration(adminApi, action, item.competitionId, reason);
      apply(res?.data as AdminCompetitionModeration | undefined, item.competitionId);
    } catch (err) {
      setDialogError(errorMessage(err));
      setBusy(false);
      // 409: someone already did it; show the truth
      if ((err as { status?: number })?.status === 409) void load();
      return;
    }
    setBusy(false);
    setPending(null);
    setToast(MODERATION_COPY[action].done);
    void load();
  };

  const th = "px-(--s-4) py-(--s-3) font-medium";

  return (
    <div className="mx-auto max-w-7xl space-y-(--s-5) pb-(--s-8)">
      <header className="space-y-(--s-1) pt-(--s-4)">
        <h1 className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">Quản lý cuộc thi</h1>
        <p className="text-(length:--text-callout) text-label-secondary">Quản trị viên chỉ xem, ẩn hoặc khóa giải và xét duyệt. Nội dung giải do ban tổ chức chịu trách nhiệm.</p>
      </header>

      <div className="grid gap-(--s-3) sm:grid-cols-3">
        <Stat testId="stat-pending" label="Chờ duyệt" value={data?.pendingReviewCount} icon={<ClipboardCheck size={18} aria-hidden="true" />} onClick={() => navigate("/admin/competition-reviews")} />
        <Stat testId="stat-hidden" label="Đang ẩn" value={data?.hiddenCount} icon={<EyeOff size={18} aria-hidden="true" />} active={visibility === "hidden"} onClick={() => setParam({ visibility: visibility === "hidden" ? "" : "hidden", page: "" })} />
        <Stat testId="stat-blocked" label="Đang khóa" value={data?.blockedCount} icon={<Lock size={18} aria-hidden="true" />} active={visibility === "blocked"} onClick={() => setParam({ visibility: visibility === "blocked" ? "" : "blocked", page: "" })} />
      </div>

      <div className="space-y-(--s-3)">
        <label className="relative block w-full sm:max-w-md">
          <span className="sr-only">Tìm theo tên giải, tên hoặc email ban tổ chức</span>
          <Search size={16} className="pointer-events-none absolute left-(--s-4) top-1/2 -translate-y-1/2 text-label-tertiary" aria-hidden="true" />
          <input type="search" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Tên giải, tên hoặc email ban tổ chức" className={`${fieldClass} pl-10`} />
        </label>
        <div className="flex flex-wrap items-center gap-(--s-2)">
          {(
            [
              ["Trạng thái giải", status, "status", STATUS_OPTIONS],
              ["Trạng thái duyệt", approval, "approval", APPROVAL_OPTIONS],
              ["Thể thức", type, "type", TYPE_OPTIONS],
            ] as const
          ).map(([label, value, key, options]) => (
            <label key={key} className="block">
              <span className="sr-only">{label}</span>
              <select value={value} onChange={(e) => setParam({ [key]: e.target.value, page: "" })} className={`${fieldClass} w-auto min-w-44 pr-(--s-6)`}>
                {options.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <div role="group" aria-label="Hiển thị" className="flex gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1">
            {VISIBILITY_OPTIONS.map(([v, l]) => (
              <button
                key={v}
                type="button"
                aria-pressed={visibility === v}
                onClick={() => setParam({ visibility: v, page: "" })}
                className={`min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                  visibility === v ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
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
          <p className="py-(--s-8) text-center text-(length:--text-callout) text-label-secondary">{filtered ? "Không có giải nào khớp bộ lọc." : "Chưa có giải nào."}</p>
        ) : (
          <table className="w-full min-w-[1100px] text-left text-(length:--text-callout)">
            <thead className="border-b border-separator text-(length:--text-caption) text-label-secondary">
              <tr>
                <th scope="col" className={`${th} whitespace-nowrap`}>Giải</th>
                <th scope="col" className={`${th} whitespace-nowrap`}>Ban tổ chức</th>
                <th scope="col" className={`${th} whitespace-nowrap`}>Trạng thái giải</th>
                <th scope="col" className={`${th} whitespace-nowrap`}>Duyệt</th>
                <th scope="col" className={`${th} whitespace-nowrap`}>Hiển thị</th>
                <th scope="col" className={`${th} whitespace-nowrap text-right`}>Người tham gia</th>
                <th scope="col" className={`${th} whitespace-nowrap`}>Ngày bắt đầu</th>
                <th scope="col" className={`${th} whitespace-nowrap text-right`}>Hành động</th>
              </tr>
            </thead>
            <tbody className={`divide-y divide-separator ${loading ? "opacity-60" : ""}`}>
              {items.map((c) => (
                <tr key={c.competitionId} data-testid="competition-row" className="align-middle transition-colors duration-(--t-fast) hover:bg-canvas-secondary">
                  <td className="min-w-[220px] px-(--s-4) py-(--s-3)">
                    <div className="flex items-center gap-(--s-3)">
                      <CompetitionCover imageUrl={c.imageUrl} title={c.title} size="thumb" className="aspect-video w-16 shrink-0 rounded-ap-sm" />
                      <div className="min-w-0">
                        <Link to={`/admin/competitions/${c.competitionId}`} className="font-medium text-label hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30">
                          {c.title}
                        </Link>
                        <p className="text-(length:--text-caption) text-label-secondary">{typeLabel(c.competitionType)}</p>
                      </div>
                    </div>
                  </td>
                  <td className="min-w-[160px] px-(--s-4) py-(--s-3)">
                    <p className="font-medium">{c.organizerName}</p>
                    <p className="text-(length:--text-caption) text-label-secondary">{c.organizerEmail || "—"}</p>
                  </td>
                  <td className="px-(--s-4) py-(--s-3) whitespace-nowrap">
                    <CompetitionStatusBadge status={c.status} />
                  </td>
                  <td className="px-(--s-4) py-(--s-3) whitespace-nowrap">
                    <span className={`${badge} ${approvalTone(c.approvalStatus)}`}>{approvalLabel(c.approvalStatus)}</span>
                    {c.approvalStatus === "Pending" && c.expectedReviewBy && (
                      <p className="mt-1 whitespace-nowrap text-(length:--text-caption) text-label-secondary">hạn {formatLocalDateTime(c.expectedReviewBy)}</p>
                    )}
                  </td>
                  <td className="px-(--s-4) py-(--s-3) whitespace-nowrap">
                    <VisibilityBadge isBlocked={c.isBlocked} isHidden={c.isHidden} />
                  </td>
                  <td className="px-(--s-4) py-(--s-3) whitespace-nowrap text-right tabular-nums">
                    {c.participants}
                    {c.maxParticipants != null && <span className="text-label-secondary">/{c.maxParticipants}</span>}
                  </td>
                  <td className="px-(--s-4) py-(--s-3) whitespace-nowrap text-label-secondary">{formatLocalDateTime(c.startDate) || "—"}</td>
                  <td className="px-(--s-4) py-(--s-3) whitespace-nowrap">
                    <div className="flex items-center justify-end gap-(--s-2)">
                      <Link to={`/admin/competitions/${c.competitionId}`} className={`${secondaryBtn} whitespace-nowrap`}>
                        Xem
                      </Link>
                      {c.approvalStatus === "Pending" && (
                        <Link to={`/admin/competition-reviews/${c.competitionId}`} className={`${secondaryBtn} whitespace-nowrap`}>
                          Duyệt
                        </Link>
                      )}
                      <RowMenu item={c} onPick={(action) => { setDialogError(""); setPending({ item: c, action }); }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center justify-center gap-(--s-3)">
          <button type="button" onClick={() => setParam({ page: String(Math.max(1, page - 1)) })} disabled={page <= 1} aria-label="Trang trước" className={`${secondaryBtn} !px-3`}>
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <span className="text-(length:--text-callout) tabular-nums text-label-secondary">
            Trang {page}/{totalPages}
          </span>
          <button type="button" onClick={() => setParam({ page: String(Math.min(totalPages, page + 1)) })} disabled={page >= totalPages} aria-label="Trang sau" className={`${secondaryBtn} !px-3`}>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </nav>
      )}

      {pending && <ModerationDialog action={pending.action} busy={busy} error={dialogError} onSubmit={(r) => void submit(r)} onCancel={() => setPending(null)} />}
      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default AdminCompetitionManagement;
