import type { BracketEntrant, BracketMatch, BracketRound, BracketSlot } from "../../../types";

/** Sizes of the desktop tree, in px. Kept in one place: positions and connectors both use them. */
export const LAYOUT = {
  colWidth: 312,
  colGap: 56,
  /** Two slot rows and the divider. */
  cardHeight: 105,
  /** Organizer controls under a card. */
  footerHeight: 48,
  rowGap: 24,
};

/** Vietnamese name from how many matches the round has. */
export const roundLabel = (round: Pick<BracketRound, "roundNumber" | "matches">) => {
  const n = round.matches.length;
  if (n === 1) return "Chung kết";
  if (n === 2) return "Bán kết";
  if (n === 4) return "Tứ kết";
  return `Vòng ${round.roundNumber}`;
};

/** One id per person or team, to follow them through the rounds. */
export const entrantKey = (e?: BracketEntrant | null) => {
  if (!e) return null;
  if (e.teamId != null) return `t:${e.teamId}`;
  if (e.userId != null) return `u:${e.userId}`;
  return `n:${e.displayName}`;
};

export const slotKey = (s: BracketSlot) => (s.kind === "Entrant" ? entrantKey(s.entrant) : null);

export const matchHas = (m: BracketMatch, key: string | null) => key != null && (slotKey(m.pro) === key || slotKey(m.con) === key);

/** Position of a match in its round, 0-based (falls back to list order). */
export const indexOf = (m: BracketMatch, fallback: number) => (m.bracketPosition > 0 ? m.bracketPosition - 1 : fallback);

/** Rounds in order, each with its matches sorted by bracket position. */
export const sortRounds = (rounds: BracketRound[]) =>
  [...rounds]
    .sort((a, b) => a.roundNumber - b.roundNumber)
    .map((r) => ({ ...r, matches: [...r.matches].sort((a, b) => a.bracketPosition - b.bracketPosition) }));

/** Height of one card slot in the tree (card, optional footer, gap). footer: true = the default organizer footer, or its height in px. */
export const unitHeight = (footer: boolean | number) =>
  LAYOUT.cardHeight + (footer === true ? LAYOUT.footerHeight : typeof footer === "number" ? footer : 0) + LAYOUT.rowGap;

/** How many first-round slots the tree needs. */
export const leafCount = (rounds: BracketRound[]) =>
  Math.max(1, ...rounds.map((r, ri) => Math.max(r.matches.length, ...r.matches.map((m, i) => indexOf(m, i) + 1)) * 2 ** ri));

/** Top of match i of round ri: centred between its two sources in the round before. */
export const matchTop = (ri: number, i: number, unit: number) => i * 2 ** ri * unit + ((2 ** ri - 1) * unit) / 2;

export const columnX = (ri: number) => ri * (LAYOUT.colWidth + LAYOUT.colGap);

export interface Connector {
  id: string;
  d: string;
  fromMatch: BracketMatch;
  toMatch: BracketMatch;
}

/** Lines from matches 2p-1 and 2p of round r to match p of round r+1. */
export const buildConnectors = (rounds: BracketRound[], unit: number): Connector[] => {
  const out: Connector[] = [];
  const mid = LAYOUT.cardHeight / 2;
  for (let ri = 0; ri < rounds.length - 1; ri++) {
    const byIndex = new Map(rounds[ri].matches.map((m, i) => [indexOf(m, i), m]));
    rounds[ri + 1].matches.forEach((target, ti) => {
      const t = indexOf(target, ti);
      const y2 = matchTop(ri + 1, t, unit) + mid;
      const x1 = columnX(ri) + LAYOUT.colWidth;
      const x2 = columnX(ri + 1);
      const xm = (x1 + x2) / 2;
      for (const s of [2 * t, 2 * t + 1]) {
        const src = byIndex.get(s);
        if (!src) continue;
        const y1 = matchTop(ri, s, unit) + mid;
        out.push({ id: `${ri}-${s}-${t}`, d: `M ${x1} ${y1} H ${xm} V ${y2} H ${x2}`, fromMatch: src, toMatch: target });
      }
    });
  }
  return out;
};

export const initials = (name?: string | null) => (name || "?").trim().charAt(0).toUpperCase() || "?";
