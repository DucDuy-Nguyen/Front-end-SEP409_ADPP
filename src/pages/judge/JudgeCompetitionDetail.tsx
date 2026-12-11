import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, CalendarDays, ChevronLeft, Eye, Gavel, Play, RefreshCw, X } from "lucide-react";
import organizerApi from "../../api/organizerApi";
import CompetitionBracketView from "../../components/competition/bracket/CompetitionBracketView";
import AppToast from "../../components/common/AppToast";
import { useAuth } from "../../hooks/useAuth";
import { useMyMatchEvents } from "../../hooks/useCompetitionStarted";
import type { BracketMatch, OrganizerCompetitionItem, OrganizerMatchItem } from "../../types";
import StartMatchSheet, { type StartMatchTarget } from "../organizer/shared/StartMatchSheet";
import { reviewPath, useFromHere, watchPath } from "../organizer/shared/organizerNav";
import { badge, errorMessage, primaryBtn, secondaryBtn, statusLabel, surface } from "../organizer/shared/organizerUi";
import { isAssignedTo } from "../organizer/shared/matchAccess";
import { COMPETITION_STATUS_TONE } from "./JudgeCompetitions";
import {
  JUDGE_COMPETITIONS_PATH,
  JUDGE_MATCHES_POLL_MS,
  canWatchFromBracket,
  dateRangeLabel,
  judgeMatchStatus,
  matchTimeLabel,
} from "./judgeLogic";

const rowId = (matchId: number) => `judge-match-${matchId}`;

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const s = judgeMatchStatus(status);
  return (
    <span data-testid="judge-match-status" className={`${badge} ${s.className}`}>
      {s.live && (
        <span className="relative flex h-2 w-2" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ap-danger opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-ap-danger" />
        </span>
      )}
      {s.label}
    </span>
  );
};

const actionLink =
  "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-colors duration-(--t-fast) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30";

/**
 * /judge/competitions/:id: the judge's page of one competition. On top, the matches they are in charge of
 * (the BE's order: running, then by start time, waiting for a grade, done) with "Quan sát", "Bắt đầu", "Chấm điểm";
 * under it the bracket, their matches lit and the others faded. Refreshes every 30 s and on the hub's match events.
 */
const JudgeCompetitionDetail: React.FC = () => {
  const { id = "" } = useParams<{ id: string }>();
  const competitionId = Number(id);
  const { user } = useAuth();
  const myId = user?.userId ?? null;
  const fromHere = useFromHere();

  const [competition, setCompetition] = useState<OrganizerCompetitionItem | null>(null);
  const [matches, setMatches] = useState<OrganizerMatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bracketKey, setBracketKey] = useState(0);
  const [starting, setStarting] = useState<StartMatchTarget | null>(null);
  const [toast, setToast] = useState("");
  // The bracket's match the judge tapped: its row flashes, and a popover offers "Quan sát"
  const [picked, setPicked] = useState<BracketMatch | null>(null);
  const [flashId, setFlashId] = useState<number | null>(null);
  const flashTimer = useRef<number | null>(null);

  const loadMatches = useCallback(
    async (quiet = false) => {
      if (!quiet) setError("");
      try {
        const res = await organizerApi.getMatches({ competitionId });
        if (!res?.success) {
          if (!quiet) setError(res?.message || "Không tải được danh sách trận.");
          return;
        }
        setMatches(Array.isArray(res.data) ? res.data : []);
        setError("");
      } catch (err) {
        if (!quiet) setError(errorMessage(err, "Không tải được danh sách trận."));
      } finally {
        setLoading(false);
      }
    },
    [competitionId]
  );

  useEffect(() => {
    void loadMatches();
    organizerApi
      .getMyCompetitions()
      .then((res) => {
        const found = res?.success && Array.isArray(res.data) ? res.data.find((c) => c.competitionId === competitionId) : undefined;
        setCompetition(found ?? null);
      })
      .catch(() => setCompetition(null));
  }, [competitionId, loadMatches]);

  // Every 30 s, quietly (a failed refresh keeps the list as it was)
  useEffect(() => {
    const timer = window.setInterval(() => void loadMatches(true), JUDGE_MATCHES_POLL_MS);
    return () => window.clearInterval(timer);
  }, [loadMatches]);

  // A match of this competition changed on the hub: the list and the bracket reload
  const onMatchEvent = (e: { competitionId?: number | null }) => {
    if (e?.competitionId != null && Number(e.competitionId) !== competitionId) return;
    void loadMatches(true);
    setBracketKey((k) => k + 1);
  };
  useMyMatchEvents({
    onReady: onMatchEvent,
    onScheduled: onMatchEvent,
    onCheckIn: onMatchEvent,
    onForfeited: onMatchEvent,
    onStatusChanged: onMatchEvent,
    onBothReady: onMatchEvent,
  });

  useEffect(
    () => () => {
      if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
    },
    []
  );

  const openFromBracket = (m: BracketMatch): boolean => {
    if (!isAssignedTo(m.assignedJudgeUserId, myId)) return false; // someone else's: the usual sheet
    document.getElementById(rowId(m.matchId))?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    setFlashId(m.matchId);
    if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlashId(null), 2000);
    setPicked(canWatchFromBracket(m) ? m : null);
    return true;
  };

  const range = dateRangeLabel(competition?.startDate, competition?.endDate);

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-7) pt-(--s-6) pb-(--s-9)">
      <header className="space-y-(--s-3)">
        <Link to={JUDGE_COMPETITIONS_PATH} className="inline-flex min-h-11 items-center gap-1 text-(length:--text-callout) text-accent hover:underline">
          <ChevronLeft size={16} aria-hidden="true" /> Giải đấu
        </Link>
        <h1 className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">{competition?.title || "Giải đấu"}</h1>
        {competition && (
          <div className="flex flex-wrap items-center gap-(--s-3) text-(length:--text-callout) text-label-secondary">
            <span className={`${badge} ${COMPETITION_STATUS_TONE[String(competition.status)] ?? "bg-canvas-secondary text-label-secondary"}`}>
              {statusLabel(competition.status)}
            </span>
            {range && (
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <CalendarDays size={14} aria-hidden="true" />
                {range}
              </span>
            )}
          </div>
        )}
      </header>

      <section aria-labelledby="judge-matches-title" className="space-y-(--s-3)">
        <h2 id="judge-matches-title" className="text-(length:--text-headline) font-semibold">
          Trận bạn phụ trách
        </h2>
        {loading ? (
          <div role="status" className={`${surface} flex items-center justify-center gap-(--s-2) py-(--s-7) text-label-secondary`}>
            <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Đang tải trận...
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-wrap items-center gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-4) text-(length:--text-callout)">
            <AlertCircle size={18} className="shrink-0 text-ap-danger" aria-hidden="true" />
            <span className="flex-1">{error}</span>
            <button type="button" onClick={() => void loadMatches()} className="min-h-11 cursor-pointer font-medium text-accent hover:underline">
              Thử lại
            </button>
          </div>
        ) : matches.length === 0 ? (
          <p data-testid="judge-matches-empty" className={`${surface} p-(--s-7) text-center text-label-secondary`}>
            Bạn chưa được phân công trận nào trong giải này
          </p>
        ) : (
          <ul data-testid="judge-matches" className={`${surface} divide-y divide-separator overflow-hidden`}>
            {matches.map((m) => (
              <li
                key={m.matchId}
                id={rowId(m.matchId)}
                data-testid={rowId(m.matchId)}
                data-flash={flashId === m.matchId || undefined}
                className={`flex scroll-mt-24 flex-wrap items-center gap-x-(--s-4) gap-y-(--s-3) px-(--s-5) py-(--s-4) transition-colors duration-(--t-slow) ease-ap ${
                  flashId === m.matchId ? "bg-accent-soft" : ""
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-(length:--text-caption) font-medium text-label-secondary">{m.roundName || "Trận đấu"}</p>
                  <p className="break-words font-semibold leading-(--leading-snug)">
                    {m.proName || "Chờ xác định"} <span className="font-normal text-label-secondary">vs</span> {m.conName || "Chờ xác định"}
                  </p>
                  <p className="text-(length:--text-callout) tabular-nums text-label-secondary">{matchTimeLabel(m.scheduledAt)}</p>
                </div>
                <StatusBadge status={m.status} />
                <div className="flex flex-wrap items-center gap-(--s-2)">
                  {m.canWatch && m.debateSessionId != null && (
                    <Link to={watchPath(m.debateSessionId)} state={fromHere} className={`${actionLink} bg-canvas-secondary text-label hover:bg-accent-soft hover:text-accent`}>
                      <Eye size={15} aria-hidden="true" />
                      Quan sát
                    </Link>
                  )}
                  {m.canStart && m.debateSessionId != null && (
                    <button
                      type="button"
                      onClick={() =>
                        setStarting({ debateSessionId: m.debateSessionId as number, scheduledAt: m.scheduledAt, proName: m.proName || "PRO", conName: m.conName || "CON" })
                      }
                      className={`${actionLink} bg-accent text-accent-contrast hover:bg-accent-hover`}
                    >
                      <Play size={15} aria-hidden="true" />
                      Bắt đầu
                    </button>
                  )}
                  {m.canFinalize && (
                    <Link to={reviewPath(competitionId, m.matchId)} state={fromHere} className={`${actionLink} bg-accent text-accent-contrast hover:bg-accent-hover`}>
                      <Gavel size={15} aria-hidden="true" />
                      Chấm điểm
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="judge-bracket-title" className="space-y-(--s-3)">
        <div className="space-y-1">
          <h2 id="judge-bracket-title" className="text-(length:--text-headline) font-semibold">
            Sơ đồ thi đấu
          </h2>
          <p className="text-(length:--text-callout) text-label-secondary">Trận có nhãn "Bạn chấm" là trận bạn phụ trách. Bấm vào để tới trận đó trong danh sách.</p>
        </div>
        <CompetitionBracketView
          competitionId={competitionId}
          reloadKey={bracketKey}
          matchLink={() => null}
          matchEmphasis={(m) => (isAssignedTo(m.assignedJudgeUserId, myId) ? "mine" : "dim")}
          onOpenMatch={openFromBracket}
        />
      </section>

      {picked && (
        <div
          role="dialog"
          aria-label={`Trận ${picked.bracketPosition}`}
          data-testid="judge-bracket-popover"
          className="fixed inset-x-0 bottom-(--s-6) z-40 mx-auto flex w-[min(92vw,26rem)] items-center gap-(--s-3) rounded-ap-xl bg-elevated/90 p-(--s-4) shadow-ap-lg backdrop-blur-xl"
        >
          <div className="min-w-0 flex-1">
            <p className="text-(length:--text-caption) text-label-secondary">Trận {picked.bracketPosition} · Bạn chấm</p>
            <p className="truncate text-(length:--text-callout) font-medium">{judgeMatchStatus(picked.status).label}</p>
          </div>
          <Link to={watchPath(picked.debateSessionId as number)} state={fromHere} className={primaryBtn}>
            <Eye size={16} aria-hidden="true" />
            Quan sát
          </Link>
          <button type="button" aria-label="Đóng" onClick={() => setPicked(null)} className={`${secondaryBtn} !min-h-11 !w-11 !px-0`}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {starting && (
        <StartMatchSheet
          target={starting}
          onStarted={() => {
            setStarting(null);
            setToast("Đã công bố đề");
            void loadMatches(true);
            setBracketKey((k) => k + 1);
          }}
          onCancel={() => setStarting(null)}
        />
      )}
      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default JudgeCompetitionDetail;
