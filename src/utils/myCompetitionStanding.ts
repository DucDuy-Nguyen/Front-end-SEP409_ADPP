import type { MyCompetition, MyMatch } from "../types";
import { forfeitText } from "../components/competition/common/MyMatchCard";
import { hasOfficialResult } from "../components/competition/matchStatus";

/** Out of a competition that still runs (scope=active, result "Eliminated", no current match). */
export const isEliminated = (c: Pick<MyCompetition, "result">) => c.result === "Eliminated";

/** Competitions I still play first, the ones I am out of after them (order kept within each group). */
export const stillPlayingFirst = <T extends Pick<MyCompetition, "result">>(list: T[]): T[] => [
  ...list.filter((c) => !isEliminated(c)),
  ...list.filter(isEliminated),
];

/** The match that knocked me out: the lost match of the highest round (else the last one played). */
export const lastLostMatch = (c: Pick<MyCompetition, "matches">): MyMatch | null => {
  const ms = c.matches ?? [];
  const lost = ms.filter((m) => m.outcome === "Lost");
  const pool = lost.length > 0 ? lost : ms.filter((m) => m.outcome !== "Pending");
  return pool.reduce<MyMatch | null>((best, m) => (best == null || m.roundNumber >= best.roundNumber ? m : best), null);
};

/** "Đã dừng bước ở Bán kết (vòng 2/3)"; without a match name: "Đã dừng bước ở vòng 2/3". */
export const eliminatedLabel = (c: Pick<MyCompetition, "matches" | "reachedRound" | "totalRounds">) => {
  const m = lastLostMatch(c);
  const reached = c.reachedRound > 0 ? c.reachedRound : null;
  const round = reached == null ? null : c.totalRounds > 0 ? `vòng ${reached}/${c.totalRounds}` : `vòng ${reached}`;
  if (m?.roundName) return round ? `Đã dừng bước ở ${m.roundName} (${round})` : `Đã dừng bước ở ${m.roundName}`;
  return round ? `Đã dừng bước ở ${round}` : "Đã dừng bước";
};

/** "Thua 5–8 trước Bình" (the score only once the result is published), or the forfeit text. */
export const lastLossText = (m: MyMatch | null): string | null => {
  if (!m) return null;
  const forfeit = forfeitText(m);
  const vs = m.opponentName ? ` trước ${m.opponentName}` : "";
  if (forfeit) return `${forfeit}${vs}`;
  const published = m.hasResult ?? hasOfficialResult(String(m.status));
  const hasScore = m.myScore != null || m.opponentScore != null;
  if (published && hasScore) return `Thua ${m.myScore ?? "–"}–${m.opponentScore ?? "–"}${vs}`;
  return `Thua${vs}`;
};
