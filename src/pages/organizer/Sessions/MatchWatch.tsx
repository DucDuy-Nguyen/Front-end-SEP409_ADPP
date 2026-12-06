import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { parseApiDate } from "../../../utils/formatDate";
import { COMPETITIONS_PATH, competitionPath, useBackLink } from "../shared/organizerNav";
import { Link, useParams } from "react-router-dom";
import { AlertCircle, ArrowDown, ChevronDown, ChevronLeft, ChevronUp, Eye, Mic, RefreshCw, Video } from "lucide-react";
import debateApi from "../../../api/debateApi";
import { debateHubService } from "../../../services/debateHub";
import type { ArgumentDetailDto, CompetitionMatchContext, DebateSessionResponse } from "../../../types";
import AppToast from "../../../components/common/AppToast";
import StartMatchSheet, { type StartMatchTarget } from "../shared/StartMatchSheet";
import { errorMessage, surface } from "../shared/organizerUi";
import ReadyWaitStep, { sessionReadyProgress } from "../shared/ReadyWaitStep";
import MatchTimingSection from "../../../components/competition/match/MatchTimingSection";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import MatchPresence, { SessionStatusBanner } from "./MatchPresence";
import { countdown, sessionBanner } from "./sessionLogic";
import useMatchSession from "./useMatchSession";
import { useAuth } from "../../../hooks/useAuth";
import { useRoomVideo } from "../../../hooks/useRoomVideo";
import RoomVideoGrid, { type RoomVideoTile } from "../../../components/debate/room/RoomVideoGrid";

type Side = "PRO" | "CON";

/** Backend sides come as 1/2 or "PRO"/"CON"/"Affirmative"/"Negative". */
export const sideOf = (v: unknown): Side | null => {
  const s = String(v ?? "").toUpperCase();
  if (s === "1" || s === "PRO" || s === "AFFIRMATIVE") return "PRO";
  if (s === "2" || s === "CON" || s === "NEGATIVE") return "CON";
  return null;
};

const statusOf = (v: unknown): "Waiting" | "InProgress" | "Completed" | "Cancelled" | null => {
  const s = String(v ?? "");
  if (s === "1" || s === "Waiting") return "Waiting";
  if (s === "2" || s === "InProgress") return "InProgress";
  if (s === "3" || s === "Completed") return "Completed";
  if (s === "4" || s === "Cancelled") return "Cancelled";
  return null;
};

const STAGE_LABEL: Record<string, string> = { "1": "Mở đầu", Opening: "Mở đầu", "2": "Phản biện", Rebuttal: "Phản biện", "3": "Kết luận", Closing: "Kết luận" };

/**
 * /organizer/sessions/:sessionId/watch: owner or judge watches a match, read-only.
 * Joins the room hub like the player room, shows the live transcript, turn, clock and who is speaking.
 * No inputs: nothing here speaks or sends.
 */
const MatchWatch: React.FC = () => {
  const { sessionId = "" } = useParams<{ sessionId: string }>();
  const numId = Number(sessionId);
  const [session, setSession] = useState<DebateSessionResponse | null>(null);
  const [context, setContext] = useState<CompetitionMatchContext | null>(null);
  const [speeches, setSpeeches] = useState<ArgumentDetailDto[]>([]);
  const [speaking, setSpeaking] = useState<Record<number, boolean>>({});
  const [live, setLive] = useState<{
    userId: string | number | null;
    fullName: string;
    confirmedText: string;
    interimText: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);
  const [tick, setTick] = useState(() => Date.now());
  const [starting, setStarting] = useState<StartMatchTarget | null>(null);
  const [toast, setToast] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(false);
  const [isNearBottom, setIsNearBottom] = useState(true);

  const loadSession = useCallback(async () => {
    try {
      const res = await debateApi.getSessionDetails(numId);
      if (res?.success && res.data) {
        setSession(res.data);
        if (res.data.serverTime) {
          const server = parseApiDate(res.data.serverTime)?.getTime() ?? Number.NaN;
          if (Number.isFinite(server)) setOffset(server - Date.now());
        }
        setError("");
      } else setError(res?.message || "Không tải được phiên.");
    } catch (err) {
      setError(errorMessage(err, "Không tải được phiên."));
    }
  }, [numId]);

  const loadTranscript = useCallback(async () => {
    try {
      const res = await debateApi.getTranscript(numId);
      if (res?.success && Array.isArray(res.data?.arguments)) setSpeeches(res.data.arguments);
    } catch {
      // the live view keeps the last transcript
    }
  }, [numId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const ctx = debateApi
      .getCompetitionMatch(numId)
      .then((res) => !cancelled && setContext(res?.success ? res.data ?? null : null))
      .catch(() => !cancelled && setContext(null));
    Promise.all([loadSession(), loadTranscript(), ctx]).finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [numId, loadSession, loadTranscript]);

  // Debaters' cameras (watch only: nothing of mine is sent)
  const { user } = useAuth();
  const myUserId = user?.userId ?? (user?.id != null ? Number(user.id) : null);
  const [joinedKey, setJoinedKey] = useState(0);
  const cameraAnchorRef = useRef<HTMLDivElement | null>(null);
  const [showFloatingCamera, setShowFloatingCamera] = useState(false);
  const [remoteMuted, setRemoteMuted] = useState(true);
  const [pipCollapsed, setPipCollapsed] = useState(false);
  const [pipPos, setPipPos] = useState<{ x: number; y: number } | null>(null);
  const pipRef = useRef<HTMLElement | null>(null);
  const pipDragRef = useRef<{ dx: number; dy: number; pointerId: number } | null>(null);

  const clampPip = useCallback((x: number, y: number) => {
    const el = pipRef.current;
    const w = el?.offsetWidth ?? 340;
    const h = el?.offsetHeight ?? 60;
    return {
      x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - w - 8)),
      y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - h - 8)),
    };
  }, []);

  const onPipPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const el = pipRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    pipDragRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top, pointerId: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const onPipPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = pipDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    setPipPos(clampPip(e.clientX - drag.dx, e.clientY - drag.dy));
  };
  const onPipPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pipDragRef.current?.pointerId === e.pointerId) {
      pipDragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  // Keep the popup inside the viewport when the window is resized
  useEffect(() => {
    if (!pipPos) return;
    const onResize = () => setPipPos((p) => (p ? clampPip(p.x, p.y) : p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [pipPos, clampPip]);
  const debaterIds = useMemo(
    () => (session?.participants ?? []).filter((p) => !p.isAI && p.userId != null).map((p) => Number(p.userId)),
    [session?.participants]
  );
  const sessionStatus = statusOf(session?.status);
  const video = useRoomVideo({
    sessionId: numId,
    myUserId,
    isDebater: false,
    debaterIds,
    localStream: null,
    enabled: Boolean(session) && sessionStatus !== "Completed" && sessionStatus !== "Cancelled",
    joinedKey,
  });

  useEffect(() => {
    const el = cameraAnchorRef.current;
    if (!el) {
      setShowFloatingCamera(false);
      return;
    }

    const scrollContainers: HTMLElement[] = [];
    let cur = el.parentElement;
    while (cur) {
      const { overflowY } = window.getComputedStyle(cur);
      if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
        scrollContainers.push(cur);
      }
      cur = cur.parentElement;
    }

    const updateFloating = () => {
      const firstTile = el.querySelector<HTMLElement>('[data-testid^="video-tile-"]') ?? el;
      const rect = firstTile.getBoundingClientRect();
      if (rect.height <= 0) {
        setShowFloatingCamera(false);
        return;
      }
      const scrollTopEdge = scrollContainers.reduce((maxTop, c) => {
        const top = c.getBoundingClientRect().top;
        return top > maxTop ? top : maxTop;
      }, 0);
      let visibleTop = scrollTopEdge;
      if (visibleTop <= 0) {
        const header = document.querySelector("header");
        const headerBottom = header ? header.getBoundingClientRect().bottom : 0;
        if (headerBottom > 0 && headerBottom <= 120) visibleTop = headerBottom;
      }
      // Show floating PiP with all cameras once at least half of the first camera row is scrolled out of view
      setShowFloatingCamera(rect.top + rect.height * 0.5 <= visibleTop);
    };

    updateFloating();
    window.addEventListener("scroll", updateFloating, { passive: true });
    window.addEventListener("resize", updateFloating, { passive: true });
    scrollContainers.forEach((c) => c.addEventListener("scroll", updateFloating, { passive: true }));

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(updateFloating, { threshold: [0, 0.25, 0.5, 0.75, 1] });
      observer.observe(el);
    }

    return () => {
      window.removeEventListener("scroll", updateFloating);
      window.removeEventListener("resize", updateFloating);
      scrollContainers.forEach((c) => c.removeEventListener("scroll", updateFloating));
      observer?.disconnect();
    };
  }, [session?.sessionId, sessionStatus, debaterIds.length]);

  // Room hub (JoinRoom), read-only: only listen
  const handlers = useRef({ loadSession, loadTranscript, video });
  handlers.current = { loadSession, loadTranscript, video };
  useEffect(() => {
    if (!Number.isFinite(numId) || numId <= 0) return;
    let disposed = false;
    debateHubService.connect(numId, {
      onRoomVideoSignal: (d) => handlers.current.video.handleSignal(d),
      onUserJoined: (d) => handlers.current.video.handleUserJoined(Number(d.userId)),
      onUserLeft: (d) => handlers.current.video.handleUserLeft(Number(d.userId)),
      onSpeakingStatusChanged: (d) => setSpeaking((prev) => ({ ...prev, [Number(d.userId)]: d.isSpeaking })),
      onLiveTranscriptUpdated: (d) =>
        setLive((prev) => {
          const sameUser = prev && String(prev.userId) === String(d.userId);
          const baseConfirmed = sameUser ? prev.confirmedText : "";
          const chunk = d.text?.trim() ?? "";
          if (d.isFinal) {
            const nextConfirmed = chunk ? `${baseConfirmed} ${chunk}`.trim() : baseConfirmed;
            if (!nextConfirmed) return null;
            return {
              userId: d.userId,
              fullName: d.fullName,
              confirmedText: nextConfirmed,
              interimText: "",
            };
          }
          if (!baseConfirmed && !d.text) return null;
          return {
            userId: d.userId,
            fullName: d.fullName,
            confirmedText: baseConfirmed,
            interimText: d.text || "",
          };
        }),
      onArgumentSubmitted: () => {
        setLive(null);
        void handlers.current.loadTranscript();
        void handlers.current.loadSession();
      },
      onSessionStarted: () => void handlers.current.loadSession(),
      onRoundStarted: () => void handlers.current.loadSession(),
      onSessionStatusChanged: () => void handlers.current.loadSession(),
      onReconnected: () => {
        if (!disposed) setJoinedKey((k) => k + 1);
        void handlers.current.loadSession();
        void handlers.current.loadTranscript();
      },
    })
      .then(() => {
        if (!disposed) setJoinedKey((k) => k + 1);
      })
      .catch(() => setError("Không kết nối được phòng trực tiếp. Nội dung sẽ không tự cập nhật."));
    return () => {
      disposed = true;
      void debateHubService.disconnect();
    };
  }, [numId]);

  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const now = tick + offset;

  // Track whether the user is near the bottom of the page/scroll container
  // so live transcript updates only auto-scroll when they are already following the bottom.
  useEffect(() => {
    const endEl = endRef.current;
    if (!endEl) return;

    const scrollContainers: HTMLElement[] = [];
    let cur = endEl.parentElement;
    while (cur) {
      const { overflowY } = window.getComputedStyle(cur);
      if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
        scrollContainers.push(cur);
      }
      cur = cur.parentElement;
    }

    const NEAR_BOTTOM_PX = 120;
    const checkNearBottom = () => {
      const activeContainer = scrollContainers.find((c) => c.scrollHeight > c.clientHeight + 4);
      let near: boolean;
      if (activeContainer) {
        const remaining = activeContainer.scrollHeight - (activeContainer.scrollTop + activeContainer.clientHeight);
        near = remaining <= NEAR_BOTTOM_PX;
      } else {
        const doc = document.documentElement;
        const remaining = doc.scrollHeight - (window.scrollY + window.innerHeight);
        near = remaining <= NEAR_BOTTOM_PX;
      }
      shouldAutoScrollRef.current = near;
      setIsNearBottom(near);
    };

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) {
        shouldAutoScrollRef.current = false;
        setIsNearBottom(false);
      }
    };

    checkNearBottom();
    window.addEventListener("scroll", checkNearBottom, { passive: true });
    window.addEventListener("resize", checkNearBottom, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    scrollContainers.forEach((c) => c.addEventListener("scroll", checkNearBottom, { passive: true }));

    return () => {
      window.removeEventListener("scroll", checkNearBottom);
      window.removeEventListener("resize", checkNearBottom);
      window.removeEventListener("wheel", onWheel);
      scrollContainers.forEach((c) => c.removeEventListener("scroll", checkNearBottom));
    };
  }, [loading, session?.sessionId]);

  useEffect(() => {
    if (!shouldAutoScrollRef.current) return;
    endRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [speeches.length, live?.confirmedText, live?.interimText]);

  const jumpToLatestTranscript = () => {
    shouldAutoScrollRef.current = true;
    setIsNearBottom(true);
    endRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
  };

  const status = statusOf(session?.status);
  const waiting = status === "Waiting";
  const { match, reload } = useMatchSession(context?.competitionId, context?.matchId, waiting);
  // Every player ready → the BE reveals the topic (also sent as SessionStarted on the room hub)
  useMyMatchEvents({
    onTopicRevealed: (e) => {
      if (Number(e.debateSessionId) === numId) void loadSession();
    },
  });

  const participants = session?.participants ?? [];
  const namesOf = (side: Side) =>
    participants
      .filter((p) => sideOf(p.side) === side)
      .map((p) => p.speakerName)
      .join(", ");
  const proName = context?.proName || match?.pro?.displayName || namesOf("PRO") || "PRO";
  const conName = context?.conName || match?.con?.displayName || namesOf("CON") || "CON";
  // Back to where the room was opened from; a direct link goes to the competition's sessions tab
  const back = useBackLink(context ? competitionPath(context.competitionId, "sessions") : COMPETITIONS_PATH);
  const backTo = back.to;

  const turn = session?.currentTurn;
  const turnSide = sideOf(turn?.side ?? session?.currentTurnSide);
  const turnStartMs = parseApiDate(turn?.startedAt)?.getTime();
  const turnEnds = turnStartMs != null && turn?.timeLimitSeconds ? new Date(turnStartMs + turn.timeLimitSeconds * 1000).toISOString() : null;
  // Every turn: "Chuẩn bị · PRO" counting down its minute, then "Đang nói · PRO" counting down the turn
  const preparing = status === "InProgress" && Boolean(session?.isPreparing);
  const clock = status === "InProgress" ? countdown(preparing ? session?.preparationEndsAt : turnEnds, now) : null;
  const clockLabel = status === "InProgress" ? `${preparing ? "Chuẩn bị" : "Đang nói"}${turnSide === "PRO" || turnSide === "CON" ? ` · ${turnSide}` : ""}` : null;
  const stage = turn?.roundLabel || STAGE_LABEL[String(session?.currentStage ?? "")] || "";
  const banner = match ? sessionBanner(match, now) : null;

  const videoTiles: RoomVideoTile[] = participants
    .filter((p) => !p.isAI && p.userId != null)
    .map((p) => ({
      userId: Number(p.userId),
      name: p.speakerName,
      side: sideOf(p.side),
      stream: video.streams[Number(p.userId)] ?? null,
      speaking: Boolean(speaking[Number(p.userId)]),
    }));

  const startTarget: StartMatchTarget | null = match?.canStart ? { debateSessionId: numId, scheduledAt: match.scheduledAt, proName, conName } : null;

  if (loading) {
    return (
      <div role="status" className={`${surface} mx-auto mt-(--s-6) flex max-w-5xl items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
        <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Đang vào phòng quan sát...
      </div>
    );
  }

  const sideCard = (side: Side, name: string) => {
    const people = participants.filter((p) => sideOf(p.side) === side);
    const isTurn = status === "InProgress" && turnSide === side;
    return (
      <div
        className={`min-w-0 flex-1 rounded-ap-lg p-(--s-4) transition-[background-color,box-shadow] duration-(--t-base) ease-ap ${
          isTurn ? "bg-accent-soft shadow-ap-sm" : "bg-canvas-secondary/60"
        }`}
      >
        <div className="flex items-center justify-between gap-(--s-2)">
          <span className={`text-(length:--text-caption) font-semibold tracking-wide ${side === "PRO" ? "text-accent" : "text-ap-danger"}`}>{side}</span>
          {isTurn && <span className="text-(length:--text-caption) font-medium text-accent">Đang tới lượt</span>}
        </div>
        <p className="mt-1 truncate text-(length:--text-body) font-semibold">{name}</p>
        <ul className="mt-(--s-2) space-y-1">
          {people.map((p) => {
            const isSpeaking = p.userId != null && speaking[Number(p.userId)];
            return (
              <li key={p.participantId} className="flex items-center gap-(--s-2) text-(length:--text-callout)">
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 items-center justify-center rounded-full ${isSpeaking ? "bg-ap-success text-white" : "bg-canvas-secondary text-label-tertiary"}`}
                >
                  <Mic size={12} />
                </span>
                <span className="truncate">{p.speakerName}</span>
                {isSpeaking && <span className="text-(length:--text-caption) font-medium text-ap-success">Đang nói</span>}
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-5xl space-y-(--s-5) pb-(--s-8) pt-(--s-4)">
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-(--s-3) border-b border-separator bg-canvas/75 px-4 py-(--s-3) backdrop-blur-xl backdrop-saturate-150">
        <div className="flex min-w-0 items-center gap-(--s-3)">
          <Link
            to={backTo}
            aria-label={`Quay lại ${back.label}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-accent transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </Link>
          <h1 className="flex min-w-0 items-center gap-(--s-2) text-(length:--text-headline) font-semibold">
            <Eye size={18} className="shrink-0 text-label-secondary" aria-hidden="true" />
            <span className="truncate">
              Đang quan sát · {proName} vs {conName}
            </span>
          </h1>
        </div>
        {clock && (
          <span
            data-testid="watch-clock"
            data-preparing={preparing || undefined}
            className={`inline-flex items-baseline gap-(--s-2) rounded-ap-pill px-(--s-4) py-1 ${preparing ? "bg-accent-soft text-accent" : "bg-canvas-secondary"}`}
            aria-label={`${clockLabel ?? ""}: còn ${clock}`}
          >
            {clockLabel && <span className="text-(length:--text-caption) font-medium">{clockLabel}</span>}
            <span className="text-(length:--text-headline) font-semibold tabular-nums">{clock}</span>
          </span>
        )}
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error}
        </div>
      )}

      {session && (
        <section className={`${surface} space-y-(--s-2) p-(--s-5)`}>
          <p className="text-(length:--text-caption) font-semibold uppercase tracking-wide text-label-secondary">
            {[context?.roundName, status === "InProgress" ? stage : null, preparing && (turnSide === "PRO" || turnSide === "CON") ? `${turnSide} đang chuẩn bị` : null]
              .filter(Boolean)
              .join(" · ") || "Chủ đề"}
          </p>
          <p className="text-(length:--text-body) font-medium">{session.motion || session.topic || session.title}</p>
          {status === "Completed" && <p className="text-(length:--text-callout) text-label-secondary">Trận đã kết thúc.</p>}
          {status === "Cancelled" && <p className="text-(length:--text-callout) text-ap-danger">Phiên đã bị hủy.</p>}
        </section>
      )}

      {waiting && (
        <section aria-label="Trạng thái có mặt" className={`${surface} space-y-(--s-4) p-(--s-5)`} data-testid="watch-waiting-panel">
          {match ? (
            <>
              <MatchPresence match={match} />
              {banner && <SessionStatusBanner banner={banner} />}
              <ReadyWaitStep
                progress={sessionReadyProgress(match)}
                canReveal={Boolean(startTarget)}
                onReveal={() => startTarget && setStarting(startTarget)}
              />
            </>
          ) : (
            <p className="text-(length:--text-callout) text-label-secondary">Phòng đang chờ thí sinh sẵn sàng.</p>
          )}
        </section>
      )}

      {context && (status === "Waiting" || status === "InProgress") && (
        <MatchTimingSection competitionId={context.competitionId} matchId={context.matchId} />
      )}

      {session && videoTiles.length > 0 && status !== "Completed" && status !== "Cancelled" && (
        <div ref={cameraAnchorRef}>
          <RoomVideoGrid
            mode="viewer"
            tiles={videoTiles}
            remoteMuted={remoteMuted}
            onToggleRemoteMuted={() => setRemoteMuted((m) => !m)}
          />
        </div>
      )}

      {session && videoTiles.length > 0 && status !== "Completed" && status !== "Cancelled" && showFloatingCamera && (
        <aside
          ref={pipRef}
          data-testid="watch-floating-camera-pip"
          aria-label="Camera trực tiếp thu gọn"
          style={pipPos ? { left: pipPos.x, top: pipPos.y, right: "auto", bottom: "auto" } : undefined}
          className="fixed bottom-5 right-5 z-40 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95"
        >
          <div
            data-testid="watch-floating-camera-handle"
            onPointerDown={onPipPointerDown}
            onPointerMove={onPipPointerMove}
            onPointerUp={onPipPointerUp}
            onPointerCancel={onPipPointerUp}
            title="Kéo để di chuyển"
            className="flex cursor-move touch-none select-none items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 dark:border-slate-800"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
              <Video className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>Camera trực tiếp</span>
            </div>
            <button
              type="button"
              onClick={() => setPipCollapsed((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              title={pipCollapsed ? "Mở rộng camera" : "Thu gọn camera"}
            >
              {pipCollapsed ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Mở rộng</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Thu gọn</span>
                </>
              )}
            </button>
          </div>
          {!pipCollapsed && (
            <div className="p-2">
              <RoomVideoGrid
                mode="viewer"
                tiles={videoTiles}
                remoteMuted={remoteMuted}
                onToggleRemoteMuted={() => setRemoteMuted((m) => !m)}
                suppressAudio
              />
            </div>
          )}
        </aside>
      )}

      {session && (
        <div className="flex flex-col gap-(--s-3) sm:flex-row">
          {sideCard("PRO", proName)}
          {sideCard("CON", conName)}
        </div>
      )}

      <section aria-labelledby="watch-transcript" className={`${surface} p-(--s-5)`}>
        <h2 id="watch-transcript" className="mb-(--s-3) text-(length:--text-headline) font-semibold">
          Diễn biến
        </h2>
        <ol className="space-y-(--s-3)">
          {speeches.length === 0 && !live && <li className="text-(length:--text-callout) text-label-secondary">Chưa có bài phát biểu nào.</li>}
          {speeches.map((a) => {
            const side = sideOf(a.side);
            return (
              <li key={a.argumentId} className={`flex ${side === "CON" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-ap-lg px-(--s-4) py-(--s-3) ${side === "CON" ? "bg-ap-danger/10" : "bg-accent-soft"}`}>
                  <p className="text-(length:--text-caption) font-semibold text-label-secondary">
                    {a.speakerName} · {side ?? ""} {STAGE_LABEL[String(a.stage)] ? `· ${STAGE_LABEL[String(a.stage)]}` : ""}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-(length:--text-callout) leading-(--leading-body)">{a.content}</p>
                </div>
              </li>
            );
          })}
          {live && (live.confirmedText || live.interimText) && (
            <li className="flex justify-start" data-testid="live-transcript" aria-live="polite">
              <div className="max-w-[85%] rounded-ap-lg border border-dashed border-separator px-(--s-4) py-(--s-3)">
                <p className="text-(length:--text-caption) font-semibold text-ap-success">{live.fullName} · đang nói</p>
                <p className="mt-1 whitespace-pre-wrap text-(length:--text-callout) leading-(--leading-body) text-label">
                  {live.confirmedText && <span>{live.confirmedText}</span>}
                  {live.interimText && (
                    <span className="italic text-label-secondary">
                      {live.confirmedText ? " " : ""}
                      {live.interimText}
                    </span>
                  )}
                </p>
              </div>
            </li>
          )}
        </ol>
        <div ref={endRef} />
      </section>

      {!isNearBottom && (speeches.length > 0 || Boolean(live?.confirmedText || live?.interimText)) && (
        <button
          type="button"
          data-testid="watch-jump-latest-transcript"
          onClick={jumpToLatestTranscript}
          className="fixed bottom-5 left-1/2 z-30 inline-flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-4 py-2 text-xs font-semibold text-slate-800 shadow-lg backdrop-blur-md transition-all hover:bg-slate-50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          {Boolean(live?.confirmedText || live?.interimText) && (
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
          )}
          <ArrowDown className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          <span>{live?.confirmedText || live?.interimText ? "Đang phát biểu · Xuống cuối" : "Xuống diễn biến mới nhất"}</span>
        </button>
      )}

      {starting && (
        <StartMatchSheet
          target={starting}
          onStarted={() => {
            setStarting(null);
            setToast("Đã công bố đề");
            void loadSession();
            void reload();
          }}
          onCancel={() => setStarting(null)}
        />
      )}
      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default MatchWatch;
