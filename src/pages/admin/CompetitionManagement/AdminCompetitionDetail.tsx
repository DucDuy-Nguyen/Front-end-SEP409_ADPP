import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, ChevronLeft, ClipboardCheck, EyeOff, Loader2, Lock, RefreshCw } from "lucide-react";
import adminApi from "../../../api/adminApi";
import competitionApi from "../../../api/competitionApi";
import AppToast from "../../../components/common/AppToast";
import AdminCoverPanel from "../../../components/competition/cover/AdminCoverPanel";
import CompetitionStatusBadge from "../../../components/competition/common/CompetitionStatusBadge";
import ModerationDialog, { MODERATION_COPY, runModeration, type CompetitionModerationAction } from "../../../components/competition/moderation/ModerationDialog";
import VisibilityBadge from "../../../components/competition/moderation/VisibilityBadge";
import ReviewDocumentList from "../../../components/competition/review/ReviewDocumentList";
import ReviewStatusCard from "../../../components/competition/review/ReviewStatusCard";
import { TopicCard } from "../../organizer/Competitions/tabs/TopicsTab";
import type { CompetitionTopicDto, CompetitionTopicSet } from "../../../types/competitionTopic.types";
import type { AdminCompetitionDetail, AdminCompetitionModeration } from "../../../types/adminCompetition.types";
import type { AdminCompetitionReviewDetail, AdminReviewOrganizer, CompetitionReviewResponse } from "../../../types/competitionReview.types";
import { formatLocalDateTime } from "../../../utils/competitionTime";
import { badge, dangerBtn, errorMessage, primaryBtn, secondaryBtn, statusLabel, surface, typeLabel } from "../../organizer/shared/organizerUi";

type TabId = "people" | "topics" | "judges" | "matches";

const Row: React.FC<{ k: string; children: React.ReactNode }> = ({ k, children }) => (
  <div className="flex justify-between gap-(--s-3) border-b border-separator pb-(--s-2) text-(length:--text-callout)">
    <dt className="shrink-0 text-label-secondary">{k}</dt>
    <dd className="min-w-0 break-words text-right font-medium">{children}</dd>
  </div>
);

const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="py-(--s-6) text-center text-(length:--text-callout) text-label-secondary">{children}</p>;

/** /admin/competitions/:id: read only. The admin can hide, block and send to review, never edit. */
const AdminCompetitionDetailPage: React.FC = () => {
  const { id = "" } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<AdminCompetitionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<TabId>("people");
  const [action, setAction] = useState<CompetitionModerationAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [toast, setToast] = useState("");
  // The topics of the competition: loaded when the tab is opened
  const [topicSet, setTopicSet] = useState<CompetitionTopicSet | null>(null);
  const [topicsError, setTopicsError] = useState("");
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [topicAction, setTopicAction] = useState<{ topic: CompetitionTopicDto; kind: "blockTopic" | "unblockTopic" } | null>(null);
  const [topicError, setTopicError] = useState("");
  const [topicBusy, setTopicBusy] = useState(false);

  const loadTopics = useCallback(async () => {
    setTopicsLoading(true);
    setTopicsError("");
    try {
      const res = await competitionApi.getTopics(id);
      if (res?.success && res.data) setTopicSet(res.data);
      else setTopicsError(res?.message || "Không tải được bộ đề.");
    } catch (err) {
      setTopicsError(errorMessage(err, "Không tải được bộ đề."));
    } finally {
      setTopicsLoading(false);
    }
  }, [id]);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await adminApi.getCompetition(id);
      if (res?.success && res.data) setDetail(res.data);
      else setError(res?.message || "Không tải được giải.");
    } catch (err) {
      setError(errorMessage(err, "Không tải được giải."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  useEffect(() => {
    if (tab === "topics" && !topicSet && !topicsLoading) void loadTopics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const submitTopic = async (reason: string) => {
    if (!topicAction) return;
    const { topic, kind } = topicAction;
    setTopicBusy(true);
    setTopicError("");
    try {
      const res = kind === "blockTopic" ? await adminApi.blockTopic(id, topic.topicId, reason) : await adminApi.unblockTopic(id, topic.topicId);
      const updated = res?.data;
      if (updated) setTopicSet((s) => (s ? { ...s, topics: s.topics.map((t) => (t.topicId === topic.topicId ? updated : t)) } : s));
    } catch (err) {
      setTopicError(errorMessage(err));
      setTopicBusy(false);
      if ((err as { status?: number })?.status === 409) void loadTopics();
      return;
    }
    setTopicBusy(false);
    setTopicAction(null);
    setToast(MODERATION_COPY[kind].done);
  };

  const submit = async (reason: string) => {
    if (!action) return;
    setBusy(true);
    setDialogError("");
    try {
      const res = await runModeration(adminApi, action, id, reason);
      const moderation = res?.data as AdminCompetitionModeration | undefined;
      if (moderation) setDetail((d) => (d ? { ...d, moderation } : d));
    } catch (err) {
      setDialogError(errorMessage(err));
      setBusy(false);
      if ((err as { status?: number })?.status === 409) void load();
      return;
    }
    setBusy(false);
    setToast(MODERATION_COPY[action].done);
    setAction(null);
  };

  if (loading) {
    return (
      <div role="status" className={`${surface} mx-auto mt-(--s-6) flex max-w-6xl items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
        <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Đang tải...
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="mx-auto max-w-6xl space-y-(--s-4) pt-(--s-6)">
        <Link to="/admin/competitions" className="inline-flex items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> Quản lý cuộc thi
        </Link>
        <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          <span className="min-w-0 flex-1">{error || "Không tìm thấy giải."}</span>
          <button type="button" onClick={() => void load()} className={secondaryBtn}>
            <RefreshCw size={14} aria-hidden="true" /> Thử lại
          </button>
        </div>
      </div>
    );
  }

  const rawDetail = detail as unknown as Record<string, unknown>;
  const rawCompetition = detail.competition as unknown as Record<string, unknown> | undefined;
  const c = (
    rawCompetition && typeof rawCompetition === "object" && "competition" in rawCompetition && rawCompetition.competition
      ? rawCompetition.competition
      : rawCompetition &&
          typeof rawCompetition === "object" &&
          ("competitionId" in rawCompetition || "competitionType" in rawCompetition || "title" in rawCompetition)
        ? rawCompetition
        : "competitionId" in rawDetail || "competitionType" in rawDetail || "title" in rawDetail
          ? rawDetail
          : undefined
  ) as AdminCompetitionReviewDetail["competition"] | undefined;

  if (!c) {
    return (
      <div className="mx-auto max-w-6xl space-y-(--s-4) pt-(--s-6)">
        <Link to="/admin/competitions" className="inline-flex items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> Quản lý cuộc thi
        </Link>
        <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          <span className="min-w-0 flex-1">{error || "Dữ liệu chi tiết giải đấu không hợp lệ."}</span>
          <button type="button" onClick={() => void load()} className={secondaryBtn}>
            <RefreshCw size={14} aria-hidden="true" /> Thử lại
          </button>
        </div>
      </div>
    );
  }

  const organizer = (
    rawCompetition && typeof rawCompetition === "object" && "organizer" in rawCompetition
      ? rawCompetition.organizer
      : rawDetail.organizer
  ) as AdminReviewOrganizer | null | undefined;
  const review = (
    rawCompetition && typeof rawCompetition === "object" && "review" in rawCompetition
      ? rawCompetition.review
      : rawDetail.review
  ) as CompetitionReviewResponse | null | undefined;
  const m: AdminCompetitionModeration = detail.moderation ?? {
    isHidden: Boolean(rawDetail.isHidden),
    hiddenAt: (rawDetail.hiddenAt as string | null | undefined) ?? null,
    hiddenByName: (rawDetail.hiddenByName as string | null | undefined) ?? null,
    hiddenReason: (rawDetail.hiddenReason as string | null | undefined) ?? null,
    isBlocked: Boolean(rawDetail.isBlocked),
    blockedAt: (rawDetail.blockedAt as string | null | undefined) ?? null,
    blockedByName: (rawDetail.blockedByName as string | null | undefined) ?? null,
    blockReason: (rawDetail.blockReason as string | null | undefined) ?? null,
  };
  const teams = Array.isArray(detail.teams) ? detail.teams : [];
  const registrations = Array.isArray(detail.registrations) ? detail.registrations : [];
  const judges = Array.isArray(detail.judges) ? detail.judges : [];
  const reviewDocs = Array.isArray(review?.documents) ? review.documents : [];
  const isTeam = c.competitionType === "TEAM";
  const spectators = c.allowSpectators ?? c.audienceEnabled;
  const tabs: { id: TabId; label: string }[] = [
    { id: "people", label: isTeam ? `Đội (${teams.length})` : `Người đăng ký (${registrations.length})` },
    { id: "topics", label: "Đề thi" },
    { id: "judges", label: `Giám khảo (${judges.length})` },
    { id: "matches", label: "Trận đấu" },
  ];
  const matchEntries = Object.entries(detail.matchesByStatus ?? {});
  const start = (a: CompetitionModerationAction) => {
    setDialogError("");
    setAction(a);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-5) pb-(--s-8)">
      <section className="space-y-(--s-2) pt-(--s-4)">
        <Link to="/admin/competitions" className="inline-flex min-h-9 items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> Quản lý cuộc thi
        </Link>
        <AdminCoverPanel
          competitionId={c.competitionId}
          title={c.title}
          imageUrl={c.imageUrl}
          onRemoved={() => {
            setDetail((d) => (d ? { ...d, competition: { ...d.competition, competition: { ...d.competition.competition, imageUrl: null } } } : d));
            setToast("Đã gỡ ảnh bìa");
          }}
        />
        <div className="flex flex-wrap items-center gap-(--s-2)">
          <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{typeLabel(c.competitionType)}</span>
          <CompetitionStatusBadge status={c.status} />
          <VisibilityBadge isBlocked={m.isBlocked} isHidden={m.isHidden} />
        </div>
        <h1 className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">{c.title}</h1>
        <p className="text-(length:--text-callout) text-label-secondary">Quản trị viên chỉ xem thông tin giải. Giải do ban tổ chức chỉnh sửa.</p>
      </section>

      {m.isBlocked && (
        <section role="alert" data-testid="blocked-banner" className="flex flex-col gap-(--s-3) rounded-ap-lg bg-ap-danger/10 p-(--s-5) sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-(length:--text-callout)">
            <p className="flex items-center gap-(--s-2) font-semibold text-ap-danger">
              <Lock size={16} aria-hidden="true" /> Giải đang bị khóa
            </p>
            {m.blockReason && <p>Lý do: {m.blockReason}</p>}
            <p className="text-label-secondary">
              {m.blockedByName ? `Bởi ${m.blockedByName}` : ""}
              {m.blockedByName && m.blockedAt ? " · " : ""}
              {m.blockedAt ? formatLocalDateTime(m.blockedAt) : ""}
            </p>
          </div>
          <button type="button" onClick={() => start("unblock")} className={secondaryBtn}>
            Mở khóa
          </button>
        </section>
      )}
      {m.isHidden && !m.isBlocked && (
        <section data-testid="hidden-banner" className="flex flex-col gap-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-5) sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-(length:--text-callout)">
            <p className="flex items-center gap-(--s-2) font-semibold">
              <EyeOff size={16} aria-hidden="true" /> Giải đang bị ẩn khỏi trang chính
            </p>
            {m.hiddenReason && <p className="text-label-secondary">Lý do: {m.hiddenReason}</p>}
          </div>
          <button type="button" onClick={() => start("unhide")} className={secondaryBtn}>
            Hiện lại
          </button>
        </section>
      )}

      {error && (
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error}
        </div>
      )}

      <div className="grid gap-(--s-5) lg:grid-cols-2">
        <div className="space-y-(--s-5)">
          <section className={`${surface} space-y-(--s-4) p-(--s-5)`} aria-labelledby="ac-info">
            <h2 id="ac-info" className="text-(length:--text-headline) font-semibold">
              Thông tin giải
            </h2>
            {c.description && <p className="whitespace-pre-line text-(length:--text-callout) leading-(--leading-body) text-label-secondary">{c.description}</p>}
            <dl className="space-y-(--s-2)">
              <Row k="Thể thức">{typeLabel(c.competitionType)}</Row>
              <Row k="Số người tối đa">{c.maxParticipants ?? "Không giới hạn"}</Row>
              <Row k="Mở đăng ký">{formatLocalDateTime(c.registrationStart) || "—"}</Row>
              <Row k="Hạn đăng ký">{formatLocalDateTime(c.registrationEnd) || "—"}</Row>
              <Row k="Bắt đầu">{formatLocalDateTime(c.startDate) || "—"}</Row>
              <Row k="Kết thúc">{formatLocalDateTime(c.endDate) || "—"}</Row>
              <Row k="Công khai">{c.isPublic ? "Có" : "Không"}</Row>
              {spectators !== undefined && <Row k="Khán giả">{spectators ? "Cho phép" : "Không"}</Row>}
              <Row k="Xử thua nếu vắng sau">{c.forfeitAfterMinutes ?? 10} phút</Row>
              {c.createdAt && <Row k="Ngày tạo">{formatLocalDateTime(c.createdAt)}</Row>}
            </dl>
          </section>

          <section className={`${surface} space-y-(--s-3) p-(--s-5)`} aria-labelledby="ac-org">
            <h2 id="ac-org" className="text-(length:--text-headline) font-semibold">
              Ban tổ chức
            </h2>
            <dl className="space-y-(--s-2)">
              <Row k="Tên">{organizer?.fullName || organizer?.name || "—"}</Row>
              <Row k="Email">{organizer?.email || "—"}</Row>
              <Row k="Điện thoại">{organizer?.phoneNumber || "—"}</Row>
            </dl>
          </section>
        </div>

        <div className="space-y-(--s-5)">
          {review && <ReviewStatusCard review={review} />}
          {review?.approvalStatus === "Pending" && (
            <Link to={`/admin/competition-reviews/${c.competitionId}`} className={`${primaryBtn} w-full`}>
              <ClipboardCheck size={16} aria-hidden="true" /> Đi tới xét duyệt
            </Link>
          )}
          <section className={`${surface} space-y-(--s-3) p-(--s-5)`} aria-labelledby="ac-docs">
            <h2 id="ac-docs" className="text-(length:--text-headline) font-semibold">
              Giấy tờ ({reviewDocs.length})
            </h2>
            <ReviewDocumentList competitionId={c.competitionId} documents={reviewDocs} allowPreview />
          </section>
        </div>
      </div>

      <section className={`${surface} p-(--s-5)`}>
        <div role="tablist" aria-label="Chi tiết giải" className="mb-(--s-4) flex gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1">
          {tabs.map((t) => (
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

        {tab === "people" &&
          (isTeam ? (
            teams.length === 0 ? (
              <Empty>Chưa có đội nào.</Empty>
            ) : (
              <ul className="divide-y divide-separator">
                {teams.map((t) => (
                  <li key={t.teamId} className="space-y-1 py-(--s-3) text-(length:--text-callout)">
                    <p className="flex flex-wrap items-center gap-(--s-2) font-medium">
                      {t.teamName}
                      <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{statusLabel(t.status)}</span>
                    </p>
                    <p className="text-label-secondary">Đội trưởng: {t.captainName}</p>
                    {Array.isArray(t.memberNames) && t.memberNames.length > 0 && <p className="text-label-secondary">Thành viên: {t.memberNames.join(", ")}</p>}
                  </li>
                ))}
              </ul>
            )
          ) : registrations.length === 0 ? (
            <Empty>Chưa có ai đăng ký.</Empty>
          ) : (
            <ul className="divide-y divide-separator">
              {registrations.map((r) => (
                <li key={r.userId} className="flex flex-wrap items-center justify-between gap-(--s-2) py-(--s-3) text-(length:--text-callout)">
                  <span className="min-w-0">
                    <span className="block font-medium">{r.fullName}</span>
                    <span className="block text-label-secondary">{r.email || "—"}</span>
                  </span>
                  <span className="flex items-center gap-(--s-3) text-label-secondary">
                    {formatLocalDateTime(r.registeredAt)}
                    <span className={`${badge} bg-canvas-secondary`}>{statusLabel(r.status)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ))}

        {tab === "topics" &&
          (topicsLoading && !topicSet ? (
            <Empty>Đang tải...</Empty>
          ) : topicsError && !topicSet ? (
            <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
              <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
              <span className="min-w-0 flex-1">{topicsError}</span>
              <button type="button" onClick={() => void loadTopics()} className={secondaryBtn}>
                Thử lại
              </button>
            </div>
          ) : !topicSet || topicSet.topics.length === 0 ? (
            <Empty>Giải chưa có đề thi nào.</Empty>
          ) : (
            <ul className="grid gap-(--s-3) md:grid-cols-2">
              {topicSet.topics.map((t) => (
                <TopicCard
                  key={t.topicId}
                  topic={t}
                  actions={
                    t.isBlockedByAdmin ? (
                      <button type="button" aria-label={`Mở khóa đề ${t.title}`} onClick={() => { setTopicError(""); setTopicAction({ topic: t, kind: "unblockTopic" }); }} className={secondaryBtn}>
                        Mở khóa
                      </button>
                    ) : (
                      <button type="button" aria-label={`Khóa đề ${t.title}`} onClick={() => { setTopicError(""); setTopicAction({ topic: t, kind: "blockTopic" }); }} className={dangerBtn}>
                        Khóa đề
                      </button>
                    )
                  }
                />
              ))}
            </ul>
          ))}

        {tab === "judges" &&
          (judges.length === 0 ? (
            <Empty>Chưa có giám khảo.</Empty>
          ) : (
            <ul className="divide-y divide-separator">
              {judges.map((j) => (
                <li key={j.userId} className="py-(--s-3) text-(length:--text-callout)">
                  <span className="block font-medium">{j.fullName}</span>
                  <span className="block text-label-secondary">{j.email || "—"}</span>
                </li>
              ))}
            </ul>
          ))}

        {tab === "matches" && (
          <div className="space-y-(--s-3) text-(length:--text-callout)">
            <p>
              Số vòng: <span className="font-semibold tabular-nums">{detail.roundCount ?? 0}</span>
            </p>
            {matchEntries.length === 0 ? (
              <Empty>Chưa có trận nào.</Empty>
            ) : (
              <ul className="flex flex-wrap gap-(--s-2)">
                {matchEntries.map(([s, n]) => (
                  <li key={s} className={`${badge} bg-canvas-secondary`}>
                    {statusLabel(s)}: <span className="tabular-nums">{n}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <div
        data-testid="moderation-actions"
        className="sticky bottom-(--s-4) z-20 flex flex-wrap items-center justify-end gap-(--s-3) rounded-ap-xl bg-elevated/90 p-(--s-4) shadow-ap-lg ring-1 ring-separator backdrop-blur-xl"
      >
        <button type="button" onClick={() => start(m.isHidden ? "unhide" : "hide")} className={secondaryBtn}>
          <EyeOff size={16} aria-hidden="true" /> {m.isHidden ? "Hiện lại" : "Ẩn khỏi trang chính"}
        </button>
        <button type="button" onClick={() => start(m.isBlocked ? "unblock" : "block")} className={m.isBlocked ? secondaryBtn : dangerBtn}>
          <Lock size={16} aria-hidden="true" /> {m.isBlocked ? "Mở khóa" : "Khóa giải"}
        </button>
      </div>

      {topicAction && (
        <ModerationDialog action={topicAction.kind} busy={topicBusy} error={topicError} onSubmit={(r) => void submitTopic(r)} onCancel={() => setTopicAction(null)} />
      )}
      {action && <ModerationDialog action={action} busy={busy} error={dialogError} onSubmit={(r) => void submit(r)} onCancel={() => setAction(null)} />}
      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default AdminCompetitionDetailPage;
