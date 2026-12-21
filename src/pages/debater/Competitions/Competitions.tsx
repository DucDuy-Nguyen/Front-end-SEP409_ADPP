import React, { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import AppToast from "../../../components/common/AppToast";
import {
  Trophy,
  ChevronRight,
  Search,
  RefreshCw,
  Clock,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "../../../hooks/useAuth";
import competitionApi from "../../../api/competitionApi";
import { visibleToLearners } from "../../../utils/competitionVisibility";
import { isEliminated } from "../../../utils/myCompetitionStanding";
import { CompetitionListItem, MyCompetition, MyMatch } from "../../../types";
import CompetitionStatusBadge from "../../../components/competition/CompetitionStatusBadge";
import CompetitionTypeBadge from "../../../components/competition/CompetitionTypeBadge";
import MyCompetitionsPanel from "./MyCompetitionsPanel";
import { useCompetitionListChanged, useCompetitionStarted, useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import { useNotificationCreated } from "../../../hooks/useNotificationCreated";
import CompetitionTime from "../../../components/competition/common/CompetitionTime";
import { formatDate } from "../../../utils/formatDate";
import { IllustratedPageBanner, AdppMascot, EmptyState } from "../../../components/common";
import competitionBg from "../../../assets/images/banners/competition-bg.webp";
import CompetitionCover from "../../../components/competition/cover/CompetitionCover";

// ── Leaderboard empty state ──────────────────────────────────────────

const Competitions: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const location = useLocation();
  const [searchParams] = useSearchParams();
  // ?tab=mine opens "Cuộc thi của tôi" (e.g. after leaving a match)
  const [mainTab, setMainTab] = useState<"competitions" | "my-competitions" | "leaderboard">(() =>
    searchParams.get("tab") === "mine" ? "my-competitions" : "competitions"
  );
  // A message handed over by the page we came from (e.g. "Bạn đã rời trận đấu ... nên bị xử thua.")
  const [notice, setNotice] = useState<string | null>(() => (location.state as { notice?: string } | null)?.notice ?? null);

  // Real backend competitions state
  const [competitions, setCompetitions] = useState<CompetitionListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [keyword, setKeyword] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  // The list only has current competitions now (BE default scope): upcoming or ongoing
  const [statusFilter, setStatusFilter] = useState<"all" | "upcoming" | "ongoing">("all");
  // "Đang & sắp diễn ra" (BE default) or "Đã kết thúc" (scope=past)
  const [listScope, setListScope] = useState<"current" | "past">("current");

  // Competitions I take part in (active ones; the count is the tab badge)
  const [myActive, setMyActive] = useState<MyCompetition[]>([]);
  const [myActiveLoading, setMyActiveLoading] = useState(true);
  const [myActiveError, setMyActiveError] = useState("");

  const fetchMyActive = useCallback(async () => {
    setMyActiveLoading(true);
    setMyActiveError("");
    try {
      const res = await competitionApi.getMyCompetitions("active");
      if (res?.success) setMyActive(Array.isArray(res.data) ? res.data : []);
      else setMyActiveError(res?.message || "Không tải được cuộc thi của bạn.");
    } catch (err: unknown) {
      setMyActiveError((err as { message?: string })?.message || "Không tải được cuộc thi của bạn.");
    } finally {
      setMyActiveLoading(false);
    }
  }, []);

  const myUserId = user?.userId ?? user?.id ?? null;
  useEffect(() => {
    if (myUserId != null) void fetchMyActive();
    else setMyActiveLoading(false);
  }, [myUserId, fetchMyActive]);

  const fetchCompetitions = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await competitionApi.getCompetitions({
        keyword: keyword.trim() || undefined,
        competitionType: typeFilter !== "all" ? typeFilter : undefined,
        ...(listScope === "past" ? { scope: "past" as const } : { status: statusFilter === "ongoing" ? "Ongoing" : undefined }),
      });
      if (res.success && res.data) {
        // Draft and cancelled competitions are not offered to learners
        const current = visibleToLearners(res.data);
        // "Sắp diễn ra": everything not running yet (open or closed registration)
        setCompetitions(listScope === "current" && statusFilter === "upcoming" ? current.filter((c) => c.status !== "Ongoing") : current);

      } else {
        setCompetitions([]);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setErrorMsg(e.message || "Không thể tải danh sách giải đấu.");
    } finally {
      setLoading(false);
    }
  }, [keyword, typeFilter, statusFilter, listScope]);

  useEffect(() => {
    fetchCompetitions();
  }, [fetchCompetitions]);

  // A competition started (SignalR): statuses and "my competitions" change
  const [myRefresh, setMyRefresh] = useState(0);
  useCompetitionStarted(() => {
    void fetchCompetitions();
    void fetchMyActive();
    setMyRefresh((k) => k + 1);
  });
  useCompetitionListChanged(() => {
    void fetchCompetitions();
    void fetchMyActive();
    setMyRefresh((k) => k + 1);
  });
  // Realtime registration / team approval, rejection, removal, or match-ready updates
  useNotificationCreated((n) => {
    if (
      n.type === "COMPETITION_REGISTRATION_APPROVED" ||
      n.type === "COMPETITION_REGISTRATION_REJECTED" ||
      n.type === "COMPETITION_REGISTRATION_REMOVED" ||
      n.type === "COMPETITION_PARTICIPANT_ADDED" ||
      n.type === "TEAM_APPROVED" ||
      n.type === "TEAM_REJECTED" ||
      n.type === "TEAM_REMOVED" ||
      n.type === "COMPETITION_MATCH_READY"
    ) {
      void fetchMyActive();
      setMyRefresh((k) => k + 1);
    }
  });
  // A match of mine got a room or a time: reload /api/me/competitions
  const reloadMine = () => {
    void fetchMyActive();
    setMyRefresh((k) => k + 1);
  };
  useMyMatchEvents({
    onReady: reloadMine,
    onScheduled: reloadMine,
    onForfeited: reloadMine,
    // A match changed state: its badge now, then my competitions again (result, next match)
    onStatusChanged: (e) => {
      setMyActive((list) =>
        list.map((c) =>
          c.currentMatch?.matchId === e.matchId
            ? { ...c, currentMatch: { ...c.currentMatch, status: e.status as MyMatch["status"], evaluationStatus: e.evaluationStatus ?? c.currentMatch.evaluationStatus } }
            : c
        )
      );
      reloadMine();
    },
    // Marks update at once, without a reload
    onCheckIn: (e) =>
      setMyActive((list) =>
        list.map((c) =>
          c.currentMatch?.matchId === e.matchId
            ? {
                ...c,
                currentMatch: {
                  ...c.currentMatch,
                  checkIn: { ...(c.currentMatch.checkIn ?? { proReady: false, conReady: false }), proReady: e.proReady, conReady: e.conReady },
                },
              }
            : c
        )
      ),
  });

  const fieldClass =
    "h-11 w-full rounded-ap-pill border border-transparent bg-canvas-secondary px-(--s-4) text-(length:--text-callout) text-label placeholder:text-label-tertiary outline-none transition-[box-shadow,border-color] duration-(--t-fast) ease-ap focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25";
  const surface = "rounded-ap-xl bg-elevated shadow-ap-sm";
  const emptyBox = `${surface} space-y-(--s-3) px-(--s-6) py-(--s-8) text-center`;
  const textAction =
    "inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) text-(length:--text-callout) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:underline";
  const mainTabs = [
    { id: "competitions" as const, label: "Cuộc thi & Giải đấu" },
    // The badge counts competitions I still play (not the ones I am out of)
    { id: "my-competitions" as const, label: "Cuộc thi của tôi", count: myActive.filter((c) => !isEliminated(c)).length },
    { id: "leaderboard" as const, label: "Bảng xếp hạng" },
  ];

  const onMainTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % mainTabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + mainTabs.length) % mainTabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = mainTabs.length - 1;
    if (next >= 0) {
      event.preventDefault();
      setMainTab(mainTabs[next].id);
      document.getElementById(`comp-tab-${mainTabs[next].id}`)?.focus();
    }
  };

  const loadingBox = (text: string) => (
    <div role="status" className={`${emptyBox} flex flex-col items-center`}>
      <RefreshCw className="animate-spin text-accent" size={26} aria-hidden="true" />
      <p className="text-(length:--text-callout) text-label-secondary">{text}</p>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-(--s-7) pb-(--s-8) animate-fade-in motion-reduce:animate-none">
      {/* Hero Banner with 3D Trophy & Bracket Background */}
      <IllustratedPageBanner
        theme="dark"
        backgroundImage={competitionBg}
        backgroundAlt="Minh họa 3D giải đấu và cúp vô địch tranh biện"
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-semibold text-amber-200 backdrop-blur">
            Tham gia thi đấu miễn phí • Bảng điểm minh bạch
          </span>
        }
        title="Giải đấu & Cuộc thi tranh biện"
        description="Khẳng định bản lĩnh, thử thách tư duy và chinh phục những thành tích mới."
        foregroundIllustration={<AdppMascot mood="celebrating" size="sm" />}
      />

      {/* Notifications */}
      {errorMsg && (
        <div role="alert" className="flex items-center gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout) text-label animate-fade-in">
          <AlertCircle size={18} className="shrink-0 text-ap-danger" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Main tabs */}
      <div role="tablist" aria-label="Các mục giải đấu" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1">
        {mainTabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`comp-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={mainTab === tab.id}
            aria-controls={`comp-panel-${tab.id}`}
            tabIndex={mainTab === tab.id ? 0 : -1}
            onClick={() => setMainTab(tab.id)}
            onKeyDown={(e) => onMainTabKeyDown(e, index)}
            className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-(--s-2) rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
              mainTab === tab.id ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count > 0 && (
              <span className="rounded-full bg-accent-soft px-2 text-(length:--text-caption) text-accent">{tab.count}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── Tab 1: All Competitions ── */}
      {mainTab === "competitions" && (
        <div id="comp-panel-competitions" role="tabpanel" aria-labelledby="comp-tab-competitions" className="space-y-(--s-5)">
          {/* Current or ended competitions */}
          <div role="group" aria-label="Phạm vi giải đấu" className="inline-flex gap-1 rounded-ap-pill bg-canvas-secondary p-1">
            {(
              [
                ["current", "Đang & sắp diễn ra"],
                ["past", "Đã kết thúc"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                aria-pressed={listScope === v}
                onClick={() => setListScope(v)}
                className={`min-h-10 cursor-pointer rounded-ap-pill px-(--s-5) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                  listScope === v ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Search and filters */}
          <div className="flex flex-col gap-(--s-3) sm:flex-row sm:items-center">
            <div role="search" className="relative flex-1">
              <Search size={17} className="pointer-events-none absolute left-(--s-4) top-1/2 -translate-y-1/2 text-label-tertiary" aria-hidden="true" />
              <input
                type="search"
                aria-label="Tìm kiếm cuộc thi"
                placeholder="Tìm kiếm cuộc thi theo tên..."
                className={`${fieldClass} pl-11 [&::-webkit-search-cancel-button]:hidden`}
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-(--s-2)">
              <select
                aria-label="Lọc theo hình thức"
                className={`${fieldClass} min-w-0 flex-1 sm:flex-none sm:w-auto`}
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="all">Tất cả hình thức</option>
                <option value="INDIVIDUAL">Cá nhân</option>
                <option value="TEAM">Đồng đội</option>
              </select>

              {listScope === "current" && (
              <select
                aria-label="Lọc theo trạng thái"
                className={`${fieldClass} min-w-0 flex-1 sm:flex-none sm:w-auto`}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              >
                <option value="all">Tất cả</option>
                <option value="upcoming">Sắp diễn ra</option>
                <option value="ongoing">Đang diễn ra</option>
              </select>
              )}

              <button
                type="button"
                onClick={fetchCompetitions}
                aria-label="Tải lại danh sách"
                className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-colors hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                title="Tải lại danh sách"
              >
                <RefreshCw size={17} className={loading ? "animate-spin" : ""} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* List of competitions */}
          {loading ? (
            loadingBox("Đang tải danh sách giải đấu...")
          ) : errorMsg ? (
            <div className="space-y-(--s-2) rounded-ap-xl bg-ap-danger/10 p-(--s-6) text-center">
              <p className="text-(length:--text-callout) font-semibold">{errorMsg}</p>
              <button type="button" onClick={fetchCompetitions} className={textAction}>
                Thử lại
              </button>
            </div>
          ) : competitions.length === 0 ? (
            <EmptyState
              variant="illustration"
              title={listScope === "past" ? "Chưa có giải đấu nào đã kết thúc" : "Chưa có giải đấu nào phù hợp"}
              description="Hiện tại chưa có cuộc thi nào được công khai hoặc phù hợp với bộ lọc tìm kiếm của bạn."
            />
          ) : (
            <div className="space-y-(--s-4)">
              {competitions.map((comp) => {
                const isOpenReg = comp.status === "OpenRegistration";
                const isOngoing = comp.status === "Ongoing";
                const isCompleted = comp.status === "Completed";

                return (
                  <article
                    key={comp.competitionId}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/debater/competitions/${comp.competitionId}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(`/debater/competitions/${comp.competitionId}`);
                      }
                    }}
                    className={`${surface} group flex cursor-pointer flex-col overflow-hidden transition-[transform,box-shadow] duration-(--t-base) ease-ap hover:-translate-y-0.5 hover:shadow-ap-md motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 sm:flex-row sm:items-stretch`}
                  >
                    <CompetitionCover
                      imageUrl={comp.imageUrl}
                      title={comp.title}
                      className="aspect-video w-full shrink-0 sm:aspect-auto sm:min-h-27 sm:w-48"
                    />

                    <div className="min-w-0 flex-1 space-y-(--s-2) p-(--s-5) sm:p-(--s-6)">
                      <div className="flex flex-wrap items-center gap-(--s-2)">
                        <h3 className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">{comp.title}</h3>
                        <CompetitionStatusBadge status={comp.status} />
                        <CompetitionTypeBadge type={comp.competitionType} />
                      </div>
                      <div className="flex flex-wrap gap-x-(--s-5) gap-y-1 text-(length:--text-callout) text-label-secondary">
                        <span className="inline-flex items-center gap-(--s-2)">
                          <Clock size={14} aria-hidden="true" />
                          Đăng ký: {formatDate(comp.registrationStart)} – {formatDate(comp.registrationEnd)}
                        </span>
                        <CompetitionTime times={comp} />
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 self-start text-(length:--text-callout) font-medium sm:self-center ${
                        isOngoing || isOpenReg ? "text-accent" : "text-label-secondary"
                      }`}
                    >
                      {isOngoing && (
                        <span className="relative mr-1 flex h-2 w-2" aria-hidden="true">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:animate-none" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
                        </span>
                      )}
                      {isOngoing ? "Đang diễn ra • Xem phòng" : isOpenReg ? "Xem & Đăng ký" : isCompleted ? "Xem kết quả & chứng nhận" : "Xem chi tiết"}
                      <ChevronRight size={16} className="transition-transform duration-(--t-base) group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
                    </span>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Tab 2: Competitions I take part in ── */}
      {mainTab === "my-competitions" && (
        <div id="comp-panel-my-competitions" role="tabpanel" aria-labelledby="comp-tab-my-competitions">
          <MyCompetitionsPanel
            active={{ items: myActive, loading: myActiveLoading, error: myActiveError, reload: () => void fetchMyActive() }}
            onViewCompetition={(id) => navigate(`/debater/competitions/${id}`)}
            onViewBracket={(id) => navigate(`/debater/competitions/${id}?tab=bracket`)}
            onBrowse={() => setMainTab("competitions")}
            refreshKey={myRefresh}
          />
        </div>
      )}

      {/* ── Tab 3: Leaderboard ── */}
      {mainTab === "leaderboard" && (
        <div id="comp-panel-leaderboard" role="tabpanel" aria-labelledby="comp-tab-leaderboard" className={emptyBox}>
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-ap-lg bg-ap-warning/15 text-ap-warning">
            <Trophy size={32} aria-hidden="true" />
          </div>
          <h3 className="text-(length:--text-title) font-semibold leading-(--leading-tight)">Bảng xếp hạng giải đấu</h3>
          <p className="mx-auto max-w-md text-(length:--text-body) leading-(--leading-body) text-label-secondary">
            Hệ thống bảng xếp hạng đang được đồng bộ và tổng hợp dựa trên kết quả các giải đấu đã hoàn thành. Hiện chưa có xếp hạng chính thức từ hệ thống.
          </p>
        </div>
      )}

      {notice && <AppToast message={notice} duration={6000} onClose={() => setNotice(null)} />}
    </div>
  );
};

export default Competitions;
