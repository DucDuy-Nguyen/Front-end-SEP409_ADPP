import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ClipboardCheck, Gavel, Plus, RefreshCw, Trash2, Trophy, UserCheck, Users } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import competitionApi from "../../../api/competitionApi";
import AppToast from "../../../components/common/AppToast";
import CompetitionFormModal from "../../../components/competition/management/CompetitionFormModal";
import CompetitionTime from "../../../components/competition/common/CompetitionTime";
import CompetitionCover from "../../../components/competition/cover/CompetitionCover";
import { OrganizerCompetitionItem } from "../../../types";
import { useAuth } from "../../../hooks/useAuth";
import { useCompetitionListChanged, useCompetitionUpdated } from "../../../hooks/useCompetitionStarted";
import { useNotificationCreated } from "../../../hooks/useNotificationCreated";
import { ROLES } from "../../../utils/constants";
import { approvalLabel, approvalTone } from "../../../utils/competitionReview";
import { formatLocalDateTime } from "../../../utils/competitionTime";
import ConfirmSheet from "../shared/ConfirmSheet";
import { canDeleteDraft, DELETE_DRAFT_TITLE, deleteDraftMessage } from "../shared/competitionActions";
import { badge, errorMessage, primaryBtn, roleLabel, secondaryBtn, statusLabel, surface, typeLabel } from "../shared/organizerUi";

/**
 * The status tabs of the list, and the sections of "Tất cả", in the same order: what needs the organizer now first
 * (running, then about to start), the finished ones last.
 */
const STATUS_TABS = [
  { id: "all", label: "Tất cả", statuses: null },
  { id: "ongoing", label: "Đang diễn ra", statuses: ["Ongoing"] },
  { id: "closed", label: "Đã đóng đăng ký", statuses: ["RegistrationClosed"] },
  { id: "open", label: "Đang mở đăng ký", statuses: ["OpenRegistration"] },
  { id: "draft", label: "Nháp", statuses: ["Draft"] },
  { id: "completed", label: "Đã kết thúc", statuses: ["Completed"] },
  { id: "cancelled", label: "Đã hủy", statuses: ["Cancelled"] },
] as const;
type SectionTab = Exclude<(typeof STATUS_TABS)[number], { id: "all" }>;
const SECTION_TABS = STATUS_TABS.filter((t): t is SectionTab => t.id !== "all");
const KNOWN_STATUSES: readonly string[] = SECTION_TABS.flatMap((t) => [...t.statuses]);
type StatusTabId = (typeof STATUS_TABS)[number]["id"];

const EMPTY_TAB_TEXT: Record<StatusTabId, string> = {
  all: "Bạn chưa làm chủ giải hay giám khảo giải nào.",
  draft: "Không có giải nào đang là nháp (chưa mở đăng ký).",
  open: "Không có giải nào đang mở đăng ký.",
  closed: "Không có giải nào đã đóng đăng ký và chờ thi đấu.",
  ongoing: "Không có giải nào đang diễn ra.",
  completed: "Chưa có giải nào kết thúc.",
  cancelled: "Không có giải nào bị hủy.",
};

/** The colour of a competition's status badge: meaning only, the rest stays neutral. */
const STATUS_TONE: Record<string, string> = {
  OpenRegistration: "bg-accent-soft text-accent",
  RegistrationClosed: "bg-ap-warning/15 text-label",
  Ongoing: "bg-ap-success/15 text-label",
  Cancelled: "bg-ap-danger/10 text-ap-danger",
};

const tabOf = (value: string | null): StatusTabId =>
  STATUS_TABS.some((t) => t.id === value) ? (value as StatusTabId) : "all";

const inTab = (status: string | null | undefined, tab: StatusTabId) => {
  const statuses = STATUS_TABS.find((t) => t.id === tab)?.statuses;
  return !statuses || (statuses as readonly string[]).includes(String(status ?? ""));
};

/** /organizer: the competitions I own or judge, by status. */
const OrganizerCompetitions: React.FC = () => {
  const [items, setItems] = useState<OrganizerCompetitionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  // A toast handed over by the page that sent us here (e.g. after deleting a draft from its detail page)
  const [toast, setToast] = useState(() => (location.state as { toast?: string } | null)?.toast ?? "");
  const [toDelete, setToDelete] = useState<OrganizerCompetitionItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  // Only Organizers (Lecturer maps to Organizer) create competitions; others just judge or own existing ones
  const { role } = useAuth();
  const canCreate = role === ROLES.ORGANIZER;
  // The chosen tab is in the URL (?status=...), so a reload or a shared link opens the same list
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = tabOf(searchParams.get("status"));
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const setTab = (id: StatusTabId) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id === "all") next.delete("status");
        else next.set("status", id);
        return next;
      },
      { replace: true }
    );
  const onTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = STATUS_TABS.length - 1;
    const target =
      e.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : e.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (target === null) return;
    e.preventDefault();
    setTab(STATUS_TABS[target].id);
    tabRefs.current[target]?.focus();
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await organizerApi.getMyCompetitions();
      if (res?.success) setItems(Array.isArray(res.data) ? res.data : []);
      else setError(res?.message || "Không tải được danh sách giải.");
    } catch (err) {
      setError(errorMessage(err, "Không tải được danh sách giải."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Shown once: a reload or Back must not show it again
  useEffect(() => {
    if ((location.state as { toast?: string } | null)?.toast) {
      navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
    }
  }, [location, navigate]);

  const deleteDraft = async () => {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const res = await competitionApi.deleteDraftCompetition(toDelete.competitionId);
      setItems((prev) => prev.filter((c) => c.competitionId !== toDelete.competitionId));
      setToDelete(null);
      setToast((res?.data?.refundedRights ?? 0) > 0 ? "Đã xoá bản nháp và hoàn 1 quyền tổ chức" : "Đã xoá bản nháp");
    } catch (err) {
      setDeleteError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  useCompetitionListChanged(() => {
    void load();
  });

  useCompetitionUpdated((e) => {
    if (e.kind === "slots" || e.kind === "judges" || e.kind === "cancelled" || e.kind === "status" || e.kind === "review") {
      void load();
    }
  });

  useNotificationCreated((n) => {
    if (
      n.type === "COMPETITION_APPROVED" ||
      n.type === "COMPETITION_REVIEW_REJECTED" ||
      n.type === "COMPETITION_BLOCKED" ||
      n.type === "COMPETITION_UNBLOCKED" ||
      n.type === "COMPETITION_HIDDEN" ||
      n.type === "COMPETITION_UNHIDDEN" ||
      n.type === "COMPETITION_REGISTRATION_RECEIVED" ||
      n.type === "COMPETITION_REGISTRATION_WITHDRAWN" ||
      n.type === "TEAM_REGISTRATION_SUBMITTED" ||
      n.type === "COMPETITION_JUDGE_ADDED" ||
      n.type === "COMPETITION_CERTIFICATES_READY"
    ) {
      void load();
    }
  });

  const counts = useMemo(() => {
    const result = {} as Record<StatusTabId, number>;
    for (const t of STATUS_TABS) result[t.id] = items.filter((c) => inTab(c.status, t.id)).length;
    return result;
  }, [items]);
  const shown = useMemo(() => items.filter((c) => inTab(c.status, activeTab)), [items, activeTab]);
  const sections = useMemo(() => {
    const list: { id: string; label: string; items: OrganizerCompetitionItem[] }[] = SECTION_TABS.map((t) => ({
      id: t.id,
      label: t.label,
      items: items.filter((c) => inTab(c.status, t.id)),
    }));
    list.push({ id: "other", label: "Khác", items: items.filter((c) => !KNOWN_STATUSES.includes(String(c.status ?? ""))) });
    return list.filter((section) => section.items.length > 0);
  }, [items]);

  // One card; its title is an h3 under a section heading in "Tất cả", else an h2
  const renderCard = (c: OrganizerCompetitionItem, titleLevel: "h2" | "h3") => {
    const awaiting = c.matchesAwaitingReview ?? 0;
    const type = c.type ?? c.competitionType;
    const Title = titleLevel;
    const deletable = c.myRole === "Owner" && canDeleteDraft(c);
    return (
      <li key={c.competitionId} className="relative">
        <Link
          to={`/organizer/competitions/${c.competitionId}`}
          className={`${surface} flex h-full flex-col gap-(--s-4) overflow-hidden p-(--s-5) transition-shadow duration-(--t-base) hover:shadow-ap-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 motion-reduce:transition-none`}
        >
          <CompetitionCover imageUrl={c.imageUrl} title={c.title} className="-mx-(--s-5) -mt-(--s-5) aspect-video" />
          <div className="flex flex-wrap items-center gap-(--s-2)">
            <span className={`${badge} ${c.myRole === "Owner" ? "bg-accent-soft text-accent" : "bg-canvas-secondary text-label-secondary"}`}>
              {roleLabel(c.myRole)}
            </span>
            <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{typeLabel(type)}</span>
            <span
              data-testid="competition-status-badge"
              className={`${badge} ${STATUS_TONE[String(c.status)] ?? "bg-canvas-secondary text-label-secondary"}`}
            >
              {statusLabel(c.status)}
            </span>
            {c.approvalStatus && c.approvalStatus !== "Approved" && (
              <span data-testid="approval-badge" className={`${badge} ${approvalTone(c.approvalStatus)}`}>
                {approvalLabel(c.approvalStatus)}
                {c.approvalStatus === "Pending" && c.expectedReviewBy ? ` · dự kiến ${formatLocalDateTime(c.expectedReviewBy).slice(0, 10)}` : ""}
              </span>
            )}
            {awaiting > 0 && (
              <span className={`${badge} bg-ap-danger text-white`} aria-label={`${awaiting} trận chờ chấm`}>
                {awaiting} chờ chấm
              </span>
            )}
          </div>
          <div className="space-y-1">
            <Title className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">{c.title}</Title>
            <CompetitionTime times={c} className="text-(length:--text-callout) text-label-secondary" />
          </div>
          <dl className="mt-auto grid grid-cols-2 sm:grid-cols-3 gap-(--s-2) border-t border-separator pt-(--s-3) text-(length:--text-caption) text-label-secondary">
            <div className="space-y-0.5">
              <dt className="flex items-center gap-1">
                <Users size={13} aria-hidden="true" /> Tham gia
              </dt>
              <dd className="text-(length:--text-callout) font-medium tabular-nums text-label">
                {c.participants ?? 0}
                {c.maxParticipants ? `/${c.maxParticipants}` : ""}
              </dd>
            </div>
            <div className="space-y-0.5">
              <dt className="flex items-center gap-1">
                <ClipboardCheck size={13} aria-hidden="true" /> Chờ duyệt
              </dt>
              <dd className="text-(length:--text-callout) font-medium tabular-nums text-label">{c.pendingRegistrations ?? 0}</dd>
            </div>
            <div className="space-y-0.5">
              <dt className="flex items-center gap-1">
                <UserCheck size={13} aria-hidden="true" /> Giám khảo
              </dt>
              <dd className="text-(length:--text-callout) font-medium tabular-nums text-label">{c.judgeCount ?? 0}</dd>
            </div>
          </dl>
        </Link>
        {deletable && (
          // Beside the link, not inside it: a button may not sit in an <a>
          <button
            type="button"
            onClick={() => {
              setDeleteError("");
              setToDelete(c);
            }}
            aria-label={`Xoá nháp ${c.title}`}
            title="Xoá nháp"
            className="absolute right-(--s-3) top-(--s-3) inline-flex size-11 cursor-pointer items-center justify-center rounded-ap-pill bg-elevated/80 text-ap-danger shadow-ap-sm backdrop-blur-md transition-transform duration-(--t-fast) hover:bg-elevated active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ap-danger/30 motion-reduce:transition-none"
          >
            <Trash2 size={18} aria-hidden="true" />
          </button>
        )}
      </li>
    );
  };
  const cardGrid = "grid grid-cols-1 gap-(--s-4) md:grid-cols-2 lg:grid-cols-3";

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-6) pb-(--s-8)">
      <section className="flex flex-col gap-(--s-4) pt-(--s-4) sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-[680px] space-y-(--s-2)">
          <h1 className="text-(length:--text-hero) font-bold leading-(--leading-tight) tracking-(--tracking-display)">Ban tổ chức</h1>
          <p className="text-(length:--text-body) leading-(--leading-body) text-label-secondary">
            Các giải bạn làm chủ giải hoặc giám khảo: duyệt đăng ký, phân công giám khảo, chấm trận.
          </p>
        </div>
        <div className="flex flex-wrap gap-(--s-2)">
          <Link to="/organizer/judging" className={secondaryBtn}>
            <Gavel size={16} aria-hidden="true" />
            Chấm điểm
          </Link>
          {canCreate && (
            <button type="button" onClick={() => setCreateOpen(true)} className={primaryBtn}>
              <Plus size={16} aria-hidden="true" />
              Tạo giải
            </button>
          )}
        </div>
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

      {!loading && items.length > 0 && (
        <div className="-mx-(--s-4) overflow-x-auto px-(--s-4) sm:mx-0 sm:px-0">
          <div role="tablist" aria-label="Lọc giải theo trạng thái" className="inline-flex gap-1 rounded-ap-pill bg-canvas-secondary p-1">
            {STATUS_TABS.map((t, i) => {
              const selected = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  ref={(el) => {
                    tabRefs.current[i] = el;
                  }}
                  id={`competition-status-tab-${t.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="competition-status-panel"
                  aria-label={`${t.label}, ${counts[t.id]} giải`}
                  tabIndex={selected ? 0 : -1}
                  data-testid={`competition-status-tab-${t.id}`}
                  onClick={() => setTab(t.id)}
                  onKeyDown={(e) => onTabKeyDown(e, i)}
                  className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-(--s-2) whitespace-nowrap rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                    selected ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
                  }`}
                >
                  {t.label}
                  <span
                    aria-hidden="true"
                    className={`min-w-5 rounded-full px-1.5 text-center text-(length:--text-caption) tabular-nums ${
                      selected ? "bg-accent-soft text-accent" : "text-label-tertiary"
                    }`}
                  >
                    {counts[t.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {loading ? (
        <div role="status" className={`${surface} flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
          <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Đang tải...
        </div>
      ) : items.length === 0 && !error ? (
        <div className={`${surface} space-y-(--s-3) px-(--s-6) py-(--s-8) text-center`}>
          <Trophy size={28} className="mx-auto text-label-tertiary" aria-hidden="true" />
          <p className="text-(length:--text-callout) text-label-secondary">Bạn chưa làm chủ giải hay giám khảo giải nào.</p>
        </div>
      ) : items.length === 0 ? null : shown.length === 0 ? (
        <div
          id="competition-status-panel"
          role="tabpanel"
          aria-labelledby={`competition-status-tab-${activeTab}`}
          data-testid="competition-status-empty"
          className={`${surface} space-y-(--s-3) px-(--s-6) py-(--s-8) text-center`}
        >
          <Trophy size={28} className="mx-auto text-label-tertiary" aria-hidden="true" />
          <p className="text-(length:--text-callout) text-label-secondary">{EMPTY_TAB_TEXT[activeTab]}</p>
          {activeTab !== "all" && (
            <button
              type="button"
              onClick={() => setTab("all")}
              className="inline-flex min-h-11 cursor-pointer items-center text-(length:--text-callout) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:underline"
            >
              Xem tất cả giải
            </button>
          )}
        </div>
      ) : (
        <div id="competition-status-panel" role="tabpanel" aria-labelledby={`competition-status-tab-${activeTab}`}>
          {activeTab === "all" ? (
            <div className="space-y-(--s-7)">
              {sections.map((section) => (
                <section
                  key={section.id}
                  aria-labelledby={`competition-section-${section.id}`}
                  data-testid={`competition-section-${section.id}`}
                  className="space-y-(--s-4)"
                >
                  <h2
                    id={`competition-section-${section.id}`}
                    className="flex items-baseline gap-(--s-2) text-(length:--text-title) font-semibold leading-(--leading-tight) tracking-(--tracking-display)"
                  >
                    {section.label}
                    <span className="text-(length:--text-callout) font-normal tabular-nums text-label-tertiary">
                      {section.items.length}
                      <span className="sr-only"> giải</span>
                    </span>
                  </h2>
                  <ul className={cardGrid}>{section.items.map((c) => renderCard(c, "h3"))}</ul>
                </section>
              ))}
            </div>
          ) : (
            <ul className={cardGrid}>{shown.map((c) => renderCard(c, "h2"))}</ul>
          )}
        </div>
      )}

      {canCreate && <CompetitionFormModal isOpen={createOpen} onClose={() => setCreateOpen(false)} onSuccess={(created, extra) => {
            // A new competition must be approved: straight to the papers
            if (created?.competitionId) {
              const coverNote = extra?.coverError ? ` Chưa tải được ảnh bìa (${extra.coverError}); bạn có thể tải lại ở tab Tổng quan.` : "";
              navigate(`/organizer/competitions/${created.competitionId}/review`, {
                state: { notice: `Đã tạo giải. Tải giấy tờ và gửi duyệt để mở đăng ký.${coverNote}` },
              });
            } else void load();
          }}
        />}

      {toDelete && (
        <ConfirmSheet
          title={DELETE_DRAFT_TITLE}
          message={deleteDraftMessage(toDelete.title)}
          confirmLabel="Xoá nháp"
          destructive
          busy={deleting}
          error={deleteError}
          onConfirm={() => void deleteDraft()}
          onCancel={() => setToDelete(null)}
        />
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default OrganizerCompetitions;
