import React from "react";
import { Check } from "lucide-react";
import type { BracketEntrant, BracketMatch, BracketSlot } from "../../../types";
import { initials, slotKey } from "./bracketUtils";
import { MATCH_TONE_CLASS, matchStatusInfo, type MatchStatusContext, type MatchStatusInfo } from "../matchStatus";
import { resolveAvatarUrl } from "../../../utils/avatarImage";

export const Avatar: React.FC<{ name: string; url?: string | null; size?: number; className?: string }> = ({ name, url, size = 28, className = "" }) => {
  const resolvedUrl = resolveAvatarUrl(url);
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-soft text-(length:--text-caption) font-semibold text-accent ring-2 ring-elevated ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {resolvedUrl ? <img src={resolvedUrl} alt="" className="h-full w-full object-cover" /> : initials(name)}
    </span>
  );
};

/** One avatar, or two overlapping for a team (captain first). */
export const EntrantAvatar: React.FC<{ entrant: BracketEntrant; isTeam: boolean; size?: number }> = ({ entrant, isTeam, size = 28 }) => {
  if (isTeam && entrant.members?.length) {
    const [a, b] = entrant.members;
    return (
      <span className="flex shrink-0">
        <Avatar name={a.displayName} size={size} />
        {b && <Avatar name={b.displayName} size={size} className="-ml-2.5" />}
      </span>
    );
  }
  return <Avatar name={entrant.displayName} url={entrant.avatarUrl} size={size} />;
};

/** Competition states from which matches are played (a filled Scheduled match is then "Chờ đối thủ", else "Chưa diễn ra"). */
export const competitionStarted = (competitionStatus?: string | null) =>
  competitionStatus == null ? undefined : ["Ongoing", "Completed"].includes(String(competitionStatus));

/** Status badge of a bracket match (both seats known → context for "Chưa diễn ra"). */
export const bracketMatchStatus = (m: BracketMatch, competitionStatus?: string | null) =>
  matchStatusInfo(String(m.status), m.evaluationStatus, m.decisionType, {
    bothSides: m.pro.kind === "Entrant" && m.con.kind === "Entrant",
    competitionStarted: competitionStarted(competitionStatus),
  });

/** One badge for every match status (see components/competition/matchStatus). Never empty. */
export const MatchStatusBadge: React.FC<{
  status?: string | null;
  evaluationStatus?: string | null;
  decisionType?: string | null;
  context?: MatchStatusContext;
  /** Already computed (e.g. bracketMatchStatus). */
  info?: MatchStatusInfo;
}> = ({ status, evaluationStatus, decisionType, context, info }) => {
  const b = info ?? matchStatusInfo(status, evaluationStatus, decisionType, context);
  return (
    <span
      data-testid="match-status-badge"
      data-tone={b.tone}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium leading-none transition-colors duration-(--t-base) ease-ap ${MATCH_TONE_CLASS[b.tone]}`}
    >
      {b.live && (
        <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ap-danger opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-ap-danger" />
        </span>
      )}
      {b.label}
    </span>
  );
};

/** A short text for screen readers and the sheet. */
export const slotText = (slot: BracketSlot) => {
  switch (slot.kind) {
    case "Entrant":
      return slot.entrant?.displayName ?? "—";
    case "Bye":
      return "Miễn đấu";
    case "Draw":
      return `Chờ bốc thăm${slot.seed ? ` #${slot.seed}` : ""}`;
    default:
      return "Chờ người thắng";
  }
};

interface SlotRowProps {
  slot: BracketSlot;
  side: "PRO" | "CON";
  isTeam: boolean;
  /** The other side is a bye: this one goes through. */
  advances: boolean;
  decided: boolean;
  highlighted: boolean;
  /** The signed-in learner (or their team) sits here. */
  isMe: boolean;
  onHover: (key: string | null) => void;
  onOpen?: () => void;
}

const SlotRow: React.FC<SlotRowProps> = ({ slot, side, isTeam, advances, decided, highlighted, isMe, onHover, onOpen }) => {
  const key = slotKey(slot);
  const seed = slot.seed ?? slot.entrant?.seed;
  const loser = decided && slot.kind === "Entrant" && !slot.isWinner;

  let body: React.ReactNode;
  if (slot.kind === "Entrant" && slot.entrant) {
    body = (
      <>
        <EntrantAvatar entrant={slot.entrant} isTeam={isTeam} size={26} />
        <span
          title={slot.entrant.displayName}
          className={`min-w-0 flex-1 line-clamp-2 break-words leading-snug ${isMe ? "font-semibold text-accent" : slot.isWinner ? "font-semibold text-label" : ""}`}
        >
          {slot.entrant.displayName}
        </span>
        {isMe && <span className="shrink-0 rounded-full bg-accent px-1.5 text-[11px] font-medium leading-[18px] text-accent-contrast">Bạn</span>}
        {seed != null && <span className="shrink-0 text-[11px] tabular-nums text-label-tertiary">#{seed}</span>}
        {advances && <span className="shrink-0 rounded-full bg-accent-soft px-1.5 text-[11px] font-medium text-accent">Đi tiếp</span>}
      </>
    );
  } else if (slot.kind === "Bye") {
    body = <span className="flex-1 text-label-tertiary">Miễn đấu</span>;
  } else if (slot.kind === "Draw") {
    body = (
      <>
        <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border border-dashed border-label-tertiary text-[11px] text-label-tertiary" aria-hidden="true" />
        <span className="flex-1 text-label-tertiary">Chờ bốc thăm</span>
        {seed != null && (
          <span className="shrink-0 rounded-full border border-dashed border-label-tertiary px-1.5 text-[11px] tabular-nums text-label-tertiary">#{seed}</span>
        )}
      </>
    );
  } else {
    body = <span className="flex-1 italic text-label-tertiary">Chờ người thắng</span>;
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      onMouseEnter={() => onHover(key)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(key)}
      onBlur={() => onHover(null)}
      aria-label={`${side}: ${slotText(slot)}${isMe ? " (bạn)" : ""}${slot.isWinner ? ", thắng" : ""}${slot.score != null ? `, ${slot.score} điểm` : ""}`}
      className={`flex min-h-[52px] w-full items-center gap-(--s-2) px-(--s-3) py-1.5 text-left text-(length:--text-callout) transition-[background-color,opacity] duration-(--t-fast) ease-ap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/50 ${
        onOpen ? "cursor-pointer hover:bg-canvas-secondary" : "cursor-default"
      } ${loser ? (isMe ? "opacity-75" : "opacity-50") : ""} ${
        highlighted ? "bg-accent-soft" : isMe ? "bg-accent-soft/70 shadow-[inset_3px_0_0_var(--accent)]" : ""
      }`}
    >
      <span className={`w-7 shrink-0 text-[10px] font-semibold tracking-wide ${side === "PRO" ? "text-accent" : "text-ap-danger"}`} aria-hidden="true">
        {side}
      </span>
      {body}
      {slot.score != null && <span className="ml-1 shrink-0 font-medium tabular-nums">{slot.score}</span>}
      {slot.isWinner && <Check size={15} strokeWidth={2.5} className="shrink-0 text-accent" aria-hidden="true" />}
    </button>
  );
};

interface Props {
  match: BracketMatch;
  isTeam: boolean;
  hoverKey: string | null;
  /** Key of the signed-in learner's entrant, to keep them lit. */
  meKey?: string | null;
  onHover: (key: string | null) => void;
  /** Absent for preview matches (matchId 0). */
  onOpen?: (match: BracketMatch) => void;
  footer?: React.ReactNode;
  /** Competition status, for "Chưa diễn ra" vs "Chờ đối thủ". */
  competitionStatus?: string | null;
  /** A judge's view: "mine" (accent ring, "Bạn chấm") or "dim" (someone else's match, faded). */
  emphasis?: MatchEmphasis;
}

export type MatchEmphasis = "mine" | "dim" | null;

/** Two rows (PRO over CON), a status badge on the corner, optional organizer footer. */
const BracketMatchCard: React.FC<Props> = ({ match, isTeam, hoverKey, meKey = null, onHover, onOpen, footer, competitionStatus, emphasis = null }) => {
  const bye = match.status === "Bye" || match.pro.kind === "Bye" || match.con.kind === "Bye";
  const decided = match.pro.isWinner || match.con.isWinner;
  const open = onOpen && match.matchId > 0 ? () => onOpen(match) : undefined;
  const lit = (s: BracketSlot) => hoverKey != null && slotKey(s) === hoverKey;
  const active = lit(match.pro) || lit(match.con);
  const mine = (s: BracketSlot) => meKey != null && slotKey(s) === meKey;
  const myMatch = mine(match.pro) || mine(match.con);

  return (
    <div
      role="group"
      aria-label={`Trận ${match.bracketPosition}: ${slotText(match.pro)} gặp ${slotText(match.con)}${myMatch ? " (trận của bạn)" : ""}${
        emphasis === "mine" ? " (bạn chấm)" : ""
      }`}
      data-testid="bracket-match"
      data-mine={myMatch || undefined}
      data-emphasis={emphasis ?? undefined}
      className={`relative transition-opacity duration-(--t-base) ease-ap ${bye || emphasis === "dim" ? "opacity-50" : ""}`}
    >
      {emphasis === "mine" && (
        <span className="absolute -top-2.5 left-3 z-10 rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium leading-none text-accent-contrast">
          Bạn chấm
        </span>
      )}
      <div className="absolute -top-2.5 right-3 z-10">
        <MatchStatusBadge info={bracketMatchStatus(match, competitionStatus)} />
      </div>
      <div
        className={`divide-y divide-separator overflow-hidden rounded-ap-lg bg-elevated shadow-ap-sm transition-shadow duration-(--t-base) ease-ap ${
          active || emphasis === "mine" ? "shadow-ap-md ring-2 ring-accent" : myMatch ? "shadow-ap-md ring-1 ring-accent/60" : ""
        }`}
      >
        <SlotRow
          slot={match.pro}
          side="PRO"
          isTeam={isTeam}
          advances={match.con.kind === "Bye" && match.pro.kind === "Entrant"}
          decided={decided}
          highlighted={lit(match.pro)}
          isMe={mine(match.pro)}
          onHover={onHover}
          onOpen={open}
        />
        <SlotRow
          slot={match.con}
          side="CON"
          isTeam={isTeam}
          advances={match.pro.kind === "Bye" && match.con.kind === "Entrant"}
          decided={decided}
          highlighted={lit(match.con)}
          isMe={mine(match.con)}
          onHover={onHover}
          onOpen={open}
        />
      </div>
      {footer && <div className="pt-(--s-2)">{footer}</div>}
    </div>
  );
};

export default BracketMatchCard;
