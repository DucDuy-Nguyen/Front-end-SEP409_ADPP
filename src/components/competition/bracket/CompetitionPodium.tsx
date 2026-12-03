import React, { useEffect, useState } from "react";
import { Crown, Medal } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import type { Bracket, BracketEntrant } from "../../../types";

export interface PodiumPlace {
  name: string;
  userId?: number | null;
  teamId?: number | null;
}

export interface Podium {
  first: PodiumPlace | null;
  second: PodiumPlace | null;
}

const placeOf = (e?: BracketEntrant | null): PodiumPlace | null =>
  e?.displayName ? { name: e.displayName, userId: e.userId ?? null, teamId: e.teamId ?? null } : null;

/** Top 1 and top 2 from the bracket: the winner and the loser of the final (the last round with one match). */
export const podiumFromBracket = (bracket: Bracket | null | undefined): Podium => {
  const rounds = bracket?.rounds ?? [];
  const finalRound = [...rounds].sort((a, b) => b.roundNumber - a.roundNumber).find((r) => r.matches.length > 0);
  const final = finalRound && finalRound.matches.length === 1 ? finalRound.matches[0] : null;
  const winnerSlot = final ? (final.pro?.isWinner ? final.pro : final.con?.isWinner ? final.con : null) : null;
  const loserSlot = final && winnerSlot ? (winnerSlot === final.pro ? final.con : final.pro) : null;
  return {
    // The final decides top 1; the bracket's champion only fills in when the final says nothing
    first: placeOf(winnerSlot?.entrant) ?? placeOf(bracket?.champion),
    second: placeOf(loserSlot?.entrant),
  };
};

interface Props {
  competitionId: number;
  competitionType: "INDIVIDUAL" | "TEAM" | string;
  /** From the competition itself: shown while the bracket loads, or if it cannot be read. */
  championName?: string | null;
  /** The signed-in user and their team, to say "Bạn". */
  myUserId?: number | null;
  myTeamId?: number | null;
}

/** "Kết quả chung cuộc" of a completed competition: Top 1 (Vô địch) and Top 2 (Á quân). */
const CompetitionPodium: React.FC<Props> = ({ competitionId, competitionType, championName, myUserId, myTeamId }) => {
  const [podium, setPodium] = useState<Podium>({ first: null, second: null });

  useEffect(() => {
    let cancelled = false;
    competitionApi
      .getBracket(competitionId)
      .then((res) => {
        if (!cancelled && res?.success && res.data) setPodium(podiumFromBracket(res.data));
      })
      .catch(() => {
        // the champion from the competition is still shown
      });
    return () => {
      cancelled = true;
    };
  }, [competitionId]);

  const first = podium.first ?? (championName ? { name: championName } : null);
  const second = podium.second;
  if (!first && !second) return null;

  const isTeam = String(competitionType).toUpperCase() === "TEAM";
  const isMe = (p: PodiumPlace | null) =>
    Boolean(p && ((myUserId != null && p.userId === myUserId) || (myTeamId != null && p.teamId === myTeamId)));

  const place = (rank: 1 | 2, p: PodiumPlace | null) => {
    const gold = rank === 1;
    return (
      <li
        data-testid={`podium-top-${rank}`}
        className={`flex min-w-0 items-center gap-(--s-4) rounded-ap-lg p-(--s-4) ${
          gold ? "bg-ap-warning/12 ring-1 ring-ap-warning/40" : "bg-canvas-secondary"
        }`}
      >
        <span
          aria-hidden="true"
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${
            gold ? "bg-ap-warning/25 text-amber-600 dark:text-amber-300" : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-200"
          }`}
        >
          {gold ? <Crown size={24} /> : <Medal size={24} />}
        </span>
        <span className="min-w-0 space-y-0.5">
          <span className="block text-(length:--text-caption) font-semibold uppercase tracking-wide text-label-secondary">
            Top {rank} · {gold ? "Vô địch" : "Á quân"}
          </span>
          <span className="block truncate text-(length:--text-headline) font-semibold text-label">
            {p ? p.name : "—"}
            {isMe(p) && <span className="ml-(--s-2) text-(length:--text-callout) font-medium text-accent">(Bạn{isTeam ? " · đội của bạn" : ""})</span>}
          </span>
        </span>
      </li>
    );
  };

  return (
    <section aria-labelledby="podium-title" data-testid="competition-podium" className="space-y-(--s-3) rounded-ap-xl bg-elevated p-(--s-5) shadow-ap-sm">
      <h2 id="podium-title" className="text-(length:--text-headline) font-semibold">
        Kết quả chung cuộc
      </h2>
      <ol className="grid grid-cols-1 gap-(--s-3) sm:grid-cols-2">
        {place(1, first)}
        {place(2, second)}
      </ol>
    </section>
  );
};

export default CompetitionPodium;
