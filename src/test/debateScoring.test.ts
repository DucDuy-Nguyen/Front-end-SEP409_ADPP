import { describe, it, expect, vi } from "vitest";
import { buildDebateResult, criterionLabel, normalizeCriteria } from "../utils/debateScoring";
import type { ArgumentEvaluationResult, RoundEvaluationResult, SessionEvaluationResult } from "../types";

const round = (
  stage: RoundEvaluationResult["stage"],
  round_score: number,
  criteria: RoundEvaluationResult["criteria"]
): RoundEvaluationResult => ({
  stage,
  round_score,
  criteria,
  consistency_note: "",
  strengths: [],
  weaknesses: [],
  suggestions: [],
});

describe("normalizeCriteria", () => {
  it("maps English and Vietnamese names to stable keys and scales 0-5 to 0-100", () => {
    const result = normalizeCriteria([
      [
        { name: "Logic & Cấu trúc", score: 4, reasoning: "ok" },
        { name: "Evidence", score: 2.5, reasoning: "" },
        { name: "Tính thuyết phục", score: 5, reasoning: "" },
      ],
    ]);
    const byKey = Object.fromEntries(result.map((c) => [c.key, c]));
    expect(byKey.logic.percent).toBe(80);
    expect(byKey.evidence.percent).toBe(50);
    expect(byKey.persuasiveness.percent).toBe(100);
    expect(byKey.logic.label).toBe("Lập luận");
  });

  it("leaves missing criteria as null instead of inventing a value", () => {
    const result = normalizeCriteria([[{ name: "Logic", score: 3, reasoning: "" }]]);
    const missing = result.filter((c) => c.key !== "logic");
    expect(missing.length).toBe(4);
    expect(missing.every((c) => c.score === null && c.percent === null)).toBe(true);
  });

  it("averages a criterion across rounds and uses an explicit key when provided", () => {
    const result = normalizeCriteria([
      [{ key: "relevance", name: "x", score: 2, reasoning: "" }],
      [{ name: "Tính liên quan", score: 4, reasoning: "" }],
    ]);
    expect(result.find((c) => c.key === "relevance")?.score).toBe(3);
  });

  it("clamps out-of-range scores and reports them", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = normalizeCriteria([[{ name: "Logic", score: 8, reasoning: "" }]]);
    expect(result.find((c) => c.key === "logic")?.percent).toBe(100);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("buildDebateResult", () => {
  const rounds = [
    round("opening", 6, [
      { name: "Logic", score: 4, reasoning: "" },
      { name: "Evidence", score: 2, reasoning: "" },
    ]),
    round("closing", 8, [
      { name: "Logic", score: 2, reasoning: "" },
      { name: "Evidence", score: 4, reasoning: "" },
    ]),
  ];
  const lastTurn: ArgumentEvaluationResult = {
    overall_score: 9,
    overall_reasoning: "",
    criteria: [{ name: "Logic", score: 1, reasoning: "" }],
    strengths: [],
    weaknesses: [],
    suggestions: [],
  };

  it("overall = the session's holistic overall_score (0-10 → /100), NOT the average of the criteria", () => {
    const session: SessionEvaluationResult = {
      overall_score: 7,
      stage_breakdown: { opening: 6, closing: 8 },
      progress_trend: "up",
    };
    const result = buildDebateResult({
      sessionId: "s",
      topicTitle: "t",
      sessionResult: session,
      roundResults: rounds,
      lastTurnEvaluation: lastTurn,
    });
    expect(result?.overallScore).toBe(70);
    // criteria (avg 3/5 = 60) are still shown per criterion but do not drive the overall score
    expect(result?.criteria.find((c) => c.key === "logic")?.percent).toBe(60);
    // stage scores are kept as trend information
    expect(result?.stageBreakdown?.map((s) => s.label)).toEqual(["Mở đầu", "Kết luận"]);
  });

  it("lists a skipped stage without a score, in stage order, even if the evaluator returned one", () => {
    const result = buildDebateResult({
      sessionId: "s",
      topicTitle: "t",
      sessionResult: {
        overall_score: 7,
        stage_breakdown: { opening: 6, rebuttal: 0, closing: 8 },
        progress_trend: "",
      },
      roundResults: [],
      lastTurnEvaluation: null,
      skippedStages: ["rebuttal"],
    });

    expect(result?.stageBreakdown?.map((s) => [s.label, s.score])).toEqual([
      ["Mở đầu", 6],
      ["Phản biện", null],
      ["Kết luận", 8],
    ]);
  });

  it("without a session result, uses the average of the rounds' round_score", () => {
    const result = buildDebateResult({
      sessionId: "s",
      topicTitle: "t",
      sessionResult: null,
      roundResults: [round("opening", 5, []), round("closing", 8, [])],
      lastTurnEvaluation: lastTurn,
    });
    expect(result?.overallScore).toBe(65); // (5 + 8) / 2 = 6.5
  });

  it("without session and rounds, falls back to the last turn's overall_score", () => {
    const result = buildDebateResult({
      sessionId: "s",
      topicTitle: "t",
      sessionResult: null,
      roundResults: [],
      lastTurnEvaluation: lastTurn,
    });
    expect(result?.overallScore).toBe(90);
  });

  it("returns null when no source has an overall score", () => {
    expect(
      buildDebateResult({
        sessionId: "s",
        topicTitle: "t",
        sessionResult: null,
        roundResults: [],
        lastTurnEvaluation: null,
      })
    ).toBeNull();
  });
});

describe("criterion labels: one table (CRITERION_LABELS), case insensitive", () => {
  it("maps every evaluator name to its Vietnamese label, an unknown name stays as it is", () => {
    expect(criterionLabel("Logic")).toBe("Lập luận");
    expect(criterionLabel("EVIDENCE")).toBe("Dẫn chứng");
    expect(criterionLabel("relevance")).toBe("Tính liên quan");
    expect(criterionLabel("Structure")).toBe("Cấu trúc");
    expect(criterionLabel("persuasiveness")).toBe("Tính thuyết phục");
    expect(criterionLabel("Sáng tạo")).toBe("Sáng tạo");
  });
});

describe("criteria over the whole debate: the Backend's summary and each round, never a round's reasoning on the average", () => {
  const rounds = [
    round("closing", 7, [{ name: "Logic", score: 4, reasoning: "Kết luận gọn." }]),
    round("opening", 6, [
      { name: "Logic", score: 3, reasoning: "Mở đầu rõ." },
      { name: "Evidence", score: 2, reasoning: "Thiếu nguồn." },
    ]),
    round("rebuttal", 5, [
      { name: "Logic", score: 1, reasoning: "Bỏ sót phản biện." },
      { name: "Evidence", score: 4, reasoning: "Có số liệu." },
    ]),
  ];
  const session: SessionEvaluationResult = { overall_score: 6, stage_breakdown: {}, progress_trend: "" };
  const build = (criteriaSummary?: Array<{ name: string; score: number; note: string }>) =>
    buildDebateResult({ sessionId: "1", topicTitle: "t", sessionResult: session, roundResults: rounds, lastTurnEvaluation: null, criteriaSummary })!;

  it("prefers the summary's score and note; the rounds come in round order with their own score and reasoning", () => {
    const logic = build([{ name: "Logic", score: 2.7, note: "Lập luận chưa đều giữa các vòng." }]).criteria.find((c) => c.key === "logic")!;
    expect(logic.score).toBe(2.7);
    expect(logic.percent).toBe(54);
    expect(logic.note).toBe("Lập luận chưa đều giữa các vòng.");
    expect(logic.reasoning).toBe(""); // the average never carries one round's reasoning
    expect(logic.rounds).toEqual([
      { stage: "opening", label: "Mở đầu", score: 3, maxScore: 5, reasoning: "Mở đầu rõ." },
      { stage: "rebuttal", label: "Phản biện", score: 1, maxScore: 5, reasoning: "Bỏ sót phản biện." },
      { stage: "closing", label: "Kết luận", score: 4, maxScore: 5, reasoning: "Kết luận gọn." },
    ]);
  });

  it("a criterion missing from the summary (older session, or left out): no note, the FE average, the rounds", () => {
    const evidence = build([{ name: "Logic", score: 2.7, note: "x" }]).criteria.find((c) => c.key === "evidence")!;
    expect(evidence.note).toBeNull();
    expect(evidence.score).toBe(3);
    expect(evidence.reasoning).toBe("");
    expect(evidence.rounds?.map((r) => r.label)).toEqual(["Mở đầu", "Phản biện"]);
    // An empty summary: every criterion lists its rounds
    expect(build([]).criteria.every((c) => c.note === null)).toBe(true);
  });

  it("several lists: no reasoning is kept; one list (a round, a turn): its reasoning stays", () => {
    const merged = normalizeCriteria([
      [{ name: "Logic", score: 2, reasoning: "Vòng 1" }],
      [{ name: "Logic", score: 4, reasoning: "Vòng 2" }],
    ]);
    expect(merged[0]).toMatchObject({ key: "logic", score: 3, reasoning: "" });
    expect(normalizeCriteria([[{ name: "Logic", score: 4, reasoning: "Một vòng" }]])[0].reasoning).toBe("Một vòng");
  });
});

describe("criteria summary without per-round lists (session-level criteria)", () => {
  it("the summary's note replaces the session reasoning next to the average", () => {
    const c = buildDebateResult({
      sessionId: "1",
      topicTitle: "t",
      sessionResult: {
        overall_score: 6,
        stage_breakdown: {},
        progress_trend: "",
        criteria: [{ name: "Logic", score: 3, reasoning: "Một nhận xét" }],
      },
      roundResults: [],
      lastTurnEvaluation: null,
      criteriaSummary: [{ name: "Logic", score: 3.4, note: "Tóm tắt của BE" }],
    })!.criteria.find((x) => x.key === "logic")!;
    expect(c).toMatchObject({ score: 3.4, note: "Tóm tắt của BE", reasoning: "", rounds: [] });
  });
});
