import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, AlertTriangle, RefreshCw } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import { useAuth } from "../../../hooks/useAuth";
import { parseApiDate } from "../../../utils/formatDate";
import type { CompetitionSessionsBoard, MatchSession } from "../../../types";
import { creditHub } from "../../../services/creditHub";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import AppToast, { type AppToastProps } from "../../../components/common/AppToast";
import StartMatchSheet, { type StartMatchTarget } from "../shared/StartMatchSheet";
import ForfeitSheet from "../shared/ForfeitSheet";
import PrepareSessionSheet from "../shared/PrepareSessionSheet";
import { errorMessage, surface } from "../shared/organizerUi";
import MatchSessionCard from "./MatchSessionCard";
import { applyCheckIn, applyPresence, applyStatus, groupByRound, matchesFilter, playChime, SESSION_FILTERS, SESSIONS_POLL_MS, type SessionFilter } from "./sessionLogic";

const HIGHLIGHT_MS = 8_000;

interface Props {
  competitionId: number | string;
  /** Inside the competition page: smaller heading, no page padding. */
  embedded?: boolean;
}

type Toast = Pick<AppToastProps, "message" | "action">;

const startTarget = (m: MatchSession): StartMatchTarget | null =>
  m.debateSessionId
    ? { debateSessionId: m.debateSessionId, scheduledAt: m.scheduledAt, proName: m.pro?.displayName || "PRO", conName: m.con?.displayName || "CON" }
    : null;

/** Live board of a competition's match sessions: presence, "ready", start, forfeit. */
const SessionsBoard: React.FC<Props> = ({ competitionId, embedded = false }) => {
  const { user: currentUser } = useAuth();
  const isAdmin = Boolean(
    currentUser &&
      (["admin", "administrator"].includes((currentUser.role || "").toLowerCase()) ||
        currentUser.roles?.some((r) => ["admin", "administrator"].includes(r.toLowerCase())))
  );
  const [board, setBoard] = useState<CompetitionSessionsBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<SessionFilter>("all");
  const [offset, setOffset] = useState(0);
  const [tick, setTick] = useState(() => Date.now());
  const [toast, setToast] = useState<Toast | null>(null);
  const [highlight, setHighlight] = useState<Set<number>>(() => new Set());
  const [preparing, setPreparing] = useState<MatchSession | null>(null);
  const [starting, setStarting] = useState<StartMatchTarget | null>(null);
  const [forfeiting, setForfeiting] = useState<MatchSession | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await organizerApi.getSessions(competitionId);
        if (res?.success && res.data) {
          setBoard({ ...res.data, matches: Array.isArray(res.data.matches) ? res.data.matches : [] });
          if (res.data.serverTime) {
            const server = parseApiDate(res.data.serverTime)?.getTime() ?? Number.NaN;
            if (Number.isFinite(server)) setOffset(server - Date.now());
          }
          setError("");
        } else if (!silent) {
          setError(res?.message || "Không tải được danh sách phiên.");
        }
      } catch (err) {
        // A failed background refresh keeps what is on screen
        if (!silent) setError(errorMessage(err, "Không tải được danh sách phiên."));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [competitionId]
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Fallback when the hub drops: refresh every 30 s, and once on reconnect
  useEffect(() => {
    const poll = setInterval(() => void load(true), SESSIONS_POLL_MS);
    const offReconnect = creditHub.onReconnect(() => void load(true));
    return () => {
      clearInterval(poll);
      offReconnect();
    };
  }, [load]);

  // Clock and countdowns
  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const now = tick + offset;

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    []
  );

  const hasMatch = (matchId: number) => Boolean(board?.matches.some((m) => m.matchId === matchId));
  const patch = (matchId: number, fn: (m: MatchSession) => MatchSession) =>
    setBoard((prev) => (prev ? { ...prev, matches: prev.matches.map((m) => (m.matchId === matchId ? fn(m) : m)) } : prev));

  const lightUp = (matchId: number) => {
    setHighlight((prev) => new Set(prev).add(matchId));
    timers.current.push(
      setTimeout(
        () =>
          setHighlight((prev) => {
            const next = new Set(prev);
            next.delete(matchId);
            return next;
          }),
        HIGHLIGHT_MS
      )
    );
  };

  useMyMatchEvents({
    onReady: (e) => {
      if (Number(e.competitionId) === Number(competitionId) || hasMatch(e.matchId)) void load(true);
    },
    onPresence: (e) => hasMatch(e.matchId) && patch(e.matchId, (m) => applyPresence(m, e.onlineUserIds ?? [])),
    onCheckIn: (e) => hasMatch(e.matchId) && patch(e.matchId, (m) => applyCheckIn(m, e)),
    onBothReady: (e) => {
      const match = board?.matches.find((m) => m.matchId === e.matchId);
      if (!match) return;
      patch(e.matchId, (m) => ({ ...m, bothReady: true, pro: m.pro && { ...m.pro, ready: true }, con: m.con && { ...m.con, ready: true } }));
      lightUp(e.matchId);
      playChime();
      const target = startTarget({ ...match, debateSessionId: match.debateSessionId ?? e.debateSessionId ?? null });
      setToast({
        message: `${match.roundName ? `${match.roundName} · ` : ""}Trận ${match.bracketPosition}: tất cả đã sẵn sàng, đề đang được công bố`,
        action: target ? { label: "Quan sát", to: `/organizer/sessions/${target.debateSessionId}/watch` } : undefined,
      });
      // canStart (the "Công bố đề" retry) comes from the server
      void load(true);
    },
    onForfeited: (e) => {
      if (hasMatch(e.matchId)) void load(true);
    },
    // The topic was revealed: the room is now running
    onTopicRevealed: (e) => {
      if (hasMatch(e.matchId)) void load(true);
    },
    // A match changed state: the badge now, then the board again (winner, next match)
    onStatusChanged: (e) => {
      if (Number(e.competitionId) !== Number(competitionId) && !hasMatch(e.matchId)) return;
      if (hasMatch(e.matchId)) patch(e.matchId, (m) => applyStatus(m, e));
      void load(true);
    },
  });

  const visible = useMemo(() => (board ? board.matches.filter((m) => matchesFilter(m, filter)) : []), [board, filter]);
  const rounds = useMemo(() => groupByRound(visible), [visible]);
  const Heading = embedded ? "h2" : "h1";
  const clock = new Date(now).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  if (loading && !board) {
    return (
      <div role="status" className={`${surface} flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
        <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Đang tải phiên thi đấu...
      </div>
    );
  }

  if (!board) {
    return (
      <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
        <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
        {error || "Không tải được danh sách phiên."}
      </div>
    );
  }

  return (
    <div className="space-y-(--s-6)">
      <div className="space-y-(--s-4)">
        <div className="flex flex-wrap items-end justify-between gap-(--s-4)">
          <div className="min-w-0 space-y-1">
            <Heading
              className={`${embedded ? "text-(length:--text-headline)" : "text-(length:--text-title)"} font-bold leading-(--leading-tight) tracking-(--tracking-display)`}
            >
              {embedded ? "Phiên thi đấu" : board.title}
            </Heading>
            {board.forfeitAfterMinutes != null && (
              <p className="text-(length:--text-callout) text-label-secondary">Vắng quá {board.forfeitAfterMinutes} phút bị xử thua</p>
            )}
          </div>
          <p className="text-right" aria-label={`Giờ hiện tại ${clock}`}>
            <span className="block text-(length:--text-caption) text-label-secondary">Bây giờ</span>
            <span className="text-(length:--text-headline) font-semibold tabular-nums" data-testid="sessions-clock">
              {clock}
            </span>
          </p>
        </div>

        <div role="group" aria-label="Lọc trận" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1">
          {SESSION_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                filter === f.id ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
            <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
            {error}
          </div>
        )}

        {currentUser &&
          !currentUser.canJudgeMatches &&
          !isAdmin &&
          board.myRole === "Owner" &&
          !board.matches.some((m) => m.assignedJudgeUserId != null && Number(m.assignedJudgeUserId) !== Number(currentUser.userId)) && (
            <div
              role="note"
              className="flex flex-wrap items-center justify-between gap-(--s-3) rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-callout) text-label"
            >
              <div className="flex min-w-0 flex-1 items-start gap-(--s-2)">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-ap-warning" aria-hidden="true" />
                <p className="leading-(--leading-body)">
                  Tài khoản <strong>Bậc 1</strong> chỉ chốt được theo điểm AI. Nên mời thêm <strong>Giám khảo Bậc 2</strong> trước khi mở phiên để xử lý khi AI chấm hòa (≤ 0,5 điểm).
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-(--s-3) text-(length:--text-caption)">
                <Link
                  to={`/organizer/competitions/${board.competitionId}?tab=judges`}
                  className="font-semibold text-accent hover:underline"
                >
                  Mời Giám khảo Bậc 2
                </Link>
                <Link to="/organizer/verification" className="font-medium text-label-secondary hover:text-accent hover:underline">
                  Đăng ký Bậc 2
                </Link>
              </div>
            </div>
          )}
      </div>

      {rounds.length === 0 ? (
        <p className={`${surface} p-(--s-6) text-center text-(length:--text-callout) text-label-secondary`}>Không có trận nào ở mục này.</p>
      ) : (
        rounds.map((r) => (
          <section key={r.roundNumber} aria-labelledby={`round-${r.roundNumber}`} className="space-y-(--s-3)">
            <h3 id={`round-${r.roundNumber}`} className="text-(length:--text-callout) font-semibold uppercase tracking-wide text-label-secondary">
              {r.roundName || `Vòng ${r.roundNumber}`}
            </h3>
            <div className="grid gap-(--s-4) lg:grid-cols-2">
              {r.matches.map((m) => (
                <MatchSessionCard
                  key={m.matchId}
                  competitionId={board.competitionId}
                  competitionStatus={board.status}
                  match={m}
                  now={now}
                  highlighted={highlight.has(m.matchId)}
                  onPrepare={setPreparing}
                  onStart={(match) => setStarting(startTarget(match))}
                  onForfeit={setForfeiting}
                />
              ))}
            </div>
          </section>
        ))
      )}

      {preparing && (
        <PrepareSessionSheet
          competitionId={competitionId}
          roundNumber={preparing.roundNumber}
          matchId={preparing.matchId}
          title={`Trận ${preparing.bracketPosition}`}
          hasExternalJudge={Boolean(
            preparing.assignedJudgeUserId != null &&
              Number(preparing.assignedJudgeUserId) !== Number(currentUser?.userId)
          )}
          onDone={(message) => {
            setPreparing(null);
            setToast({ message });
            void load(true);
          }}
          onClose={() => setPreparing(null)}
        />
      )}
      {starting && (
        <StartMatchSheet
          target={starting}
          onStarted={() => {
            setStarting(null);
            setToast({ message: "Đã công bố đề", action: { label: "Quan sát", to: `/organizer/sessions/${starting.debateSessionId}/watch` } });
            void load(true);
          }}
          onCancel={() => setStarting(null)}
        />
      )}
      {forfeiting && (
        <ForfeitSheet
          competitionId={board.competitionId}
          matchId={forfeiting.matchId}
          proName={forfeiting.pro?.displayName || "PRO"}
          conName={forfeiting.con?.displayName || "CON"}
          onDone={(message) => {
            setForfeiting(null);
            setToast({ message });
            void load(true);
          }}
          onClose={() => setForfeiting(null)}
        />
      )}
      {toast && <AppToast message={toast.message} action={toast.action} duration={toast.action ? 10_000 : 4000} onClose={() => setToast(null)} />}
    </div>
  );
};

export default SessionsBoard;
