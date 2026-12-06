/**
 * Weights of the AI scoring criteria of a competition, in basis points (percent × 100, 0..10000) so the total is
 * exactly 100% with no floating point error (33.33 + 33.33 + 33.34). Pure functions: the tab and the tests use them.
 */

export const TOTAL_BP = 10000;
export const SLIDER_STEP_BP = 100;

export interface WeightState {
  /** criteriaId in display order. */
  order: number[];
  bp: Record<number, number>;
  locked: Record<number, boolean>;
}

export const toBp = (percent: number): number => Math.round(percent * 100);
export const fromBp = (bp: number): number => bp / 100;

/** "30%", "33,34%" (Vietnamese decimal comma). */
export const formatPercent = (bp: number): string =>
  `${bp % 100 === 0 ? String(bp / 100) : (bp / 100).toFixed(2).replace(/0$/, "").replace(".", ",")}%`;

/** "30", "33,5", "12,25", or null when the text is not a number. Accepts a comma or a dot; at most 2 decimals are kept. */
export const parsePercentInput = (text: string): number | null => {
  const clean = text.trim().replace("%", "").replace(",", ".");
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? toBp(value) : null;
};

const sumOf = (values: number[]) => values.reduce((a, b) => a + b, 0);

/**
 * Splits `total` (whole bp) over `ids` by `factors`, largest remainder method: the parts are whole and add up to
 * `total` exactly. Equal remainders go to the smaller criteriaId first. All factors 0 → equal split.
 * Factors may have decimals (1.5): they are scaled to whole numbers so every remainder is exact.
 */
export const distribute = (total: number, ids: number[], factors: number[]): number[] => {
  if (ids.length === 0) return [];
  let weights = factors.map((f) => Math.max(0, Math.round(f * 100)));
  if (sumOf(weights) === 0) weights = ids.map(() => 1);
  const sum = sumOf(weights);
  const parts = weights.map((w) => Math.floor((total * w) / sum));
  const remainders = weights.map((w) => (total * w) % sum);
  let left = total - sumOf(parts);
  const byRemainder = ids
    .map((id, i) => ({ id, i }))
    .sort((a, b) => remainders[b.i] - remainders[a.i] || a.id - b.id);
  for (const { i } of byRemainder) {
    if (left <= 0) break;
    parts[i] += 1;
    left -= 1;
  }
  return parts;
};

/** Sum of the locked criteria, without `exceptId`. */
export const lockedSum = (state: WeightState, exceptId?: number): number =>
  sumOf(state.order.filter((id) => id !== exceptId && state.locked[id]).map((id) => state.bp[id] ?? 0));

/** The open criteria that would absorb a change of `id`. */
export const freeOthers = (state: WeightState, id: number): number[] => state.order.filter((x) => x !== id && !state.locked[x]);

/** The most `id` can take: 100% minus what the others hold locked. */
export const maxFor = (state: WeightState, id: number): number => TOTAL_BP - lockedSum(state, id);

/** A slider can move when it is open and at least one other open criterion can make up the difference. */
export const canAdjust = (state: WeightState, id: number): boolean => !state.locked[id] && freeOthers(state, id).length > 0;

/**
 * Sets `id` to `newBp` (clamped to 0..100% minus the locked ones) and spreads the rest over the other open criteria
 * in proportion to what they hold (equally when they hold nothing). Locked criteria never change; the total stays 10000.
 * Returns the same state when `id` cannot move.
 */
export const setWeight = (state: WeightState, id: number, newBp: number): WeightState => {
  if (!canAdjust(state, id)) return state;
  const free = freeOthers(state, id);
  const max = maxFor(state, id);
  const value = Math.min(max, Math.max(0, Math.round(Number.isFinite(newBp) ? newBp : 0)));
  const parts = distribute(
    max - value,
    free,
    free.map((x) => state.bp[x] ?? 0)
  );
  const bp = { ...state.bp, [id]: value };
  free.forEach((x, i) => {
    bp[x] = parts[i];
  });
  return { ...state, bp };
};

/** Locking `id` must leave at least two open criteria (one alone could not make up for anything). Unlocking is always allowed. */
export const canToggleLock = (state: WeightState, id: number): boolean => {
  if (state.locked[id]) return true;
  return state.order.filter((x) => x !== id && !state.locked[x]).length >= 2;
};

export const toggleLock = (state: WeightState, id: number): WeightState =>
  canToggleLock(state, id) ? { ...state, locked: { ...state.locked, [id]: !state.locked[id] } } : state;

/** Relative factors by criterionCode; a code that is not listed counts 1. */
export type PresetFactors = Record<string, number>;

/** Locked criteria stay; 100% minus them is split over the open ones by the preset's factors. */
export const applyPreset = (state: WeightState, codes: Record<number, string>, factors: PresetFactors): WeightState => {
  const open = state.order.filter((id) => !state.locked[id]);
  if (open.length === 0) return state;
  const parts = distribute(
    TOTAL_BP - lockedSum(state),
    open,
    open.map((id) => factors[codes[id]] ?? 1)
  );
  const bp = { ...state.bp };
  open.forEach((id, i) => {
    bp[id] = parts[i];
  });
  return { ...state, bp };
};

/** The preset gives what is shown now, compared in whole percent. */
export const presetMatches = (state: WeightState, codes: Record<number, string>, factors: PresetFactors): boolean => {
  const applied = applyPreset(state, codes, factors);
  return state.order.every((id) => Math.round((applied.bp[id] ?? 0) / 100) === Math.round((state.bp[id] ?? 0) / 100));
};

export const sameWeights = (a: Record<number, number>, b: Record<number, number>, order: number[]): boolean =>
  order.every((id) => (a[id] ?? 0) === (b[id] ?? 0));

export const totalOf = (state: WeightState): number => sumOf(state.order.map((id) => state.bp[id] ?? 0));

export interface ScoringPreset {
  id: string;
  label: string;
  factors: PresetFactors;
}

export const SCORING_PRESETS: ScoringPreset[] = [
  { id: "balanced", label: "Cân bằng", factors: {} },
  {
    id: "argument",
    label: "Ưu tiên lập luận",
    factors: { LOGIC: 3, EVIDENCE: 3, RELEVANCE: 2, STRUCTURE: 1, PERSUASIVENESS: 1 },
  },
  {
    id: "persuasion",
    label: "Ưu tiên thuyết phục",
    factors: { PERSUASIVENESS: 3, LOGIC: 2, EVIDENCE: 2, RELEVANCE: 1.5, STRUCTURE: 1.5 },
  },
  {
    id: "relevance-structure",
    label: "Ưu tiên bám đề & bố cục",
    factors: { RELEVANCE: 3, STRUCTURE: 3, LOGIC: 2, EVIDENCE: 1, PERSUASIVENESS: 1 },
  },
];

/** "Ưu tiên một tiêu chí…": that criterion 4, the others 1. */
export const focusFactors = (code: string): PresetFactors => ({ [code]: 4 });
