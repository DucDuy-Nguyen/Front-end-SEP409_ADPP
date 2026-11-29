import type { Bracket, BracketEntrant } from "../../../types";
import { entrantKey, sortRounds } from "./bracketUtils";

/** One seat per first-round slot: seats 2k and 2k+1 are PRO and CON of match k+1. */
export type Seats = (BracketEntrant | null)[];

export type SeatBody = { teamId: number } | { userId: number } | null;

export const emptySeats = (size: number): Seats => Array.from({ length: size }, () => null);

export const keyOf = (e: BracketEntrant) => entrantKey(e) as string;

/** POST /api/competitions/{id}/bracket body: seats in order, empty seat = null. */
export const seatsToBody = (seats: Seats): { seats: SeatBody[] } => ({
  seats: seats.map((s) => (s ? (s.teamId != null ? { teamId: s.teamId } : { userId: s.userId as number }) : null)),
});

export const matchCount = (seats: Seats) => Math.floor(seats.length / 2);

/** Matches (1-based) whose two seats are both empty. */
export const emptyMatches = (seats: Seats) => {
  const out: number[] = [];
  for (let k = 0; k < matchCount(seats); k++) if (!seats[2 * k] && !seats[2 * k + 1]) out.push(k + 1);
  return out;
};

export const unplaced = (entrants: BracketEntrant[], seats: Seats) => {
  const seated = new Set(seats.filter(Boolean).map((s) => keyOf(s as BracketEntrant)));
  return entrants.filter((e) => !seated.has(keyOf(e)));
};

/** Everyone seated and no match without a person. */
export const canSave = (entrants: BracketEntrant[], seats: Seats) =>
  entrants.length >= 2 && unplaced(entrants, seats).length === 0 && emptyMatches(seats).length === 0;

const shuffle = <T,>(list: T[], rng: () => number) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * Shuffle and seat everyone: first the PRO seat of every match, then the CON seats.
 * With at least size/2 entrants, no match is left with both seats empty.
 */
export const randomSeats = (entrants: BracketEntrant[], size: number, rng: () => number = Math.random): Seats => {
  const seats = emptySeats(size);
  const order = [...Array.from({ length: matchCount(seats) }, (_, k) => 2 * k), ...Array.from({ length: matchCount(seats) }, (_, k) => 2 * k + 1)];
  shuffle(entrants, rng)
    .slice(0, size)
    .forEach((e, i) => {
      seats[order[i]] = e;
    });
  return seats;
};

/** Seats of a drawn bracket: round 1 match p gives seats 2(p-1) (PRO) and 2(p-1)+1 (CON). */
export const seatsFromBracket = (bracket: Bracket): Seats => {
  const seats = emptySeats(bracket.bracketSize);
  const first = sortRounds(bracket.rounds)[0];
  if (!first) return seats;
  const byKey = new Map(bracket.entrants.map((e) => [keyOf(e), e]));
  first.matches.forEach((m, i) => {
    const p = m.bracketPosition > 0 ? m.bracketPosition - 1 : i;
    ([
      [m.pro, 2 * p],
      [m.con, 2 * p + 1],
    ] as const).forEach(([slot, idx]) => {
      if (slot.kind === "Entrant" && slot.entrant && idx < seats.length) {
        seats[idx] = byKey.get(keyOf(slot.entrant)) ?? slot.entrant;
      }
    });
  });
  return seats;
};

// ── Draft in localStorage ─────────────────────────────────────
const draftKey = (competitionId: number) => `adpp_bracket_draft_${competitionId}`;

interface Draft {
  /** The entrant list the draft was made for. */
  entrants: string[];
  seats: (string | null)[];
}

const sortedKeys = (entrants: BracketEntrant[]) => entrants.map(keyOf).sort();

export const saveDraft = (competitionId: number, entrants: BracketEntrant[], seats: Seats) => {
  try {
    const draft: Draft = { entrants: sortedKeys(entrants), seats: seats.map((s) => (s ? keyOf(s) : null)) };
    localStorage.setItem(draftKey(competitionId), JSON.stringify(draft));
  } catch {
    // Storage full or blocked: the draft is only a convenience
  }
};

export const clearDraft = (competitionId: number) => {
  try {
    localStorage.removeItem(draftKey(competitionId));
  } catch {
    // ignore
  }
};

/** The saved seats, only if they were made for exactly this entrant list and size; otherwise the draft is dropped. */
export const loadDraft = (competitionId: number, entrants: BracketEntrant[], size: number): Seats | null => {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(draftKey(competitionId));
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw) as Draft;
    const now = sortedKeys(entrants);
    const same = Array.isArray(draft.entrants) && draft.entrants.length === now.length && draft.entrants.every((k, i) => k === now[i]);
    if (!same || !Array.isArray(draft.seats) || draft.seats.length !== size) throw new Error("stale");
    const byKey = new Map(entrants.map((e) => [keyOf(e), e]));
    const seen = new Set<string>();
    return draft.seats.map((k) => {
      if (k == null) return null;
      const e = byKey.get(k);
      if (!e || seen.has(k)) throw new Error("stale");
      seen.add(k);
      return e;
    });
  } catch {
    clearDraft(competitionId);
    return null;
  }
};
