import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Clock, Loader2, Trophy } from "lucide-react";
import { HiddenTopicNotice } from "./TopicReveal";
import MatchTimingSummary from "../match/MatchTimingSummary";
import debateApi from "../../../api/debateApi";
import competitionApi from "../../../api/competitionApi";
import type { CompetitionMatchContext } from "../../../types";
import { useMyMatchEvents } from "../../../hooks/useCompetitionStarted";
import { formatMatchTime } from "../../../utils/competitionTime";
import { useNow } from "../../../hooks/useNow";

/** Asked again this often while waiting, so the button turns on by itself when check-in opens. */
export const READY_REFRESH_MS = 30_000;
/** Under this the countdown to the deadline turns red. */
const URGENT_MS = 5 * 60_000;

interface Props {
  sessionId: number;
  /** The session is still Waiting; once it goes InProgress the panel hides. */
  waiting: boolean;
  /** The viewer is staff (owner/judge) and not a player: the room should switch to watch mode. */
  onStaff?: (ctx: CompetitionMatchContext) => void;
  /** The competition match of this room once known (null: not a competition match). */
  onContext?: (ctx: CompetitionMatchContext | null) => void;
  /** The players of the room (from the session), for a ✓ per player. */
  players?: ReadyPlayer[];
  /** The signed-in user. */
  myUserId?: number | null;
  /** The topic is still hidden (GET /api/debate/{id} isTopicHidden). */
  topicHidden?: boolean;
}

export interface ReadyPlayer {
  userId: number;
  name: string;
  side: "PRO" | "CON" | null;
}

/** Tags that use Enter themselves: the shortcut leaves them alone. */
const OWN_ENTER = ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"];

const errorText = (err: unknown) => {
  const e = (err ?? {}) as { message?: string; status?: number; statusCode?: number };
  if ((e.status || e.statusCode) === 403) return "Bạn không có quyền xác nhận cho trận này.";
  return e.message || "Không xác nhận được. Vui lòng thử lại.";
};

const msUntil = (value: string | null | undefined, now: number) => {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t - now : null;
};

/** "04:59" / "1:02:03"; null when passed or unknown. */
export const clockText = (ms: number | null) => {
  if (ms == null || ms <= 0) return null;
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
};

export type ReadyState = "ready" | "late" | "notOpen" | "notReady" | "open" | "unavailable";

/** Why the button is on or off (first match wins). */
export const readyState = (ctx: CompetitionMatchContext, now: number): ReadyState => {
  const opensAt = ctx.checkIn?.opensAt ?? ctx.checkInOpensAt;
  const deadline = ctx.checkIn?.deadline ?? ctx.checkInDeadline;
  const myReady = Boolean(ctx.myReady) || (ctx.mySide === "PRO" ? Boolean(ctx.checkIn?.proReady) : Boolean(ctx.checkIn?.conReady));
  if (myReady) return "ready";
  const toDeadline = msUntil(deadline, now);
  if (toDeadline != null && toDeadline < 0) return "late";
  const toOpen = msUntil(opensAt, now);
  if (toOpen != null && toOpen > 0) return "notOpen";
  if ((ctx.status && ctx.status !== "Ready") || (ctx.competitionStatus && ctx.competitionStatus !== "Ongoing")) return "notReady";
  if (ctx.canReady) return "open";
  return "unavailable";
};

/**
 * Competition match room, before the start: "Chuẩn bị thi đấu" with both sides' "ready" and my button.
 * GET /api/debate/{sessionId}/competition-match; data null (not a competition match) renders nothing.
 */
const CompetitionReadyPanel: React.FC<Props> = ({ sessionId, waiting, onStaff, onContext, players = [], myUserId = null, topicHidden = false }) => {
  const [ctx, setCtx] = useState<CompetitionMatchContext | null>(null);
  /** Who pressed "ready" (from the check-in answer and the hub); null until either says. */
  const [readyIds, setReadyIds] = useState<number[] | null>(null);
  const [totalPlayers, setTotalPlayers] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const now = useNow(1000);
  const staffSent = useRef(false);
  const onStaffRef = useRef(onStaff);
  onStaffRef.current = onStaff;
  const onContextRef = useRef(onContext);
  onContextRef.current = onContext;

  const latestLoad = useRef(0);
  const load = useCallback(
    (initial: boolean) => {
      const n = ++latestLoad.current;
      // Promise first: a room without the endpoint (older API mocks) just shows nothing
      return Promise.resolve()
        .then(() => debateApi.getCompetitionMatch(sessionId))
        .then((res) => {
          if (n !== latestLoad.current) return;
          const data = res?.success ? res.data ?? null : null;
          // A background refresh that failed keeps what is on screen
          if (!initial && !data) return;
          setCtx(data);
          if (initial) onContextRef.current?.(data);
          if (data?.isStaff && !data.mySide && !staffSent.current) {
            staffSent.current = true;
            onStaffRef.current?.(data);
          }
        })
        .catch(() => {
          if (n !== latestLoad.current || !initial) return;
          setCtx(null);
          onContextRef.current?.(null);
        });
    },
    [sessionId]
  );

  useEffect(() => {
    setCtx(null);
    setReadyIds(null);
    setTotalPlayers(null);
    if (!Number.isFinite(sessionId) || sessionId <= 0) return;
    void load(true);
    return () => {
      latestLoad.current += 1; // drop answers for the old room
    };
  }, [sessionId, load]);

  // A player who has not checked in yet: ask again every 30 s (the button turns on when check-in opens)
  const polling = Boolean(waiting && ctx?.mySide && readyState(ctx, now) !== "ready");
  useEffect(() => {
    if (!polling) return;
    const t = setInterval(() => void load(false), READY_REFRESH_MS);
    return () => clearInterval(t);
  }, [polling, load]);

  // The clock reached the opening time: ask at once instead of waiting for the next poll
  const opensAtValue = ctx?.checkIn?.opensAt ?? ctx?.checkInOpensAt ?? null;
  const opened = opensAtValue ? now >= new Date(opensAtValue).getTime() : null;
  const wasOpened = useRef(opened);
  useEffect(() => {
    if (wasOpened.current === false && opened === true && polling) void load(false);
    wasOpened.current = opened;
  }, [opened, polling, load]);

  const matchIdRef = useRef<number | null>(null);
  matchIdRef.current = ctx?.matchId ?? null;
  useMyMatchEvents({
    onCheckIn: (e) => {
      if (matchIdRef.current == null || Number(e.matchId) !== Number(matchIdRef.current)) return;
      if (Array.isArray(e.readyUserIds)) setReadyIds(e.readyUserIds.map(Number));
      if (typeof e.totalPlayers === "number" && e.totalPlayers > 0) setTotalPlayers(e.totalPlayers);
      setCtx((c) => (c ? { ...c, checkIn: { ...c.checkIn, proReady: e.proReady, conReady: e.conReady } } : c));
    },
    onBothReady: (e) =>
      setCtx((c) => (c && e.matchId === c.matchId ? { ...c, checkIn: { ...c.checkIn, proReady: true, conReady: true } } : c)),
  });

  const iPressed = myUserId != null && Boolean(readyIds?.includes(Number(myUserId)));
  const state: ReadyState | null = ctx ? (iPressed ? "ready" : readyState(ctx, now)) : null;
  const visible = Boolean(ctx && ctx.mySide && waiting);

  const busyRef = useRef(false);
  const ready = useCallback(async () => {
    if (!ctx || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const res = await competitionApi.checkInMatch(ctx.competitionId, ctx.matchId);
      const data = res?.data;
      if (Array.isArray(data?.readyUserIds)) setReadyIds(data.readyUserIds.map(Number));
      else if (myUserId != null) setReadyIds((ids) => [...new Set([...(ids ?? []), Number(myUserId)])]);
      if (typeof data?.totalPlayers === "number" && data.totalPlayers > 0) setTotalPlayers(data.totalPlayers);
      setCtx((c) =>
        c
          ? {
              ...c,
              myReady: true,
              canReady: false,
              checkIn: {
                ...c.checkIn,
                proReady: typeof data?.proReady === "boolean" ? data.proReady : c.mySide === "PRO" ? true : Boolean(c.checkIn?.proReady),
                conReady: typeof data?.conReady === "boolean" ? data.conReady : c.mySide === "CON" ? true : Boolean(c.checkIn?.conReady),
              },
            }
          : c
      );
    } catch (err) {
      setError(errorText(err));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [ctx, myUserId]);

  // Enter = "Sẵn sàng" (not while typing or on another control, which use Enter themselves)
  const canPress = visible && state === "open" && !busy;
  useEffect(() => {
    if (!canPress) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (OWN_ENTER.includes(t.tagName) || t.isContentEditable || t.closest?.('[role="dialog"]'))) return;
      e.preventDefault();
      void ready();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canPress, ready]);

  if (!ctx || !ctx.mySide || !waiting || !state) return null;

  const proReady = Boolean(ctx.checkIn?.proReady);
  const conReady = Boolean(ctx.checkIn?.conReady);
  const bothReady = proReady && conReady;
  const opensAt = ctx.checkIn?.opensAt ?? ctx.checkInOpensAt ?? null;
  const deadline = ctx.checkIn?.deadline ?? ctx.checkInDeadline ?? null;
  // A player is ready when listed, or when the whole side is
  const sideReady = (side: "PRO" | "CON" | null) => (side === "PRO" ? proReady : side === "CON" ? conReady : false);
  const playerReady = (p: ReadyPlayer) =>
    Boolean(readyIds?.includes(Number(p.userId))) || sideReady(p.side) || (p.userId === Number(myUserId) && state === "ready");
  const total = totalPlayers ?? (players.length || 2);
  const readyCount = players.length
    ? players.filter(playerReady).length
    : readyIds
      ? readyIds.length
      : Number(proReady) + Number(conReady);
  const allReady = readyCount >= total || bothReady;
  const toOpen = clockText(msUntil(opensAt, now));
  const toDeadlineMs = msUntil(deadline, now);
  const toDeadline = clockText(toDeadlineMs);
  const urgent = toDeadlineMs != null && toDeadlineMs > 0 && toDeadlineMs < URGENT_MS;

  const sideRow = (side: "PRO" | "CON", name: string | null | undefined, isReady: boolean) => (
    <li className="flex min-h-11 items-center justify-between gap-(--s-3) rounded-ap-md bg-canvas-secondary/70 px-(--s-4)">
      <span className="flex min-w-0 items-center gap-(--s-2)">
        <span className={`text-(length:--text-caption) font-semibold tracking-wide ${side === "PRO" ? "text-accent" : "text-ap-danger"}`}>{side}</span>
        <span className="truncate text-(length:--text-callout) font-medium">
          {name || side}
          {ctx.mySide === side ? " (bạn)" : ""}
        </span>
      </span>
      <span
        className={`inline-flex shrink-0 items-center gap-1 text-(length:--text-caption) font-medium ${isReady ? "text-ap-success" : "text-label-secondary"}`}
        aria-label={`${side}: ${isReady ? "đã sẵn sàng" : "chưa sẵn sàng"}`}
      >
        {isReady ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : <span aria-hidden="true" className="h-2 w-2 rounded-full bg-label-tertiary/50" />}
        {isReady ? "Sẵn sàng" : "Chưa sẵn sàng"}
      </span>
    </li>
  );

  const playerRow = (p: ReadyPlayer, isReady: boolean) => {
    const me = myUserId != null && p.userId === Number(myUserId);
    return (
      <li
        key={p.userId}
        data-testid={`ready-player-${p.userId}`}
        data-ready={isReady ? "true" : "false"}
        className="flex min-h-11 items-center justify-between gap-(--s-3) rounded-ap-md bg-canvas-secondary/70 px-(--s-4)"
      >
        <span className="flex min-w-0 items-center gap-(--s-2)">
          {p.side && (
            <span className={`text-(length:--text-caption) font-semibold tracking-wide ${p.side === "PRO" ? "text-accent" : "text-ap-danger"}`}>{p.side}</span>
          )}
          <span className="truncate text-(length:--text-callout) font-medium">
            {p.name}
            {me ? " (bạn)" : ""}
          </span>
        </span>
        <span
          className={`inline-flex shrink-0 items-center gap-1 text-(length:--text-caption) font-medium ${isReady ? "text-ap-success" : "text-label-secondary"}`}
          aria-label={`${p.name}: ${isReady ? "đã sẵn sàng" : "chưa sẵn sàng"}`}
        >
          {isReady ? (
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-ap-success text-white">
              <Check size={12} strokeWidth={3} aria-hidden="true" />
            </span>
          ) : (
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-label-tertiary/50" />
          )}
          <span aria-hidden="true">{isReady ? "Sẵn sàng" : "Chưa sẵn sàng"}</span>
        </span>
      </li>
    );
  };

  return (
    <section
      aria-labelledby="competition-ready-title"
      data-testid="competition-ready-panel"
      className="mx-auto my-(--s-4) w-[calc(100%-2rem)] max-w-xl space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-md"
    >
      <div className="space-y-1">
        <p className="inline-flex items-center gap-1 text-(length:--text-caption) font-semibold uppercase tracking-wide text-label-secondary">
          <Trophy size={13} aria-hidden="true" />
          {[ctx.competitionTitle, ctx.roundName].filter(Boolean).join(" · ") || "Thi đấu"}
        </p>
        <h2 id="competition-ready-title" className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">
          Chuẩn bị thi đấu
        </h2>
        <dl className="flex flex-wrap gap-x-(--s-5) gap-y-1 pt-1 text-(length:--text-callout) text-label-secondary">
          {ctx.scheduledAt && (
            <div className="flex gap-1">
              <dt>Giờ đấu:</dt>
              <dd className="font-medium text-label">{formatMatchTime(ctx.scheduledAt)}</dd>
            </div>
          )}
          {deadline && (
            <div className="flex gap-1">
              <dt>Có mặt trước:</dt>
              <dd className="font-medium text-label">{formatMatchTime(deadline)}</dd>
            </div>
          )}
        </dl>
        {ctx.competitionId != null && ctx.matchId != null && <MatchTimingSummary competitionId={ctx.competitionId} matchId={ctx.matchId} className="pt-1" />}
      </div>

      {topicHidden && <HiddenTopicNotice />}

      <div className="space-y-(--s-2)">
        <p
          data-testid="ready-count"
          aria-live="polite"
          className="text-(length:--text-callout) font-medium text-label-secondary tabular-nums"
        >
          {Math.min(readyCount, total)}/{total} đã sẵn sàng
        </p>
        {players.length > 0 ? (
          <ul className="space-y-(--s-2)" aria-label="Thí sinh">
            {players.map((p) => playerRow(p, playerReady(p)))}
          </ul>
        ) : (
          <ul className="space-y-(--s-2)" aria-label="Trạng thái hai bên">
            {sideRow("PRO", ctx.proName, proReady)}
            {sideRow("CON", ctx.conName, conReady)}
          </ul>
        )}
      </div>

      <div className="space-y-(--s-3)">
        {state === "ready" ? (
          <p
            role="status"
            className="flex min-h-12 items-center justify-center gap-(--s-2) rounded-ap-pill bg-ap-success/15 px-(--s-5) text-(length:--text-body) font-semibold text-ap-success"
          >
            <Check size={18} strokeWidth={3} aria-hidden="true" />
            Đã sẵn sàng · {allReady ? "Đang công bố đề…" : "Chờ các thí sinh khác"}
          </p>
        ) : (
          <>
            {state === "late" && (
              <p
                role="alert"
                className="flex items-start gap-(--s-2) rounded-ap-md bg-ap-warning/20 px-(--s-4) py-(--s-3) text-(length:--text-callout) font-medium"
              >
                <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                Đã quá hạn có mặt ({formatMatchTime(deadline)}). Liên hệ Ban tổ chức để dời lịch.
              </p>
            )}
            <button
              type="button"
              onClick={() => void ready()}
              disabled={state !== "open" || busy}
              aria-describedby="ready-reason"
              className="inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-6) text-(length:--text-headline) font-semibold text-accent-contrast shadow-ap-sm transition-[background-color,transform,opacity] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:bg-canvas-secondary disabled:text-label-secondary disabled:shadow-none disabled:active:scale-100"
            >
              {busy && <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              Sẵn sàng
              {state === "open" && !busy && (
                <kbd aria-hidden="true" className="ml-1 rounded-ap-sm bg-white/20 px-1.5 py-0.5 font-sans text-(length:--text-caption) font-medium">
                  Enter
                </kbd>
              )}
            </button>
            <p id="ready-reason" data-testid="ready-reason" data-state={state} className="text-center text-(length:--text-callout) text-label-secondary">
              {state === "open" &&
                (toDeadline ? (
                  <span className={`inline-flex items-center gap-1 tabular-nums ${urgent ? "font-semibold text-ap-danger" : ""}`}>
                    <Clock size={14} aria-hidden="true" />
                    Còn {toDeadline} để xác nhận có mặt
                  </span>
                ) : (
                  "Bấm khi bạn đã sẵn sàng thi đấu"
                ))}
              {state === "notOpen" && (
                <>
                  Mở check-in lúc {formatMatchTime(opensAt)}
                  {toOpen && <span className="tabular-nums"> · còn {toOpen}</span>}
                </>
              )}
              {state === "late" && "Không thể check-in sau hạn có mặt."}
              {state === "notReady" && "Trận chưa sẵn sàng để check-in"}
              {state === "unavailable" && "Chưa thể check-in lúc này. Trang sẽ tự cập nhật."}
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
            {error}
          </p>
        )}
      </div>
    </section>
  );
};

export default CompetitionReadyPanel;
