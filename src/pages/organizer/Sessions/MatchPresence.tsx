import React from "react";
import { UserCodeTag } from "../../../components/common/UserCode";
import { Check, Trophy } from "lucide-react";
import type { MatchSession, MatchSessionPlayer, MatchSessionSide } from "../../../types";
import { Avatar } from "../../../components/competition/bracket/BracketMatchCard";
import { formatClock } from "../../../utils/competitionTime";
import type { SessionBanner } from "./sessionLogic";

/** One player: avatar, name, "Trong phòng" dot and "Sẵn sàng" ✓ with the time. */
const PlayerRow: React.FC<{ player: MatchSessionPlayer }> = ({ player }) => (
  <li className="flex items-center gap-(--s-3) py-1.5" data-testid={`player-${player.userId}`}>
    <Avatar name={player.fullName} url={player.avatarUrl} size={32} />
    <div className="min-w-0 flex-1">
      <p className="truncate text-(length:--text-callout) font-medium">{player.fullName}</p>
      <UserCodeTag code={player.userCode} copyable className="text-(length:--text-caption) text-label-secondary" />
      <div className="mt-0.5 flex flex-wrap items-center gap-x-(--s-3) gap-y-0.5 text-(length:--text-caption) text-label-secondary">
        <span className="inline-flex items-center gap-1" aria-label={`${player.fullName}: ${player.online ? "trong phòng" : "chưa vào phòng"}`}>
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full transition-colors duration-(--t-base) ${player.online ? "bg-ap-success" : "bg-label-tertiary/50"}`}
          />
          Trong phòng
        </span>
        <span
          className={`inline-flex items-center gap-1 ${player.ready ? "font-medium text-ap-success" : ""}`}
          aria-label={`${player.fullName}: ${player.ready ? "đã sẵn sàng" : "chưa sẵn sàng"}`}
        >
          {player.ready ? <Check size={12} strokeWidth={3} aria-hidden="true" /> : <span aria-hidden="true">–</span>}
          Sẵn sàng{player.ready && player.readyAt ? ` · ${formatClock(player.readyAt)}` : ""}
        </span>
      </div>
    </div>
  </li>
);

/** decided: the match is over; the winner is lit, the other side steps back. */
const SideColumn: React.FC<{ label: "PRO" | "CON"; side?: MatchSessionSide | null; decided: boolean }> = ({ label, side, decided }) => {
  const won = decided && Boolean(side?.isWinner);
  const lost = decided && Boolean(side) && !side?.isWinner;
  return (
  <div
    data-testid={`side-${label}`}
    data-winner={won || undefined}
    className={`min-w-0 flex-1 rounded-ap-lg p-(--s-3) transition-[background-color,box-shadow,opacity] duration-(--t-base) ease-ap ${
      won ? "bg-ap-success/10 shadow-ap-sm ring-2 ring-ap-success/60" : "bg-canvas-secondary/60"
    } ${lost ? "opacity-60" : ""}`}
  >
    <div className="flex items-center justify-between gap-(--s-2)">
      <span className={`text-(length:--text-caption) font-semibold tracking-wide ${label === "PRO" ? "text-accent" : "text-ap-danger"}`}>{label === "PRO" ? "Ủng hộ" : "Phản đối"}</span>
      {decided ? (
        <span className="inline-flex items-center gap-(--s-2)">
          {side?.finalScore != null && (
            <span className={`text-(length:--text-headline) tabular-nums ${won ? "font-bold" : "font-medium text-label-secondary"}`} data-testid={`score-${label}`}>
              {Number(side.finalScore).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}
            </span>
          )}
          {won && (
            <span className="inline-flex items-center gap-1 rounded-full bg-ap-success px-2 py-0.5 text-(length:--text-caption) font-semibold text-white" data-testid="winner-badge">
              <Trophy size={12} aria-hidden="true" /> Thắng
            </span>
          )}
        </span>
      ) : side?.ready && (
        <span className="inline-flex items-center gap-1 text-(length:--text-caption) font-medium text-ap-success">
          <Check size={12} strokeWidth={3} aria-hidden="true" /> Sẵn sàng
        </span>
      )}
    </div>
    {side ? (
      <>
        {side.teamId != null && <p className="mt-1 truncate text-(length:--text-callout) font-semibold">{side.displayName}</p>}
        <ul className="mt-1" aria-label={`Bên ${label}`}>
          {side.players.length > 0 ? (
            side.players.map((p) => <PlayerRow key={p.userId} player={p} />)
          ) : (
            <li className="py-1.5 text-(length:--text-callout)">{side.displayName}</li>
          )}
        </ul>
      </>
    ) : (
      <p className="mt-2 text-(length:--text-callout) text-label-secondary">Chưa xác định</p>
    )}
  </div>
  );
};

const BANNER_TONE: Record<SessionBanner["tone"], string> = {
  neutral: "bg-canvas-secondary text-label-secondary",
  success: "bg-ap-success/15 text-label font-semibold",
  warning: "bg-ap-warning/20 text-label font-medium",
};

/** Room status line: neutral wait, green "both ready" (with its action), orange "both absent". */
export const SessionStatusBanner: React.FC<{ banner: SessionBanner; action?: React.ReactNode }> = ({ banner, action }) => (
  <div
    role="status"
    data-testid="session-banner"
    data-tone={banner.tone}
    className={`flex flex-wrap items-center justify-between gap-(--s-3) rounded-ap-md px-(--s-4) py-(--s-3) text-(length:--text-callout) transition-colors duration-(--t-base) ${BANNER_TONE[banner.tone]}`}
  >
    <span className="inline-flex items-center gap-(--s-2)">
      {banner.tone === "success" && (
        <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full bg-ap-success text-white">
          <Check size={12} strokeWidth={3} />
        </span>
      )}
      {banner.text}
    </span>
    {action}
  </div>
);

/** PRO | CON columns with every player's presence and "ready"; once Completed, the winner is lit with its score. */
const MatchPresence: React.FC<{ match: Pick<MatchSession, "pro" | "con"> & Partial<Pick<MatchSession, "status">> }> = ({ match }) => {
  // Decided: Completed and the server named a winner
  const decided = match.status === "Completed" && Boolean(match.pro?.isWinner || match.con?.isWinner);
  return (
    <div className="flex flex-col gap-(--s-3) sm:flex-row">
      <SideColumn label="PRO" side={match.pro} decided={decided} />
      <SideColumn label="CON" side={match.con} decided={decided} />
    </div>
  );
};

export default MatchPresence;
