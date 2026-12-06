import { describe, expect, it } from "vitest";
import type { ArgumentDetailDto } from "../types";
import { buildSideDeliverySummary } from "../utils/deliverySummary";

const arg = (id: number, side: unknown, wpm: number): ArgumentDetailDto =>
  ({
    argumentId: id,
    turnOrder: 1,
    stage: 1,
    side,
    userId: id,
    speakerName: `U${id}`,
    isAI: false,
    content: "x",
    submittedAt: new Date().toISOString(),
    deliveryAnalytics: { wpm, pace_score: 100, eye_contact_rate: 80, composure_score: 70, overall_demeanor_score: 75 },
  }) as unknown as ArgumentDetailDto;

describe("buildSideDeliverySummary", () => {
  it("groups turns when the Backend serializes the side as a number (1 = PRO, 2 = CON)", () => {
    const args = [arg(1, 1, 120), arg(2, 2, 140), arg(3, 1, 130)];
    expect(buildSideDeliverySummary(args, "PRO")?.turns).toHaveLength(2);
    expect(buildSideDeliverySummary(args, "CON")?.avgWpm).toBe(140);
  });

  it("still groups string sides", () => {
    const args = [arg(1, "PRO", 120), arg(2, "Con", 100)];
    expect(buildSideDeliverySummary(args, "PRO")?.turns).toHaveLength(1);
    expect(buildSideDeliverySummary(args, "CON")?.turns).toHaveLength(1);
  });
});

