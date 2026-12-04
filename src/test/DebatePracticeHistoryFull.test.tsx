import { describe, it, expect } from "vitest";
import {
  groupAiPracticeHistory,
  resolveSessionLifecycleStatus,
} from "../utils/debateTopicHistory";
import type { DebateHistoryItemDto } from "../types";

const makeSession = (
  id: number,
  overrides: Partial<DebateHistoryItemDto> = {}
): DebateHistoryItemDto => ({
  sessionId: id,
  title: "Học trực tuyến có thể thay thế hoàn toàn lớp học truyền thống",
  topic: "Học trực tuyến có thể thay thế hoàn toàn lớp học truyền thống",
  debateType: 1,
  status: 3,
  userSide: 1,
  createdAt: `2026-12-04T10:${String(id % 60).padStart(2, "0")}:00Z`,
  startedAt: `2026-12-04T10:${String(id % 60).padStart(2, "0")}:10Z`,
  ...overrides,
});

describe("AI Debate Practice History lifecycle & grouping", () => {
  it("resolves all 6 lifecycle statuses accurately", () => {
    expect(resolveSessionLifecycleStatus(makeSession(1, { status: 1 })).label).toBe("Đang chuẩn bị");
    expect(resolveSessionLifecycleStatus(makeSession(2, { status: 2, isPreparing: true })).label).toBe("Đang chuẩn bị");
    expect(resolveSessionLifecycleStatus(makeSession(3, { status: 2, isPreparing: false })).label).toBe("Đang tranh biện");
    expect(resolveSessionLifecycleStatus(makeSession(4, { status: 3, hasEvaluation: false })).label).toBe("Đang chấm điểm");
    expect(resolveSessionLifecycleStatus(makeSession(5, { status: 3, hasEvaluation: true })).label).toBe("Hoàn thành");
    expect(resolveSessionLifecycleStatus(makeSession(6, { status: 4 })).label).toBe("Đã hủy");
    expect(resolveSessionLifecycleStatus(makeSession(7, { status: 5 })).label).toBe("Hết hạn");
  });

  it("includes InProgress, Evaluating, Completed, and Cancelled AI sessions and supports filters", () => {
    const history: DebateHistoryItemDto[] = [
      makeSession(110, { status: 2, isPreparing: false }),
      makeSession(109, { status: 4, hasEvaluation: false }),
      makeSession(108, { status: 3, hasEvaluation: true }),
      makeSession(107, { status: 3, hasEvaluation: false }),
      makeSession(106, { debateType: 2, status: 3 }), // P2P ignored in AI practice history
    ];

    const all = groupAiPracticeHistory(history, "all");
    expect(all).toHaveLength(1);
    expect(all[0].sessions.map((s) => s.sessionId)).toEqual([110, 109, 108, 107]);

    const active = groupAiPracticeHistory(history, "active");
    expect(active[0].sessions.map((s) => s.sessionId)).toEqual([110, 107]);

    const completed = groupAiPracticeHistory(history, "completed");
    expect(completed[0].sessions.map((s) => s.sessionId)).toEqual([108]);

    const cancelled = groupAiPracticeHistory(history, "cancelled");
    expect(cancelled[0].sessions.map((s) => s.sessionId)).toEqual([109]);
  });
});
