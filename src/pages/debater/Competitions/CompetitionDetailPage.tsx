import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { TEAM_REFRESH_MS, TEAM_STATUS } from "../../../constants/competitionTeam";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  Clock,
  GitBranch,
  LogOut,
  PlusCircle,
  RefreshCw,
  Send,
  Settings,
  Shield,
  Swords,
  Trophy,
  UserPlus,
  Users,
  UserX,
  X,
} from "lucide-react";
import { useAuth } from "../../../hooks/useAuth";
import { useCompetitionStarted, useCompetitionUpdated, useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import { useNotificationCreated } from "../../../hooks/useNotificationCreated";
import MyMatchCard from "../../../components/competition/common/MyMatchCard";
import { eliminatedLabel, isEliminated, lastLossText, lastLostMatch } from "../../../utils/myCompetitionStanding";
import ModerationBanner from "../../../components/competition/moderation/ModerationBanner";
import CompetitionCover from "../../../components/competition/cover/CompetitionCover";
import TeamInviteSearch from "../../../components/competition/team/TeamInviteSearch";
import AppToast from "../../../components/common/AppToast";
import { UserCodeTag } from "../../../components/common/UserCode";
import { formatUserCode } from "../../../utils/userCode";
import competitionApi from "../../../api/competitionApi";
import type { MyCompetition, MyMatch } from "../../../types";
import { useCompetitionDetail, CompetitionDetailTab } from "../../../components/competition/management/useCompetitionDetail";
import CompetitionBracketView from "../../../components/competition/bracket/CompetitionBracketView";
import MatchScheduleList from "../../../components/competition/bracket/MatchScheduleList";
import CompetitionPodium from "../../../components/competition/bracket/CompetitionPodium";
import MyCompetitionCertificate from "../../../components/competition/certificate/MyCompetitionCertificate";
import ChampionCertificateViewer from "../../../components/competition/bracket/ChampionCertificateViewer";
import { formatDate, formatDateTime } from "../../../utils/formatDate";
import { statusLabel } from "../../organizer/shared/organizerUi";
import { formatLocalDateTime } from "../../../utils/competitionTime";
import CompetitionTime from "../../../components/competition/common/CompetitionTime";
import ParticipantTermsReader from "../../../components/terms/ParticipantTermsReader";
import { useParticipantTerms } from "../../../hooks/useParticipantTerms";

// ── Shared looks ─────────────────────────────────────────────
const surface = "rounded-ap-xl bg-elevated shadow-ap-sm";
const badge = "inline-flex items-center gap-1 rounded-full px-(--s-3) py-0.5 text-(length:--text-caption) font-medium";
const btn =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,transform,color] duration-(--t-fast) ease-ap active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60";
const primaryBtn = `${btn} bg-accent text-accent-contrast hover:bg-accent-hover focus-visible:ring-accent/40`;
const secondaryBtn = `${btn} bg-canvas-secondary text-label hover:text-accent focus-visible:ring-accent/30`;
const dangerBtn = `${btn} bg-ap-danger/10 text-ap-danger hover:bg-ap-danger/15 focus-visible:ring-ap-danger/30`;
const fieldClass =
  "h-11 w-full rounded-ap-md border border-transparent bg-canvas-secondary px-(--s-4) text-(length:--text-callout) text-label outline-none placeholder:text-label-tertiary focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25";
const sectionLabel = "text-(length:--text-caption) font-medium uppercase tracking-wider text-label-secondary";

const REG_STATUS: Record<string, { text: string; tone: string }> = {
  Approved: { text: "Đã duyệt", tone: "bg-accent-soft text-accent" },
  Pending: { text: "Đang chờ duyệt", tone: "bg-ap-warning/15 text-label" },
  Rejected: { text: "Bị từ chối", tone: "bg-ap-danger/10 text-ap-danger" },
};

const TAB_IDS: CompetitionDetailTab[] = ["overview", "registration", "teams", "judges", "bracket", "schedule"];

/** A small sheet for one short form (cancel reason, team name, invite). */
const Sheet: React.FC<{ title: string; onClose: () => void; busy?: boolean; children: React.ReactNode }> = ({
  title,
  onClose,
  busy,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  // Latest close handler; closing is blocked while a request runs
  const closeRef = useRef(() => {});
  closeRef.current = () => {
    if (!busy) onClose();
  };
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("input, textarea")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm animate-fade-in motion-reduce:animate-none sm:items-center"
      onClick={(e) => e.target === e.currentTarget && closeRef.current()}
    >
      <div ref={ref} className="w-full max-w-md space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg">
        <div className="flex items-start justify-between gap-(--s-3)">
          <h2 className="text-(length:--text-headline) font-semibold">{title}</h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => closeRef.current()}
            disabled={busy}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

/** /debater/competitions/:id: one competition, for a participant. */


const CompetitionDetailPage: React.FC = () => {
  const { id = "" } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const competitionId = Number(id) || null;
  // Read once: the hook reloads when initialTab changes, so later tab clicks must not change it
  const [initialTab] = useState<CompetitionDetailTab>(() => {
    const t = searchParams.get("tab") as CompetitionDetailTab | null;
    return t && TAB_IDS.includes(t) ? t : "overview";
  });

  // The participant terms: ticked before registering, creating a team or joining one
  const terms = useParticipantTerms(competitionId);
  const d = useCompetitionDetail({
    competitionId,
    isOpen: true,
    currentUser: user,
    initialTab,
    termsGuard: { ensure: terms.ensureAccepted, onRequired: terms.onRequired, isRequired: terms.isRequiredError },
  });
  // "Đã gửi lời mời tới …": a toast, so it shows above the invite sheet
  const [inviteToast, setInviteToast] = useState<string | null>(null);
  const { competition, activeTab } = d;

  // "Xem sơ đồ" from the toast while already here: follow ?tab= in the URL
  const urlTab = searchParams.get("tab") as CompetitionDetailTab | null;
  useEffect(() => {
    if (urlTab && TAB_IDS.includes(urlTab)) d.setActiveTab(urlTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab]);

  // My current match here, from /api/me/competitions
  const [myMatch, setMyMatch] = useState<MyMatch | null>(null);
  // I am out of this competition while it still runs: I watch, no match actions
  const [myOut, setMyOut] = useState<MyCompetition | null>(null);
  const loadMyMatch = useCallback(async () => {
    if (competitionId == null || user?.userId == null) return;
    try {
      const res = await competitionApi.getMyCompetitions("active");
      const mine = res?.success && Array.isArray(res.data) ? res.data.find((c) => c.competitionId === competitionId) : undefined;
      const out = mine && isEliminated(mine) ? mine : null;
      setMyOut(out);
      setMyMatch(out ? null : (mine?.currentMatch ?? null));
    } catch {
      setMyMatch(null);
      setMyOut(null);
    }
  }, [competitionId, user?.userId]);
  useEffect(() => {
    void loadMyMatch();
  }, [loadMyMatch]);

  // This competition just started (SignalR): reload it and its bracket
  const [bracketReload, setBracketReload] = useState(0);
  useCompetitionStarted((e) => {
    if (competitionId != null && e.competitionId === competitionId) {
      void d.loadData();
      void loadMyMatch();
      setBracketReload((k) => k + 1);
    }
  });
  useCompetitionUpdated((e) => {
    if (competitionId == null || Number(e.competitionId) !== competitionId) return;
    if (e.kind === "bracket") {
      setBracketReload((k) => k + 1);
      void loadMyMatch();
    } else if (e.kind === "slots") {
      void d.loadData();
      void d.refreshTeams();
    } else if (e.kind === "cancelled" || e.kind === "status") {
      void d.loadData();
      void loadMyMatch();
      setBracketReload((k) => k + 1);
    }
  });
  // Realtime registration / team approval, rejection, removal, invitation, member changes, or match-ready notifications
  useNotificationCreated((n) => {
    if (competitionId == null) return;
    const notifCompId = Number(n.data?.competitionId);
    if (notifCompId !== competitionId) return;
    if (
      n.type === "COMPETITION_REGISTRATION_APPROVED" ||
      n.type === "COMPETITION_REGISTRATION_REJECTED" ||
      n.type === "COMPETITION_REGISTRATION_REMOVED" ||
      n.type === "COMPETITION_PARTICIPANT_ADDED" ||
      n.type === "TEAM_APPROVED" ||
      n.type === "TEAM_REJECTED" ||
      n.type === "TEAM_REMOVED" ||
      n.type === "TEAM_INVITATION_RECEIVED" ||
      n.type === "TEAM_INVITATION_ACCEPTED" ||
      n.type === "TEAM_INVITATION_DECLINED" ||
      n.type === "TEAM_INVITATION_CANCELLED" ||
      n.type === "TEAM_MEMBER_LEFT" ||
      n.type === "TEAM_MEMBER_REMOVED" ||
      n.type === "TEAM_WITHDRAWN"
    ) {
      void d.loadData();
      void d.refreshTeams();
      void loadMyMatch();
    } else if (n.type === "COMPETITION_MATCH_READY") {
      void loadMyMatch();
      setBracketReload((k) => k + 1);
    }
  });
  // A match here got a room or a time
  const onMyMatchEvent = (e: { competitionId: number }) => {
    if (competitionId != null && e.competitionId === competitionId) {
      void loadMyMatch();
      setBracketReload((k) => k + 1);
    }
  };
  useMyMatchEvents({
    onReady: onMyMatchEvent,
    onScheduled: onMyMatchEvent,
    onForfeited: onMyMatchEvent,
    // My match changed state: its badge now, then read again (the bracket view updates itself)
    onStatusChanged: (e) => {
      if (competitionId == null || Number(e.competitionId) !== competitionId) return;
      setMyMatch((m) =>
        m && m.matchId === e.matchId ? { ...m, status: e.status as MyMatch["status"], evaluationStatus: e.evaluationStatus ?? m.evaluationStatus } : m
      );
      void loadMyMatch();
    },
    // Marks update at once, without a reload
    onCheckIn: (e) =>
      setMyMatch((m) =>
        m && m.matchId === e.matchId
          ? { ...m, checkIn: { ...(m.checkIn ?? { proReady: false, conReady: false }), proReady: e.proReady, conReady: e.conReady } }
          : m
      ),
  });

  // No push for team changes: while the competition is before its start, the team page reloads itself every 15 s
  // (only when visible) and when the tab comes back, e.g. a teammate left (→ "Đang lập đội") or the organizer decided
  const refreshTeams = d.refreshTeams;
  const watchTeam =
    d.competition?.competitionType === "TEAM" &&
    d.myTeam != null &&
    (d.competition.status === "OpenRegistration" || d.competition.status === "RegistrationClosed");
  useEffect(() => {
    if (!watchTeam) return;
    const refreshIfVisible = () => {
      if (document.visibilityState !== "hidden") void refreshTeams();
    };
    const timer = setInterval(refreshIfVisible, TEAM_REFRESH_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    window.addEventListener("focus", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
      window.removeEventListener("focus", refreshIfVisible);
    };
  }, [watchTeam, refreshTeams]);

  // The hook starts with loading=false; "settled" turns true once its first load has finished
  const [settled, setSettled] = useState(false);
  const wasLoading = useRef(false);
  useEffect(() => {
    if (wasLoading.current && !d.loading) setSettled(true);
    wasLoading.current = d.loading;
  }, [d.loading]);

  // The open tab lives in the URL, so it survives a reload and can be shared
  const selectTab = (tab: CompetitionDetailTab) => {
    d.setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === "overview") next.delete("tab");
    else next.set("tab", tab);
    setSearchParams(next, { replace: true });
  };

  const backLink = (
    <Link
      to="/debater/competitions"
      className="inline-flex min-h-9 items-center gap-1 text-(length:--text-callout) text-accent hover:underline focus-visible:outline-none focus-visible:underline"
    >
      <ChevronLeft size={16} aria-hidden="true" /> Giải đấu
    </Link>
  );

  if (!competition && competitionId != null && !settled) {
    return (
      <div className="mx-auto max-w-5xl space-y-(--s-5) pt-(--s-4)">
        {backLink}
        <div role="status" aria-label="Đang tải" className="space-y-(--s-4)">
          <div className="h-10 w-2/3 animate-pulse rounded-ap-md bg-canvas-secondary motion-reduce:animate-none" />
          <div className="h-5 w-1/3 animate-pulse rounded bg-canvas-secondary motion-reduce:animate-none" />
          <div className="h-40 animate-pulse rounded-ap-xl bg-canvas-secondary motion-reduce:animate-none" />
        </div>
      </div>
    );
  }

  if (!competition) {
    return (
      <div className="mx-auto max-w-5xl space-y-(--s-5) pt-(--s-4)">
        {backLink}
        <div className={`${surface} space-y-(--s-3) px-(--s-6) py-(--s-8) text-center`}>
          <Trophy size={28} className="mx-auto text-label-tertiary" aria-hidden="true" />
          <p className="text-(length:--text-headline) font-semibold">Không tìm thấy giải đấu</p>
          <p className="text-(length:--text-callout) text-label-secondary">{d.errorMsg || "Giải đấu không tồn tại hoặc đã bị xóa."}</p>
          <button type="button" onClick={() => void d.loadData()} className={secondaryBtn}>
            <RefreshCw size={16} aria-hidden="true" /> Thử lại
          </button>
        </div>
      </div>
    );
  }

  const isTeam = competition.competitionType === "TEAM";
  // A blocked competition is frozen: no registering, no new teams, no check-in
  const isBlocked = Boolean(competition.isBlocked);
  const isRegistrationOpen = competition.status === "OpenRegistration" && !isBlocked;
  const manageLink = `/organizer/competitions/${competition.competitionId}`;
  // Only approved teams are public; a team being formed or waiting for approval is not shown to others
  const activeTeams = d.teams.filter((t) => t.status === "Active");
  const myTeamStatus = String(d.myTeam?.status ?? "");
  const teamIsEditable = myTeamStatus === "Forming" || myTeamStatus === "Rejected";
  const hasTeammate = (d.myTeam?.members?.length ?? 0) > 0;
  const pendingInvitations = d.myInvitations.filter((inv) => inv.status === "Pending");

  const tabs = [
    { id: "overview" as const, label: "Tổng quan" },
    ...(isTeam
      ? [{ id: "teams" as const, label: `Đội thi (${activeTeams.length})` }]
      : [{ id: "registration" as const, label: "Đăng ký" }]),
    { id: "judges" as const, label: `Giám khảo (${d.judges.length})` },
    { id: "bracket" as const, label: "Nhánh đấu" },
    { id: "schedule" as const, label: "Lịch thi đấu" },
  ];
  const currentTab = tabs.some((t) => t.id === activeTab) ? activeTab : "overview";

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next >= 0) {
      event.preventDefault();
      selectTab(tabs[next].id);
      document.getElementById(`cd-tab-${tabs[next].id}`)?.focus();
    }
  };

  // The one main action of the page, depending on who I am and where the competition is
  const primaryAction = (() => {
    if (d.isCreator) {
      return (
        <Link to={manageLink} className={primaryBtn}>
          <Settings size={16} aria-hidden="true" /> Quản lý giải
        </Link>
      );
    }
    if (competition.status === "Ongoing" && myOut) {
      if (currentTab === "bracket") return null;
      return (
        <button type="button" onClick={() => selectTab("bracket")} className={primaryBtn}>
          <GitBranch size={16} aria-hidden="true" /> Xem nhánh đấu
        </button>
      );
    }
    if (competition.status === "Ongoing" && d.isParticipantApproved) {
      return (
        <button type="button" onClick={() => selectTab("bracket")} className={primaryBtn}>
          <Swords size={16} aria-hidden="true" /> Xem trận của bạn
        </button>
      );
    }
    if (!isRegistrationOpen || d.isOrganizerOrJudge) return null;
    if (!isTeam && !d.myRegistration) {
      // The terms and the one register button are in the "Đăng ký" tab
      if (currentTab === "registration") return null;
      return (
        <button type="button" onClick={() => selectTab("registration")} className={primaryBtn}>
          Đọc quy định &amp; đăng ký
        </button>
      );
    }
    if (isTeam && !d.myTeam) {
      if (currentTab === "teams") return null;
      return (
        <button type="button" onClick={() => selectTab("teams")} className={primaryBtn}>
          Đọc quy định &amp; tạo đội
        </button>
      );
    }
    return null;
  })();

  return (
    <div className="mx-auto max-w-5xl space-y-(--s-6) pb-(--s-8) animate-fade-in motion-reduce:animate-none">
      {/* Header */}
      <section className="space-y-(--s-4) pt-(--s-4)">
        {backLink}
        <CompetitionCover
          imageUrl={competition.imageUrl}
          title={competition.title}
          size="banner"
          eager
          className="aspect-video w-full rounded-ap-xl shadow-ap-sm sm:aspect-[21/9]"
        />
        <div className="flex flex-col gap-(--s-5) sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-(--s-3)">
            <div className="flex flex-wrap items-center gap-(--s-2)">
              <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{statusLabel(String(competition.status))}</span>
              <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{isTeam ? "Đồng đội" : "Cá nhân"}</span>
              {d.isCreator && <span className={`${badge} bg-accent-soft text-accent`}>Bạn là chủ giải</span>}
              {!d.isCreator && d.isJudge && <span className={`${badge} bg-accent-soft text-accent`}>Bạn là giám khảo</span>}
            </div>
            <h1 className="text-(length:--text-hero) font-bold leading-(--leading-tight) tracking-(--tracking-display)">{competition.title}</h1>
            <p className="flex flex-wrap gap-x-(--s-5) gap-y-1 text-(length:--text-callout) text-label-secondary">
              <CompetitionTime times={competition} />
              {(competition.maxParticipants ?? 0) > 0 && (
                <span className="inline-flex items-center gap-(--s-2)">
                  <Users size={15} aria-hidden="true" /> Tối đa {competition.maxParticipants} {isTeam ? "đội" : "thí sinh"}
                </span>
              )}
            </p>
          </div>
          {primaryAction && <div className="shrink-0">{primaryAction}</div>}
        </div>
      </section>

      {/* Messages */}
      {d.errorMsg && (
        <div role="alert" className="flex items-center gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={18} className="shrink-0 text-ap-danger" aria-hidden="true" />
          <span>{d.errorMsg}</span>
        </div>
      )}
      {d.successMsg && (
        <div role="status" className="flex items-center gap-(--s-3) rounded-ap-md bg-accent-soft p-(--s-3) text-(length:--text-callout)">
          <CheckCircle2 size={18} className="shrink-0 text-accent" aria-hidden="true" />
          <span>{d.successMsg}</span>
        </div>
      )}

      <ModerationBanner isBlocked={isBlocked} audience="learner" />
      {myOut && competition.status === "Ongoing" && (
        <section data-testid="my-eliminated" aria-label="Kết quả của bạn" className={`${surface} space-y-1 p-(--s-5)`}>
          <p className="font-semibold">{eliminatedLabel(myOut)}</p>
          {lastLossText(lastLostMatch(myOut)) && (
            <p className="text-(length:--text-callout) tabular-nums text-label-secondary">Trận gần nhất: {lastLossText(lastLostMatch(myOut))}</p>
          )}
        </section>
      )}
      {myMatch && !myOut && <MyMatchCard match={myMatch} title="Trận của bạn" competitionId={competition.competitionId} checkInDisabled={isBlocked} onChanged={() => void loadMyMatch()} />}

      {/* Where things stand while the competition runs */}
      {competition.status === "Ongoing" && (
        <div className={`${surface} flex items-start gap-(--s-3) p-(--s-5)`}>
          <span className="relative mt-1.5 flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
          </span>
          <div className="space-y-1">
            <p className="font-semibold">Giải đang diễn ra</p>
            <p className="text-(length:--text-callout) leading-(--leading-body) text-label-secondary">
              {myOut
                ? "Bạn đã dừng bước ở giải này. Bạn vẫn xem được nhánh đấu, kết quả các trận và theo dõi các trận đang diễn ra."
                : d.isParticipantApproved
                ? "Bạn đã được duyệt. Mở tab Nhánh đấu để xem trận và vào phòng tranh biện."
                : d.isOrganizerOrJudge
                  ? "Theo dõi các cặp đấu ở tab Nhánh đấu. Chấm trận trong khu Ban tổ chức."
                  : d.isParticipantPending
                    ? "Đơn của bạn đang chờ duyệt. Bạn vào phòng tranh biện được ngay khi đơn được duyệt."
                    : "Các trận tranh biện đang diễn ra."}
            </p>
          </div>
        </div>
      )}

      {competition.status === "Completed" && (
        <>
          {/* Top 1 and top 2, then my certificate if I took part */}
          <CompetitionPodium
            competitionId={competition.competitionId}
            competitionType={competition.competitionType}
            championName={competition.championName}
            myUserId={user?.userId ?? null}
            myTeamId={d.myTeam?.teamId ?? null}
          />
          {user?.userId != null && (
            <MyCompetitionCertificate
              competitionId={competition.competitionId}
              participated={Boolean(d.isParticipantApproved || d.myTeam)}
            />
          )}
          <ChampionCertificateViewer
            competitionId={competition.competitionId}
            championName={competition.championName}
            isChampion={
              (competition.championUserId != null && user?.userId === competition.championUserId) ||
              (competition.championTeamId != null && d.myTeam?.teamId === competition.championTeamId)
            }
          />
        </>
      )}

      {/* Tabs */}
      <div role="tablist" aria-label="Thông tin giải đấu" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            id={`cd-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={currentTab === t.id}
            aria-controls={`cd-panel-${t.id}`}
            tabIndex={currentTab === t.id ? 0 : -1}
            onClick={() => selectTab(t.id)}
            onKeyDown={(e) => onTabKeyDown(e, i)}
            className={`min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
              currentTab === t.id ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div id={`cd-panel-${currentTab}`} role="tabpanel" aria-labelledby={`cd-tab-${currentTab}`} className="space-y-(--s-5)">
        {/* Overview */}
        {currentTab === "overview" && (
          <>
            <div className={`${surface} p-(--s-6)`}>
              <h2 className={sectionLabel}>Giới thiệu</h2>
              <p className="mt-(--s-3) max-w-[680px] whitespace-pre-line text-(length:--text-body) leading-(--leading-body)">
                {competition.description || "Chưa có mô tả chi tiết cho cuộc thi này."}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-(--s-4) sm:grid-cols-2">
              <div className={`${surface} space-y-(--s-2) p-(--s-5)`}>
                <p className="flex items-center gap-(--s-2) font-semibold">
                  <Calendar size={16} className="text-accent" aria-hidden="true" /> Đăng ký
                </p>
                <dl className="space-y-1 text-(length:--text-callout) text-label-secondary">
                  <div>
                    <dt className="inline">Mở đăng ký (dự kiến): </dt>
                    <dd className="inline text-label">{formatLocalDateTime(competition.registrationStart)}</dd>
                  </div>
                  <div>
                    <dt className="inline">Hạn đăng ký: </dt>
                    <dd className="inline text-label">{formatLocalDateTime(competition.registrationEnd)}</dd>
                  </div>
                </dl>
              </div>
              <div className={`${surface} space-y-(--s-2) p-(--s-5)`}>
                <p className="flex items-center gap-(--s-2) font-semibold">
                  <Trophy size={16} className="text-accent" aria-hidden="true" /> Thi đấu
                </p>
                <CompetitionTime times={competition} withIcon={false} className="text-(length:--text-callout) text-label" />
                {competition.endDate && !competition.completedAt && (
                  <p className="text-(length:--text-callout) text-label-secondary">Kết thúc dự kiến: {formatLocalDateTime(competition.endDate)}</p>
                )}
              </div>
            </div>
            {competition.createdByName && (
              <p className="text-(length:--text-callout) text-label-secondary">
                Ban tổ chức: <span className="font-medium text-label">{competition.createdByName}</span> · tạo ngày {formatDate(competition.createdAt)}
              </p>
            )}
          </>
        )}

        {/* Individual registration */}
        {currentTab === "registration" && !isTeam && (
          <>
            {d.myRegistration ? (
              <div className={`${surface} space-y-(--s-4) p-(--s-6)`}>
                <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
                  <h2 className="text-(length:--text-headline) font-semibold">Đăng ký của bạn</h2>
                  <span className={`${badge} ${REG_STATUS[d.myRegistration.status]?.tone ?? "bg-canvas-secondary text-label-secondary"}`}>
                    {REG_STATUS[d.myRegistration.status]?.text ?? "Đã hủy"}
                  </span>
                </div>
                <dl className="grid grid-cols-1 gap-(--s-3) text-(length:--text-callout) sm:grid-cols-3">
                  <div>
                    <dt className="text-label-secondary">Họ tên</dt>
                    <dd className="font-medium">{d.myRegistration.userName}</dd>
                  </div>
                  <div>
                    <dt className="text-label-secondary">Email</dt>
                    <dd className="truncate font-medium">{d.myRegistration.userEmail}</dd>
                  </div>
                  <div>
                    <dt className="text-label-secondary">Đăng ký lúc</dt>
                    <dd className="font-medium">{formatDateTime(d.myRegistration.registeredAt)}</dd>
                  </div>
                </dl>
                {d.myRegistration.note && (
                  <p className="rounded-ap-md bg-canvas-secondary p-(--s-3) text-(length:--text-callout)">Ghi chú từ Ban tổ chức: {d.myRegistration.note}</p>
                )}
                {competition.status === "Completed" && (
                  <p className="text-(length:--text-callout) text-label-secondary">Cuộc thi đã kết thúc. Cảm ơn bạn đã tham gia!</p>
                )}
                {d.canCancelRegistration && (
                  <button type="button" onClick={() => d.setShowCancelModal(true)} disabled={d.actionLoading} className={dangerBtn}>
                    Hủy đăng ký
                  </button>
                )}
              </div>
            ) : d.isOrganizerOrJudge ? (
              <div className={`${surface} space-y-(--s-3) px-(--s-6) py-(--s-7) text-center`}>
                <Shield size={28} className="mx-auto text-accent" aria-hidden="true" />
                <p className="text-(length:--text-headline) font-semibold">Bạn là {d.isCreator ? "chủ giải" : "giám khảo"} của giải này</p>
                <p className="mx-auto max-w-md text-(length:--text-callout) text-label-secondary">
                  Để công bằng, bạn không thi đấu với tư cách thí sinh.
                </p>
                <Link to={manageLink} className={secondaryBtn}>
                  <Settings size={16} aria-hidden="true" /> Mở khu Ban tổ chức
                </Link>
              </div>
            ) : (
              <div className={`${surface} space-y-(--s-3) px-(--s-6) py-(--s-7) text-center`}>
                <Trophy size={28} className="mx-auto text-label-tertiary" aria-hidden="true" />
                <p className="text-(length:--text-headline) font-semibold">Bạn chưa đăng ký giải này</p>
                <p className="mx-auto max-w-md text-(length:--text-callout) text-label-secondary">
                  Đơn đăng ký được gửi tới Ban tổ chức để xét duyệt.
                </p>
                {isRegistrationOpen ? (
                  <div className="mx-auto max-w-2xl space-y-(--s-4) text-left">
                    <ParticipantTermsReader terms={terms} />
                    <div className="text-center">
                      <button type="button" onClick={() => void d.handleRegisterIndividual()} disabled={d.actionLoading || !terms.agreed} className={primaryBtn}>
                        {d.actionLoading ? "Đang xử lý..." : "Đăng ký tham gia"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-(length:--text-callout) font-medium">Giải hiện không mở đăng ký.</p>
                )}
              </div>
            )}
          </>
        )}

        {/* Teams */}
        {currentTab === "teams" && isTeam && (
          <>
            <p className="flex items-start gap-(--s-2) text-(length:--text-callout) text-label-secondary">
              <Shield size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              Mỗi đội tối đa 2 người: 1 đội trưởng và 1 thành viên. Mỗi người chỉ thuộc một đội trong giải.
            </p>

            {d.myTeam ? (
              <div data-testid="my-team" className={`${surface} space-y-(--s-5) p-(--s-6)`}>
                <div className="flex flex-wrap items-center justify-between gap-(--s-2)">
                  <div>
                    <p className="text-(length:--text-caption) font-medium text-accent">{d.isCaptain ? "Bạn là đội trưởng" : "Bạn là thành viên"}</p>
                    <h2 className="text-(length:--text-title) font-semibold">{d.myTeam.teamName}</h2>
                  </div>
                  <span data-testid="my-team-status" className={`${badge} ${TEAM_STATUS[myTeamStatus]?.tone ?? "bg-canvas-secondary text-label-secondary"}`}>
                    {TEAM_STATUS[myTeamStatus]?.label ?? myTeamStatus}
                  </span>
                </div>

                {myTeamStatus === "Rejected" && (
                  <div role="status" data-testid="team-rejected-banner" className="flex items-start gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout) text-label">
                    <AlertCircle size={16} className="mt-0.5 shrink-0 text-ap-danger" aria-hidden="true" />
                    Ban tổ chức đã từ chối đơn. Bạn có thể đổi đồng đội và gửi lại.
                  </div>
                )}
                {myTeamStatus === "Pending" && (
                  <p data-testid="team-pending-note" className="flex items-center gap-(--s-2) text-(length:--text-callout) text-label-secondary">
                    <Clock size={16} className="shrink-0 text-ap-warning" aria-hidden="true" />
                    Đã gửi đơn, đang chờ duyệt
                  </p>
                )}

                <ul aria-label="Thành viên đội" className="grid grid-cols-1 gap-(--s-3) sm:grid-cols-2">
                  <li className="rounded-ap-md bg-canvas-secondary p-(--s-4)">
                    <p className="text-(length:--text-caption) text-label-secondary">Đội trưởng</p>
                    <p className="font-medium">
                      {d.myTeam.captainName || `Người dùng ${formatUserCode(d.myTeam.captainUserCode)}`.trim()}
                      {d.isCaptain && <span className="text-label-secondary"> (bạn)</span>}
                    </p>
                    <UserCodeTag code={d.myTeam.captainUserCode} className="text-(length:--text-caption) text-label-secondary" />
                  </li>
                  <li className="flex items-center justify-between gap-(--s-2) rounded-ap-md bg-canvas-secondary p-(--s-4)">
                    <div>
                      <p className="text-(length:--text-caption) text-label-secondary">Đồng đội</p>
                      {hasTeammate ? (
                        <>
                          <p className="font-medium">{d.myTeam.members[0].fullName || d.myTeam.members[0].email}</p>
                          <UserCodeTag code={d.myTeam.members[0].userCode} className="text-(length:--text-caption) text-label-secondary" />
                        </>
                      ) : (
                        <p className="text-label-secondary">Còn trống (1/2)</p>
                      )}
                    </div>
                    {/* Inviting or changing the teammate: only while the team is being formed (or was turned down) */}
                    {d.isCaptain && teamIsEditable && (hasTeammate ? (
                      <button
                        type="button"
                        onClick={() => void d.handleKickMember(d.myTeam!.members[0].userId)}
                        disabled={d.actionLoading}
                        aria-label="Mời đồng đội ra khỏi đội"
                        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-ap-danger hover:bg-ap-danger/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ap-danger/30 disabled:opacity-60"
                      >
                        <UserX size={18} aria-hidden="true" />
                      </button>
                    ) : (
                      isRegistrationOpen && (
                        <button type="button" onClick={() => d.setShowInviteModal(true)} className={secondaryBtn}>
                          <UserPlus size={16} aria-hidden="true" /> Mời
                        </button>
                      )
                    ))}
                  </li>
                </ul>

                {teamIsEditable &&
                  (d.isCaptain ? (
                    <div className="space-y-(--s-2) border-t border-separator pt-(--s-4)">
                      <button
                        type="button"
                        data-testid="submit-team-btn"
                        onClick={() => void d.handleSubmitTeam()}
                        disabled={d.actionLoading || !hasTeammate || !isRegistrationOpen}
                        aria-describedby={!hasTeammate || !isRegistrationOpen ? "submit-team-note" : undefined}
                        className={`${primaryBtn} w-full sm:w-auto`}
                      >
                        <Send size={16} aria-hidden="true" />
                        {d.actionLoading ? "Đang gửi..." : "Gửi đơn đăng ký"}
                      </button>
                      {(!hasTeammate || !isRegistrationOpen) && (
                        <p id="submit-team-note" className="text-(length:--text-caption) text-label-secondary">
                          {!hasTeammate ? "Cần đủ 2 người để gửi đơn" : "Giải hiện không mở đăng ký."}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="border-t border-separator pt-(--s-4) text-(length:--text-callout) text-label-secondary">
                      Đội trưởng sẽ gửi đơn đăng ký tới Ban tổ chức khi đội đủ 2 người.
                    </p>
                  ))}

                {d.canModifyTeam && (
                  <div className="border-t border-separator pt-(--s-4)">
                    <button
                      type="button"
                      onClick={() => void (d.isCaptain ? d.handleWithdrawTeam() : d.handleLeaveTeam())}
                      disabled={d.actionLoading}
                      className={dangerBtn}
                    >
                      <LogOut size={16} aria-hidden="true" /> {d.isCaptain ? "Rút đội khỏi giải" : "Rời đội"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {d.isOrganizerOrJudge && (
                  <div className={`${surface} flex flex-col gap-(--s-3) p-(--s-5) sm:flex-row sm:items-center sm:justify-between`}>
                    <p className="text-(length:--text-callout)">Bạn là {d.isCreator ? "chủ giải" : "giám khảo"} của giải này.</p>
                    <Link to={manageLink} className={secondaryBtn}>
                      <Settings size={16} aria-hidden="true" /> Khu Ban tổ chức
                    </Link>
                  </div>
                )}
                {isRegistrationOpen && !d.isOrganizerOrJudge && <ParticipantTermsReader terms={terms} />}
                <div className={`${surface} flex flex-col gap-(--s-4) p-(--s-6) sm:flex-row sm:items-center sm:justify-between`}>
                  <div>
                    <p className="text-(length:--text-headline) font-semibold">Bạn chưa có đội</p>
                    <p className="text-(length:--text-callout) text-label-secondary">Tạo đội mới làm đội trưởng, hoặc nhận lời mời từ một đội trưởng.</p>
                  </div>
                  {isRegistrationOpen && (
                    <button type="button" onClick={() => d.setShowCreateTeamModal(true)} disabled={!terms.agreed} className={primaryBtn}>
                      <PlusCircle size={16} aria-hidden="true" /> Tạo đội
                    </button>
                  )}
                </div>

                {pendingInvitations.length > 0 && (
                  <section aria-labelledby="invites-title" className={`${surface} space-y-(--s-3) p-(--s-5)`}>
                    <h2 id="invites-title" className="flex items-center gap-(--s-2) font-semibold">
                      <Send size={16} className="text-accent" aria-hidden="true" /> Lời mời vào đội
                    </h2>
                    <ul className="divide-y divide-separator">
                      {pendingInvitations.map((inv) => (
                        <li key={inv.requestId} className="flex flex-wrap items-center justify-between gap-(--s-2) py-(--s-2)">
                          <div>
                            <p className="font-medium">{inv.teamName}</p>
                            <p className="text-(length:--text-caption) text-label-secondary">Mời bởi {inv.createdByName}</p>
                          </div>
                          <div className="flex gap-(--s-2)">
                            <button type="button" onClick={() => void d.handleAcceptInvitation(inv.requestId)} disabled={d.actionLoading || !terms.agreed} className={primaryBtn}>
                              Chấp nhận
                            </button>
                            <button type="button" onClick={() => void d.handleRejectInvitation(inv.requestId)} disabled={d.actionLoading} className={secondaryBtn}>
                              Từ chối
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}

            <section aria-labelledby="teams-title" className="space-y-(--s-3)">
              <h2 id="teams-title" className={sectionLabel}>
                Đội tham gia ({activeTeams.length})
              </h2>
              {activeTeams.length === 0 ? (
                <p className={`${surface} p-(--s-6) text-center text-(length:--text-callout) text-label-secondary`}>Chưa có đội nào được duyệt.</p>
              ) : (
                <ul className="grid grid-cols-1 gap-(--s-3) sm:grid-cols-2">
                  {activeTeams.map((team) => {
                    const mine = d.myTeam?.teamId === team.teamId;
                    return (
                      <li key={team.teamId} data-testid={`public-team-${team.teamId}`} className={`${surface} space-y-(--s-2) p-(--s-5) ${mine ? "ring-2 ring-accent" : ""}`}>
                        <p className="font-semibold">{team.teamName}</p>
                        <p className="text-(length:--text-callout) text-label-secondary">
                          Đội trưởng: <span className="text-label">{team.captainName || `Người dùng ${formatUserCode(team.captainUserCode)}`.trim()}</span>
                          {team.members?.length ? (
                            <>
                              <br />
                              Đồng đội: <span className="text-label">{team.members[0].fullName || team.members[0].email}</span>
                            </>
                          ) : null}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )
            }
            </section>
          </>
        )}

        {/* Judges */}
        {currentTab === "judges" &&
          (d.judges.length === 0 ? (
            <p className={`${surface} p-(--s-6) text-center text-(length:--text-callout) text-label-secondary`}>Chưa có giám khảo nào.</p>
          ) : (
            <ul className="grid grid-cols-1 gap-(--s-3) sm:grid-cols-2">
              {d.judges.map((j) => (
                <li key={j.competitionJudgeId} className={`${surface} flex items-center gap-(--s-3) p-(--s-4)`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent" aria-hidden="true">
                    {(j.fullName || j.email || "?").charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{j.fullName || j.email}</p>
                    <p className="truncate text-(length:--text-caption) text-label-secondary">{j.email}</p>
                  </div>
                </li>
              ))}
            </ul>
          ))}

        {/* Schedule */}
        {currentTab === "schedule" && (
          <MatchScheduleList competitionId={competition.competitionId} currentUserId={user?.userId} reloadKey={bracketReload} />
        )}

        {/* Bracket */}
        {currentTab === "bracket" && (
          <CompetitionBracketView
            competitionId={competition.competitionId}
            startDate={competition.startDate}
            judges={d.judges}
            currentUserId={user?.userId}
            reloadKey={bracketReload}
            resultLink={(m) => (m.matchId > 0 ? `/debater/competitions/${competition.competitionId}/matches/${m.matchId}/result` : null)}
          />
        )}
      </div>

      {/* Sheets */}
      {d.showCancelModal && (
        <Sheet title="Hủy đăng ký" busy={d.actionLoading} onClose={() => d.setShowCancelModal(false)}>
          <label htmlFor="cancel-reason" className="block text-(length:--text-callout) text-label-secondary">
            Lý do hủy
          </label>
          <textarea
            id="cancel-reason"
            rows={3}
            value={d.cancelReason}
            onChange={(e) => d.setCancelReason(e.target.value)}
            placeholder="Nhập lý do..."
            className="w-full resize-none rounded-ap-md border border-transparent bg-canvas-secondary p-(--s-3) text-(length:--text-callout) outline-none placeholder:text-label-tertiary focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25"
          />
          <div className="flex justify-end gap-(--s-2)">
            <button type="button" onClick={() => d.setShowCancelModal(false)} className={secondaryBtn}>
              Đóng
            </button>
            <button type="button" onClick={() => void d.handleCancelRegistration()} disabled={d.actionLoading} className={dangerBtn}>
              {d.actionLoading ? "Đang hủy..." : "Xác nhận hủy"}
            </button>
          </div>
        </Sheet>
      )}

      {d.showCreateTeamModal && (
        <Sheet title="Tạo đội mới" busy={d.actionLoading} onClose={() => d.setShowCreateTeamModal(false)}>
          <form onSubmit={d.handleCreateTeam} className="space-y-(--s-4)">
            <div className="space-y-(--s-2)">
              <label htmlFor="team-name" className="block text-(length:--text-callout) text-label-secondary">
                Tên đội
              </label>
              <input
                id="team-name"
                required
                value={d.newTeamName}
                onChange={(e) => d.setNewTeamName(e.target.value)}
                placeholder="Ví dụ: Rồng Vàng"
                className={fieldClass}
              />
              <p className="text-(length:--text-caption) text-label-secondary">Bạn sẽ là đội trưởng và mời được 1 thành viên.</p>
            </div>
            <div className="flex justify-end gap-(--s-2)">
              <button type="button" onClick={() => d.setShowCreateTeamModal(false)} className={secondaryBtn}>
                Hủy
              </button>
              <button type="submit" disabled={d.actionLoading || !d.newTeamName.trim() || !terms.agreed} className={primaryBtn}>
                {d.actionLoading ? "Đang tạo..." : "Tạo đội"}
              </button>
            </div>
          </form>
        </Sheet>
      )}

      {d.showInviteModal && (
        <Sheet title="Mời thành viên" onClose={() => d.setShowInviteModal(false)}>
          <div className="space-y-(--s-4)">
            {d.myTeam && competitionId != null && (
              <TeamInviteSearch
                competitionId={competitionId}
                teamId={d.myTeam.teamId}
                onToast={setInviteToast}
                onChanged={() => void d.refreshTeams()}
              />
            )}
            <div className="flex justify-end">
              <button type="button" onClick={() => d.setShowInviteModal(false)} className={secondaryBtn}>
                Xong
              </button>
            </div>
          </div>
        </Sheet>
      )}

      {inviteToast && <AppToast message={inviteToast} onClose={() => setInviteToast(null)} />}
    </div>
  );
};

export default CompetitionDetailPage;
