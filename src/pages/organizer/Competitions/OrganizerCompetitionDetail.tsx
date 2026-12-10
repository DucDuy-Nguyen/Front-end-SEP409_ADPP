import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ChevronLeft, ImagePlus, RefreshCw } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import organizerApi from "../../../api/organizerApi";
import { useAuth } from "../../../hooks/useAuth";
import { useNotificationCreated } from "../../../hooks/useNotificationCreated";
import { useCompetitionUpdated } from "../../../hooks/useCompetitionStarted";
import ModerationBanner from "../../../components/competition/moderation/ModerationBanner";
import CompetitionCover from "../../../components/competition/cover/CompetitionCover";
import CompetitionCoverEditor from "../../../components/competition/cover/CompetitionCoverEditor";
import Modal from "../../../components/common/Modal";
import { CompetitionDetail, CompetitionJudge, OrganizerRole } from "../../../types";
import { badge, dangerBtn, errorMessage, roleLabel, secondaryBtn, statusLabel, surface, typeLabel } from "../shared/organizerUi";
import OverviewTab from "./tabs/OverviewTab";
import ReviewTab from "./tabs/ReviewTab";
import TopicsTab from "./tabs/TopicsTab";
import TeamsTab from "./tabs/TeamsTab";
import RegistrationsTab from "./tabs/RegistrationsTab";
import JudgesTab from "./tabs/JudgesTab";
import BracketTab from "./tabs/BracketTab";
import CertificateTab from "./tabs/CertificateTab";
import ScoringWeightsTab from "./tabs/ScoringWeightsTab";
import MatchScheduleList from "../../../components/competition/bracket/MatchScheduleList";
import SessionsBoard from "../Sessions/SessionsBoard";
import {
  COMPETITIONS_PATH,
  COMPETITION_TABS,
  COMPETITION_TAB_GROUPS,
  SUB_TAB_LABELS,
  competitionPath,
  groupOfTab,
  isCompetitionTab,
  type CompetitionTab,
  type CompetitionTabGroup,
} from "../shared/organizerNav";

type TabId = CompetitionTab;

/**
 * /organizer/competitions/:id[/:tab]: one competition as a workspace. The tab is in the URL, so coming back from a
 * match (grading, watching) or reloading lands on the same tab. Management tabs are for the owner only.
 */
const OrganizerCompetitionDetail: React.FC = () => {
  const { id = "", tab: tabParam } = useParams<{ id: string; tab?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  // "Đã tạo giải. Tải giấy tờ và gửi duyệt để mở đăng ký." comes with the redirect after creating
  const [arrivalNotice] = useState(() => (location.state as { notice?: string } | null)?.notice ?? "");
  const { user } = useAuth();
  const [competition, setCompetition] = useState<CompetitionDetail | null>(null);
  const [myRole, setMyRole] = useState<OrganizerRole | null>(null);
  const [judges, setJudges] = useState<CompetitionJudge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // "Chờ duyệt" of the dashboard (pendingRegistrations): the badge of the registrations tab
  const [pendingCount, setPendingCount] = useState(0);
  // "Ảnh bìa" (owner): opened from the banner
  const [coverOpen, setCoverOpen] = useState(false);
  const refreshPendingCount = useCallback(() => {
    organizerApi
      .getMyCompetitions()
      .then((res) => {
        const mine = res?.success && Array.isArray(res.data) ? res.data.find((c) => String(c.competitionId) === id) : undefined;
        setPendingCount(mine?.pendingRegistrations ?? 0);
      })
      .catch(() => {});
  }, [id]);
  const tab: TabId = isCompetitionTab(tabParam) ? tabParam : "overview";
  // "Tiêu chí chấm" with unsaved weights: leaving the tab (or the page by its links) asks first
  const [scoringDirty, setScoringDirty] = useState(false);
  const [pendingLeave, setPendingLeave] = useState<{ to: string; replace: boolean } | null>(null);
  /** Navigates now, or asks first when the scoring tab has unsaved changes. Returns whether it navigated. */
  const leaveTo = (to: string, replace: boolean): boolean => {
    if (scoringDirty && to !== competitionPath(id, "scoring")) {
      setPendingLeave({ to, replace });
      return false;
    }
    navigate(to, { replace });
    return true;
  };
  // Switching tabs replaces the entry: "back" leaves the competition instead of walking through its tabs
  const requestTab = (t: TabId) => leaveTo(competitionPath(id, t), true);

  const loadJudges = useCallback(async () => {
    try {
      const res = await competitionApi.getJudges(id);
      setJudges(res?.success && Array.isArray(res.data) ? res.data : []);
    } catch {
      setJudges([]);
    }
  }, [id]);

  const loadCompetition = useCallback(async () => {
    setError("");
    try {
      const res = await competitionApi.getCompetitionById(id);
      if (res?.success && res.data) setCompetition(res.data);
      else setError(res?.message || "Không tải được giải.");
    } catch (err) {
      setError(errorMessage(err, "Không tải được giải."));
    }
  }, [id]);

  // An admin hid, blocked or released this competition, or registrations/certificates changed: refresh now
  useNotificationCreated((n) => {
    const notifCompId = Number((n.data as { competitionId?: unknown } | null)?.competitionId);
    if (notifCompId !== Number(id)) return;
    if (
      [
        "COMPETITION_BLOCKED",
        "COMPETITION_UNBLOCKED",
        "COMPETITION_HIDDEN",
        "COMPETITION_UNHIDDEN",
        "COMPETITION_APPROVED",
        "COMPETITION_REVIEW_REJECTED",
        "COMPETITION_CERTIFICATES_READY",
      ].includes(n.type)
    ) {
      void loadCompetition();
    } else if (
      ["COMPETITION_REGISTRATION_RECEIVED", "COMPETITION_REGISTRATION_WITHDRAWN", "TEAM_REGISTRATION_SUBMITTED"].includes(n.type)
    ) {
      refreshPendingCount();
    }
  });

  useCompetitionUpdated((e) => {
    if (Number(e.competitionId) !== Number(id)) return;
    if (e.kind === "judges") {
      void loadJudges();
    } else if (e.kind === "slots") {
      void loadCompetition();
      refreshPendingCount();
    } else if (e.kind === "cancelled" || e.kind === "status" || e.kind === "bracket" || e.kind === "review") {
      void loadCompetition();
    }
  });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const roleReq = organizerApi
      .getMyCompetitions()
      .then((res) => {
        const mine = res?.success && Array.isArray(res.data) ? res.data.find((c) => String(c.competitionId) === id) : undefined;
        if (!cancelled) {
          setMyRole(mine?.myRole ?? null);
          setPendingCount(mine?.pendingRegistrations ?? 0);
        }
      })
      .catch(() => {
        if (!cancelled) setMyRole(null);
      });
    Promise.all([loadCompetition(), loadJudges(), roleReq]).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [id, loadCompetition, loadJudges]);

  const userId = user?.userId ?? (user?.id != null ? Number(user.id) : undefined);
  // The organizer list is the source of the role; the creator is the owner if the list has no entry.
  const role: OrganizerRole | null = myRole ?? (competition && userId != null && competition.createdBy === userId ? "Owner" : null);
  const isOwner = role === "Owner";

  // Registrations and judges: owner only; the live sessions board: owner or judge.
  // A TEAM competition has "Quản lý đội" (owner and judges look, only the owner acts) instead of "Người đăng ký".
  const isTeamCompetition = competition?.competitionType === "TEAM";
  const tabs = useMemo(
    () =>
      COMPETITION_TABS.filter((t) =>
        t.id === "review"
          ? isOwner
          : t.id === "topics" || t.id === "scoring"
          ? role != null
          : t.id === "registrations"
          ? isOwner && !isTeamCompetition
          : t.id === "teams"
            ? isTeamCompetition && role != null
            : t.id === "judges"
              ? isOwner
              : t.id === "certificate"
                ? isOwner
                : t.id === "sessions"
                  ? role != null
                  : true
      ),
    [isOwner, role, isTeamCompetition]
  );

  // A tab this person may not see (e.g. a judge on …/registrations): the URL goes back to the overview
  const tabHidden = !loading && Boolean(competition) && !tabs.some((t) => t.id === tab);
  useEffect(() => {
    if (tabHidden) navigate(competitionPath(id, "overview"), { replace: true });
  }, [tabHidden, id, navigate]);

  // The groups this person has at least one tab in, each with its visible tabs in order
  const groups = useMemo(
    () =>
      COMPETITION_TAB_GROUPS.map((g) => ({ ...g, visible: tabs.filter((t) => g.tabs.includes(t.id)) })).filter((g) => g.visible.length > 0),
    [tabs]
  );
  // Coming back to a group opens the tab last used in it
  const [lastInGroup, setLastInGroup] = useState<Partial<Record<CompetitionTabGroup, TabId>>>({});
  useEffect(() => {
    setLastInGroup((prev) => (prev[groupOfTab(tab)] === tab ? prev : { ...prev, [groupOfTab(tab)]: tab }));
  }, [tab]);
  const openGroup = (g: (typeof groups)[number]): boolean => {
    const last = lastInGroup[g.id];
    const target = last && g.visible.some((t) => t.id === last) ? last : g.visible[0].id;
    return requestTab(target);
  };

  /** Left and right arrows move along a bar of tabs, wrapping around, and keep the focus on the new one. */
  const arrowKeys = <T,>(event: React.KeyboardEvent<HTMLButtonElement>, items: T[], index: number, go: (item: T) => boolean, domId: (item: T) => string) => {
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % items.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + items.length) % items.length;
    if (next >= 0) {
      event.preventDefault();
      if (go(items[next])) document.getElementById(domId(items[next]))?.focus();
    }
  };

  if (loading) {
    return (
      <div role="status" className={`${surface} mx-auto mt-(--s-6) flex max-w-6xl items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
        <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Đang tải giải...
      </div>
    );
  }

  if (!competition) {
    return (
      <div className="mx-auto max-w-6xl space-y-(--s-4) pt-(--s-6)">
        <Link to={COMPETITIONS_PATH} className="inline-flex items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> Quản lý giải đấu
        </Link>
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error || "Không tìm thấy giải."}
        </div>
      </div>
    );
  }

  const activeTab = tabs.some((t) => t.id === tab) ? tab : "overview";
  const activeGroup = groups.find((g) => g.visible.some((t) => t.id === activeTab)) ?? groups[0];
  const showSubTabs = activeGroup.visible.length > 1;
  const pendingBadge = (testId?: string) =>
    pendingCount > 0 && (
      <span
        data-testid={testId}
        aria-label={`${pendingCount} chờ duyệt`}
        className="ml-(--s-2) inline-flex min-w-5 items-center justify-center rounded-full bg-ap-danger px-1.5 text-(length:--text-caption) font-semibold tabular-nums text-white"
      >
        {pendingCount}
      </span>
    );

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-6) pb-(--s-8)">
      <section className="space-y-(--s-3) pt-(--s-4)">
        <Link
          to={COMPETITIONS_PATH}
          onClick={(e) => {
            if (scoringDirty) {
              e.preventDefault();
              leaveTo(COMPETITIONS_PATH, false);
            }
          }}
          className="inline-flex min-h-9 items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> Quản lý giải đấu
        </Link>
        <div className="relative">
          <CompetitionCover
            imageUrl={competition.imageUrl}
            title={competition.title}
            size="banner"
            eager
            className="aspect-video w-full rounded-ap-xl shadow-ap-sm sm:aspect-[21/9]"
          />
          {isOwner && (
            <button
              type="button"
              data-testid="open-cover-editor"
              onClick={() => setCoverOpen(true)}
              disabled={Boolean(competition.isBlocked)}
              title={competition.isBlocked ? "Giải đang bị khóa" : undefined}
              className="absolute bottom-(--s-3) right-(--s-3) inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) rounded-ap-pill bg-(--glass-bg) px-(--s-4) text-(length:--text-callout) font-medium text-label shadow-ap-sm backdrop-blur-md transition-transform duration-(--t-fast) ease-ap hover:text-accent active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <ImagePlus size={16} aria-hidden="true" />
              {competition.imageUrl ? "Đổi ảnh bìa" : "Thêm ảnh bìa"}
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-(--s-2)">
          {role && <span className={`${badge} ${isOwner ? "bg-accent-soft text-accent" : "bg-canvas-secondary text-label-secondary"}`}>{roleLabel(role)}</span>}
          <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{typeLabel(competition.competitionType)}</span>
          <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{statusLabel(competition.status)}</span>
        </div>
        <h1 className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">{competition.title}</h1>
      </section>

      <ModerationBanner isBlocked={competition.isBlocked} isHidden={competition.isHidden} blockReason={competition.blockReason} audience="organizer" />

      <div className="space-y-(--s-3)">
        <div role="tablist" aria-label="Quản lý giải" className="flex gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1">
          {groups.map((g, i) => {
            const selected = activeGroup.id === g.id;
            return (
              <button
                key={g.id}
                id={`org-group-${g.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`org-panel-${activeTab}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => openGroup(g)}
                onKeyDown={(e) => arrowKeys(e, groups, i, openGroup, (x) => `org-group-${x.id}`)}
                className={`min-h-10 flex-1 shrink-0 cursor-pointer whitespace-nowrap rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                  selected ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
                }`}
              >
                {g.label}
                {g.id === "people" && (!selected || g.visible.length === 1) && pendingBadge("group-pending-count")}
              </button>
            );
          })}
        </div>

        {showSubTabs && (
          <div role="tablist" aria-label={activeGroup.label} className="flex flex-wrap gap-(--s-2)">
            {activeGroup.visible.map((t, i) => {
              const selected = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  id={`org-tab-${t.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`org-panel-${t.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => requestTab(t.id)}
                  onKeyDown={(e) => arrowKeys(e, activeGroup.visible, i, (x) => requestTab(x.id), (x) => `org-tab-${x.id}`)}
                  className={`inline-flex min-h-9 cursor-pointer items-center rounded-ap-pill px-(--s-4) text-(length:--text-callout) transition-[background-color,color] duration-(--t-fast) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                    selected ? "bg-accent-soft font-semibold text-accent" : "font-medium text-label-secondary hover:bg-canvas-secondary hover:text-label"
                  }`}
                >
                  {SUB_TAB_LABELS[t.id] ?? t.label}
                  {(t.id === "registrations" || t.id === "teams") && pendingBadge("registrations-pending-count")}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div
        id={`org-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={showSubTabs ? `org-tab-${activeTab}` : `org-group-${activeGroup.id}`}
      >
        {activeTab === "overview" && <OverviewTab competition={competition} isOwner={isOwner} onChanged={loadCompetition} />}
        {activeTab === "topics" && <TopicsTab competition={competition} isOwner={isOwner} />}
        {activeTab === "review" && <ReviewTab competition={competition} onChanged={loadCompetition} initialNotice={arrivalNotice} />}
        {activeTab === "registrations" && <RegistrationsTab competition={competition} onPendingChanged={refreshPendingCount} />}
        {activeTab === "teams" && <TeamsTab competitionId={competition.competitionId} isOwner={isOwner} onChanged={refreshPendingCount} />}
        {activeTab === "judges" && <JudgesTab competitionId={competition.competitionId} judges={judges} onChanged={loadJudges} />}
        {activeTab === "sessions" && <SessionsBoard competitionId={competition.competitionId} embedded />}
        {activeTab === "schedule" && <MatchScheduleList competitionId={competition.competitionId} canSchedule={isOwner} />}
        {activeTab === "bracket" && (
          <BracketTab competition={competition} judges={judges} isOwner={isOwner} isJudge={role === "Judge"} onChanged={loadCompetition} />
        )}
        {activeTab === "certificate" && <CertificateTab competition={competition} />}
        {activeTab === "scoring" && <ScoringWeightsTab competition={competition} isOwner={isOwner} onDirtyChange={setScoringDirty} />}
      </div>

      {pendingLeave && (
        <Modal
          isOpen
          onClose={() => setPendingLeave(null)}
          title="Bỏ thay đổi chưa lưu?"
          footer={
            <>
              <button type="button" className={secondaryBtn} onClick={() => setPendingLeave(null)} autoFocus>
                Ở lại
              </button>
              <button
                type="button"
                className={dangerBtn}
                onClick={() => {
                  const next = pendingLeave;
                  setPendingLeave(null);
                  setScoringDirty(false);
                  navigate(next.to, { replace: next.replace });
                }}
              >
                Rời đi
              </button>
            </>
          }
        >
          <p className="text-(length:--text-callout) text-label-secondary">Tỉ lệ tiêu chí chấm chưa được lưu. Rời đi sẽ mất các thay đổi này.</p>
        </Modal>
      )}

      {isOwner && coverOpen && (
        <Modal isOpen={coverOpen} onClose={() => setCoverOpen(false)} title="Ảnh bìa giải đấu" maxWidth="max-w-2xl">
          <CompetitionCoverEditor
            competitionId={competition.competitionId}
            title={competition.title}
            imageUrl={competition.imageUrl ?? null}
            disabled={Boolean(competition.isBlocked)}
            onChange={() => void loadCompetition()}
          />
        </Modal>
      )}
    </div>
  );
};

export default OrganizerCompetitionDetail;
