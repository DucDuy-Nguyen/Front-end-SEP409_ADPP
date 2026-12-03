import React from "react";
import { Hourglass, Megaphone } from "lucide-react";
import type { MatchSession } from "../../../types";

export interface ReadyProgress {
  ready: number;
  total: number;
}

/** From a check-in (organizer list / hub): readyUserIds when sent, else the side flags. */
export const readyProgressOf = (
  ci: { proReady?: boolean; conReady?: boolean; readyUserIds?: number[] | null; totalPlayers?: number | null } | null | undefined,
  playersPerSide = 1
): ReadyProgress => {
  const total = ci?.totalPlayers && ci.totalPlayers > 0 ? ci.totalPlayers : playersPerSide * 2;
  const ready = Array.isArray(ci?.readyUserIds)
    ? ci!.readyUserIds!.length
    : (ci?.proReady ? playersPerSide : 0) + (ci?.conReady ? playersPerSide : 0);
  return { ready: Math.min(ready, total), total };
};

/** From a sessions-board match: a player is ready when marked, or when the whole side is. */
export const sessionReadyProgress = (m: MatchSession): ReadyProgress => {
  const sides = [m.pro, m.con];
  const total = sides.reduce((n, s) => n + (s?.players.length || 1), 0);
  const ready = sides.reduce((n, s) => {
    if (!s) return n;
    if (!s.players.length) return n + (s.ready ? 1 : 0);
    return n + s.players.filter((p) => p.ready || s.ready).length;
  }, 0);
  return { ready: Math.min(ready, total), total };
};

interface Props {
  progress: ReadyProgress;
  /** Every player is ready but the session is still Waiting: offer the retry. */
  canReveal: boolean;
  onReveal: () => void;
  className?: string;
}

/**
 * A prepared match waits for its players: no "start" button any more (the BE reveals the topic when everyone
 * pressed "Sẵn sàng"). "Công bố đề" only appears as a retry when that did not happen.
 */
const ReadyWaitStep: React.FC<Props> = ({ progress, canReveal, onReveal, className = "" }) => (
  <div className={`flex flex-wrap items-center gap-(--s-2) ${className}`} data-testid="ready-wait-step">
    <span className="inline-flex items-center gap-1 text-(length:--text-caption) font-medium text-label-secondary tabular-nums" role="status">
      <Hourglass size={13} className="shrink-0" aria-hidden="true" />
      Đã chuẩn bị — chờ thí sinh sẵn sàng ({progress.ready}/{progress.total})
    </span>
    {canReveal && (
      <button
        type="button"
        onClick={onReveal}
        className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-ap-pill px-(--s-3) text-(length:--text-caption) font-medium text-accent ring-1 ring-accent/40 transition-colors duration-(--t-fast) hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
      >
        <Megaphone size={13} aria-hidden="true" /> Công bố đề
      </button>
    )}
  </div>
);

export default ReadyWaitStep;
