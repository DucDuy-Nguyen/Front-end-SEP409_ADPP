import { parseApiDate } from "../../../utils/formatDate";
import type { MatchSession, MatchSessionSide } from "../../../types";
import { matchStatusInfo } from "../../../components/competition/matchStatus";

/** Refresh while the hub may be down. */
export const SESSIONS_POLL_MS = 30_000;

export type SessionFilter = "all" | "upcoming" | "live" | "done";

export const SESSION_FILTERS: { id: SessionFilter; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "upcoming", label: "Sắp diễn ra" },
  { id: "live", label: "Đang đấu" },
  { id: "done", label: "Đã xong" },
];

const DONE_STATUSES = ["Completed", "Evaluating", "Bye", "Cancelled"];

export const isLive = (m: MatchSession) => m.debateSessionStatus === "InProgress";

/** The badge of a session card: a running room is "Đang đấu" even before the match status follows. */
export const sessionStatusInfo = (m: MatchSession, competitionStatus?: string | null) =>
  isLive(m)
    ? matchStatusInfo("Ongoing")
    : matchStatusInfo(m.status, m.evaluationStatus, m.decisionType, {
        bothSides: Boolean(m.pro && m.con),
        competitionStarted: competitionStatus == null ? undefined : ["Ongoing", "Completed"].includes(competitionStatus),
      });

/** Apply a CompetitionMatchStatusChanged event. */
export const applyStatus = (m: MatchSession, e: { status: string; evaluationStatus?: string | null; debateSessionId?: number | null }): MatchSession => ({
  ...m,
  status: e.status,
  evaluationStatus: e.evaluationStatus ?? m.evaluationStatus,
  debateSessionId: e.debateSessionId ?? m.debateSessionId,
  // The room is over once the match left Ongoing (the badge must not stay "Đang đấu")
  debateSessionStatus:
    e.status === "Ongoing" ? "InProgress" : m.debateSessionStatus === "InProgress" ? "Completed" : m.debateSessionStatus,
});

export const isDone = (m: MatchSession) =>
  DONE_STATUSES.includes(m.status) || m.debateSessionStatus === "Completed" || m.debateSessionStatus === "Cancelled";

export const matchesFilter = (m: MatchSession, f: SessionFilter) => {
  if (f === "all") return true;
  if (f === "live") return isLive(m);
  if (f === "done") return isDone(m);
  return !isLive(m) && !isDone(m);
};

/** The room is open and waiting for the start: presence and "ready" matter. */
export const isWaitingRoom = (m: MatchSession) =>
  Boolean(m.debateSessionId) && (m.debateSessionStatus == null || m.debateSessionStatus === "Waiting") && !isDone(m);

export type BannerTone = "neutral" | "success" | "warning";

export interface SessionBanner {
  tone: BannerTone;
  text: string;
}

const sideName = (s?: MatchSessionSide | null, fallback = "đối thủ") => s?.displayName || fallback;

/**
 * What the room is waiting for:
 * - past the deadline and nobody ready → judge decides (orange)
 * - both ready → green
 * - nobody in → wait for players; one side in → wait for the other; both in → wait for "ready".
 */
export const sessionBanner = (m: MatchSession, now = Date.now()): SessionBanner | null => {
  if (!isWaitingRoom(m)) return null;
  const proReady = Boolean(m.pro?.ready);
  const conReady = Boolean(m.con?.ready);
  const pastDeadline = Boolean(m.checkInDeadline) && new Date(m.checkInDeadline as string).getTime() <= now;
  if (pastDeadline && !proReady && !conReady) {
    return { tone: "warning", text: "Cả hai vắng mặt – cần giám khảo quyết định" };
  }
  // Everyone ready: the BE reveals the topic by itself (no start button any more)
  if (m.bothReady || (proReady && conReady)) return { tone: "success", text: "Tất cả đã sẵn sàng — đang công bố đề" };
  const proOnline = Boolean(m.pro?.online);
  const conOnline = Boolean(m.con?.online);
  if (!proOnline && !conOnline) return { tone: "neutral", text: "Chờ thí sinh vào phòng" };
  if (proOnline && !conOnline) return { tone: "neutral", text: `Chờ ${sideName(m.con)}` };
  if (!proOnline && conOnline) return { tone: "neutral", text: `Chờ ${sideName(m.pro)}` };
  return { tone: "neutral", text: "Chờ thí sinh bấm Sẵn sàng" };
};

/** Apply a presence event: a player is online when listed; a side is online when all its players are. */
export const applyPresence = (m: MatchSession, onlineUserIds: number[]): MatchSession => {
  const ids = new Set(onlineUserIds.map(Number));
  const side = (s?: MatchSessionSide | null) => {
    if (!s) return s;
    const players = s.players.map((p) => ({ ...p, online: ids.has(Number(p.userId)) }));
    return { ...s, players, online: players.length > 0 && players.every((p) => p.online) };
  };
  const pro = side(m.pro);
  const con = side(m.con);
  return { ...m, pro, con, bothOnline: Boolean(pro?.online && con?.online) };
};

/** Apply a check-in event: side flags from the event; the player who pressed (or every listed one) gets ✓ now. */
export const applyCheckIn = (
  m: MatchSession,
  e: { userId?: number; proReady: boolean; conReady: boolean; readyUserIds?: number[] },
  nowIso = new Date().toISOString()
): MatchSession => {
  const listed = new Set((e.readyUserIds ?? []).map(Number));
  const side = (s: MatchSessionSide | null | undefined, ready: boolean) => {
    if (!s) return s;
    const players = s.players.map((p) => {
      const pressed = (e.userId != null && Number(p.userId) === Number(e.userId)) || listed.has(Number(p.userId));
      // An individual side has one player: the side flag is that player's flag
      const nowReady = pressed || p.ready || (ready && s.players.length === 1);
      return nowReady && !p.ready ? { ...p, ready: true, readyAt: p.readyAt ?? nowIso } : p;
    });
    return { ...s, ready, players };
  };
  return { ...m, pro: side(m.pro, e.proReady), con: side(m.con, e.conReady), bothReady: e.proReady && e.conReady };
};

/** Group by round, each round sorted by time (no time last), then by position. */
export const groupByRound = (matches: MatchSession[]) => {
  const rounds = new Map<number, { roundNumber: number; roundName: string; matches: MatchSession[] }>();
  for (const m of matches) {
    const r = rounds.get(m.roundNumber) ?? { roundNumber: m.roundNumber, roundName: m.roundName, matches: [] };
    r.matches.push(m);
    rounds.set(m.roundNumber, r);
  }
  const time = (m: MatchSession) => (m.scheduledAt ? new Date(m.scheduledAt).getTime() : Number.POSITIVE_INFINITY);
  return [...rounds.values()]
    .sort((a, b) => a.roundNumber - b.roundNumber)
    .map((r) => ({ ...r, matches: [...r.matches].sort((a, b) => time(a) - time(b) || a.bracketPosition - b.bracketPosition) }));
};

/** "12:05" / "1:02:05" until the target; null when passed. */
export const countdown = (target: string | null | undefined, now: number) => {
  if (!target) return null;
  // A server time without "Z" is UTC
  const ms = (parseApiDate(target)?.getTime() ?? Number.NaN) - now;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

/** A soft two-note chime (Web Audio); silent where audio is not allowed. */
export const playChime = () => {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + i * 0.16;
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    });
    setTimeout(() => void ctx.close().catch(() => {}), 800);
  } catch {
    // no audio: the toast is enough
  }
};
