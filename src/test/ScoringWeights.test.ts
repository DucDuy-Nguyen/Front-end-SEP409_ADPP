import { describe, it, expect } from "vitest";
import {
  TOTAL_BP,
  applyPreset,
  canAdjust,
  canToggleLock,
  distribute,
  focusFactors,
  formatPercent,
  maxFor,
  parsePercentInput,
  presetMatches,
  setWeight,
  toggleLock,
  totalOf,
  SCORING_PRESETS,
  type WeightState,
} from "../pages/organizer/Competitions/tabs/scoringWeightsLogic";

const make = (bp: number[], locked: number[] = []): WeightState => {
  const order = bp.map((_, i) => i + 1);
  return {
    order,
    bp: Object.fromEntries(bp.map((v, i) => [i + 1, v])),
    locked: Object.fromEntries(locked.map((id) => [id, true])),
  };
};
const values = (s: WeightState) => s.order.map((id) => s.bp[id]);
const CODES = { 1: "LOGIC", 2: "EVIDENCE", 3: "RELEVANCE", 4: "STRUCTURE", 5: "PERSUASIVENESS" };

describe("distribute (largest remainder)", () => {
  it("splits 10000 over 3 equal criteria as 3334/3333/3333, the extra point to the smallest criteriaId", () => {
    expect(distribute(TOTAL_BP, [1, 2, 3], [1, 1, 1])).toEqual([3334, 3333, 3333]);
    expect(distribute(TOTAL_BP, [9, 4, 7], [1, 1, 1])).toEqual([3333, 3334, 3333]);
  });

  it("is exact with decimal factors and splits equally when every factor is 0", () => {
    const parts = distribute(TOTAL_BP, [1, 2, 3, 4, 5], [3, 2, 2, 1.5, 1.5]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(TOTAL_BP);
    expect(parts).toEqual([3000, 2000, 2000, 1500, 1500]);
    expect(distribute(900, [1, 2, 3], [0, 0, 0])).toEqual([300, 300, 300]);
  });
});

describe("setWeight", () => {
  it("keeps the total at exactly 10000 and every value ≥ 0, whatever is asked", () => {
    let s = make([2000, 2000, 2000, 2000, 2000]);
    const asks = [3000, 9999, 0, 10000, 4567, 1, 7777, 333];
    asks.forEach((v, i) => {
      s = setWeight(s, (i % 5) + 1, v);
      expect(totalOf(s)).toBe(TOTAL_BP);
      expect(values(s).every((x) => x >= 0 && Number.isInteger(x))).toBe(true);
    });
  });

  it("spreads the difference over the open criteria in proportion to what they hold", () => {
    const s = setWeight(make([4000, 3000, 2000, 1000]), 1, 6000);
    expect(values(s)).toEqual([6000, 2000, 1333, 667]);
  });

  it("never changes a locked criterion", () => {
    let s = make([2000, 2000, 2000, 2000, 2000], [2, 4]);
    s = setWeight(s, 1, 5000);
    s = setWeight(s, 3, 100);
    expect(s.bp[2]).toBe(2000);
    expect(s.bp[4]).toBe(2000);
    expect(totalOf(s)).toBe(TOTAL_BP);
  });

  it("clamps to 100% minus the locked ones", () => {
    const s0 = make([2000, 4000, 4000], [2]);
    expect(maxFor(s0, 1)).toBe(6000);
    const s = setWeight(s0, 1, 9000);
    expect(values(s)).toEqual([6000, 4000, 0]);
    expect(values(setWeight(s0, 1, -50))).toEqual([0, 4000, 6000]);
  });

  it("splits equally when the open others hold nothing", () => {
    const s = setWeight(make([10000, 0, 0]), 1, 4000);
    expect(values(s)).toEqual([4000, 3000, 3000]);
  });

  it("does nothing when no other open criterion can make up the difference, or for a locked one", () => {
    const s = make([5000, 3000, 2000], [2, 3]);
    expect(canAdjust(s, 1)).toBe(false);
    expect(setWeight(s, 1, 1000)).toBe(s);
    expect(setWeight(make([5000, 3000, 2000], [1]), 1, 1000).bp[1]).toBe(5000);
  });
});

describe("lock", () => {
  it("cannot lock when only one criterion would stay open; unlocking is always allowed", () => {
    const s = make([2500, 2500, 2500, 2500], [1, 2]);
    expect(canToggleLock(s, 3)).toBe(false);
    expect(toggleLock(s, 3)).toBe(s);
    expect(canToggleLock(s, 1)).toBe(true);
    expect(canToggleLock(make([5000, 5000]), 1)).toBe(false);
    expect(canToggleLock(make([3000, 3000, 4000]), 1)).toBe(true);
  });
});

describe("applyPreset", () => {
  it("keeps the locked criteria and splits the rest by the factors, total 10000", () => {
    const s = make([1000, 2000, 2000, 2000, 3000], [5]);
    const argument = SCORING_PRESETS.find((p) => p.id === "argument")!;
    const out = applyPreset(s, CODES, argument.factors);
    expect(out.bp[5]).toBe(3000);
    // 7000 over LOGIC 3, EVIDENCE 3, RELEVANCE 2, STRUCTURE 1
    expect(values(out)).toEqual([2333, 2333, 1556, 778, 3000]);
    expect(totalOf(out)).toBe(TOTAL_BP);
  });

  it("gives a code missing from the preset the factor 1, and recognises the preset now shown", () => {
    const s = make([0, 0, 0], []);
    const out = applyPreset(s, { 1: "LOGIC", 2: "EVIDENCE", 3: "NEW_ONE" }, { LOGIC: 2, EVIDENCE: 1 });
    expect(values(out)).toEqual([5000, 2500, 2500]);
    const codes = { 1: "LOGIC", 2: "EVIDENCE", 3: "NEW_ONE" };
    expect(presetMatches(applyPreset(s, codes, focusFactors("LOGIC")), codes, focusFactors("LOGIC"))).toBe(true);
    expect(presetMatches(make([3334, 3333, 3333]), codes, {})).toBe(true);
    expect(presetMatches(make([5000, 2500, 2500]), codes, {})).toBe(false);
  });
});

describe("format and parse", () => {
  it("shows whole and decimal percents the Vietnamese way and reads a comma or a dot", () => {
    expect(formatPercent(3000)).toBe("30%");
    expect(formatPercent(3334)).toBe("33,34%");
    expect(formatPercent(1750)).toBe("17,5%");
    expect(parsePercentInput("33,34")).toBe(3334);
    expect(parsePercentInput("12.5")).toBe(1250);
    expect(parsePercentInput("abc")).toBeNull();
  });
});
