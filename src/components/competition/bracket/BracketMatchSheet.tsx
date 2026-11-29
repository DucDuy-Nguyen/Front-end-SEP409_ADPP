import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Loader2, PlayCircle, X } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import type { BracketMatch, BracketSlot, CompetitionJudge, TournamentMatch } from "../../../types";
import { bracketMatchStatus, EntrantAvatar, MatchStatusBadge, slotText } from "./BracketMatchCard";

interface Props {
  competitionId: number;
  match: BracketMatch;
  roundName: string;
  isTeam: boolean;
  judges?: CompetitionJudge[];
  /** Where "Xem trận" goes, or null to hide it. */
  matchLink?: (match: BracketMatch) => string | null;
  onClose: () => void;
  competitionStatus?: string | null;
}

const SideBlock: React.FC<{ slot: BracketSlot; side: "PRO" | "CON"; isTeam: boolean }> = ({ slot, side, isTeam }) => (
  <div className={`flex flex-1 flex-col items-center gap-(--s-2) rounded-ap-lg p-(--s-4) text-center ${slot.isWinner ? "bg-accent-soft" : "bg-canvas-secondary"}`}>
    <span className={`text-[11px] font-semibold tracking-wide ${side === "PRO" ? "text-accent" : "text-ap-danger"}`}>{side}</span>
    {slot.kind === "Entrant" && slot.entrant ? (
      <EntrantAvatar entrant={slot.entrant} isTeam={isTeam} size={44} />
    ) : (
      <span className="h-11 w-11 rounded-full border border-dashed border-label-tertiary" aria-hidden="true" />
    )}
    <span className={`text-(length:--text-callout) ${slot.isWinner ? "font-semibold" : ""}`}>{slotText(slot)}</span>
    {isTeam && slot.entrant?.members?.length ? (
      <span className="text-(length:--text-caption) text-label-secondary">{slot.entrant.members.map((m) => m.displayName).join(" · ")}</span>
    ) : null}
    {slot.score != null && <span className="text-(length:--text-title) font-semibold tabular-nums">{slot.score}</span>}
    {slot.isWinner && <span className="text-(length:--text-caption) font-medium text-accent">Thắng</span>}
  </div>
);

/** GET /api/competitions/{id}/matches/{matchId}, shown as a sheet over the bracket. */
const BracketMatchSheet: React.FC<Props> = ({ competitionId, match, roundName, isTeam, judges, matchLink, onClose, competitionStatus }) => {
  const location = useLocation();
  const [detail, setDetail] = useState<TournamentMatch | null>(null);
  const [loading, setLoading] = useState(true);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    competitionApi
      .getMatchDetail(competitionId, match.matchId)
      .then((res) => !cancelled && setDetail(res?.success && res.data ? res.data : null))
      .catch(() => !cancelled && setDetail(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [competitionId, match.matchId]);

  useEffect(() => {
    // Focus goes back to the slot that opened the sheet
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  const merged: BracketMatch = { ...match, debateSessionId: detail?.debateSessionId ?? match.debateSessionId };
  const judgeId = detail?.assignedJudgeUserId ?? match.assignedJudgeUserId;
  const judgeName = detail?.assignedJudgeName || (judgeId == null ? "Chủ giải" : judges?.find((j) => j.userId === judgeId)?.fullName || `Giám khảo #${judgeId}`);
  const link = matchLink?.(merged) ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-(--scrim) backdrop-blur-sm animate-fade-in motion-reduce:animate-none sm:items-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div ref={panelRef} className="w-full max-w-lg space-y-(--s-5) rounded-t-ap-xl bg-elevated p-(--s-6) shadow-ap-lg sm:rounded-ap-xl">
        <div className="flex items-start justify-between gap-(--s-3)">
          <div className="space-y-1">
            <p className="text-(length:--text-caption) text-label-secondary">
              {roundName} · Trận {match.bracketPosition}
            </p>
            <h2 id="match-sheet-title" className="text-(length:--text-headline) font-semibold">
              {slotText(match.pro)} <span className="text-label-tertiary">vs</span> {slotText(match.con)}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="flex gap-(--s-3)">
          <SideBlock slot={match.pro} side="PRO" isTeam={isTeam} />
          <SideBlock slot={match.con} side="CON" isTeam={isTeam} />
        </div>

        <dl className="space-y-(--s-2) text-(length:--text-callout)">
          <div className="flex items-center justify-between gap-(--s-3)">
            <dt className="text-label-secondary">Trạng thái</dt>
            <dd>
              <MatchStatusBadge info={bracketMatchStatus(match, competitionStatus)} />
            </dd>
          </div>
          <div className="flex items-center justify-between gap-(--s-3)">
            <dt className="text-label-secondary">Giám khảo</dt>
            <dd>{loading ? <Loader2 size={14} className="animate-spin text-label-tertiary" aria-label="Đang tải" /> : judgeName}</dd>
          </div>
        </dl>

        {link && (
          <Link
            to={link}
            state={{ from: `${location.pathname}${location.search}` }}
            className="inline-flex min-h-11 w-full items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
          >
            <PlayCircle size={16} aria-hidden="true" /> Xem trận
          </Link>
        )}
      </div>
    </div>
  );
};

export default BracketMatchSheet;
