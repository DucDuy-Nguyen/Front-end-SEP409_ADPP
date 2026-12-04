import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DebateRoom from "../pages/debater/DebatePractice/DebateRoom";
import { debateHubService } from "../services/debateHub";
import paymentApi from "../api/paymentApi";
import { getAiHintErrorCode } from "../utils/aiHintErrors";

window.HTMLElement.prototype.scrollIntoView = vi.fn();

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 2, id: 2, fullName: "Bình", role: "Debater" }, role: "Debater", isAuthenticated: true }),
}));

const api = vi.hoisted(() => ({
  getSessionDetails: vi.fn(),
  getTranscript: vi.fn(),
  getPendingSwapRequests: vi.fn(),
  submitArgument: vi.fn(),
  startDebateSession: vi.fn(),
  getCompetitionMatch: vi.fn(),
}));
vi.mock("../api", () => ({
  aiApi: {
    createOpponentSession: vi.fn(),
    getOpponentCasePlan: vi.fn(),
    generateOpponentTurn: vi.fn(),
    evaluateSpeechArgument: vi.fn().mockResolvedValue(null),
    evaluateDebateRound: vi.fn(),
    evaluateDebateSession: vi.fn(),
  },
  debateApi: api,
}));
vi.mock("../api/debateApi", () => ({ default: api }));
vi.mock("../api/competitionApi", () => ({ default: { checkInMatch: vi.fn() } }));
vi.mock("../api/paymentApi", () => ({
  default: {
    requestArgumentHint: vi.fn(),
    getMyWallet: vi.fn().mockResolvedValue({ success: true, data: { balance: 0 } }),
  },
}));

const hint = vi.mocked(paymentApi.requestArgumentHint);
const ok = <T,>(data: T) => ({ success: true, message: "", data });
const utc = (ms: number) => new Date(ms).toISOString().replace("Z", "");

/** A P2P 1v1 room in the given round (2 = Phản biện), my turn (I am CON). */
const session = (stage: number, over: Record<string, unknown> = {}) => ({
  sessionId: 42,
  title: "Phòng 1v1",
  topic: "Mạng xã hội có hại hơn lợi?",
  debateType: 2,
  currentStage: stage,
  currentTurnSide: 2,
  status: 2,
  isPreparing: false,
  preparationEndsAt: utc(Date.now() - 5_000),
  totalRounds: 3,
  createdByUserId: 1,
  createdAt: utc(Date.now() - 600_000),
  serverTime: utc(Date.now()),
  currentTurn: { turnId: 3, stage, side: 2, turnOrder: 1, roundLabel: stage === 2 ? "Phản biện" : "Mở đầu", timeLimitSeconds: 180, status: "Active", startedAt: utc(Date.now() - 5_000) },
  participants: [
    { participantId: 1, userId: 1, speakerName: "An", isAI: false, side: 1 },
    { participantId: 2, userId: 2, speakerName: "Bình", isAI: false, side: 2 },
  ],
  ...over,
});

const renderRoom = async (url = "/debater/debate/42") => {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/debater/debate/:sessionId" element={<DebateRoom />} />
      </Routes>
    </MemoryRouter>
  );
  await act(async () => {});
  await act(async () => {});
};

const flush = async () => {
  await act(async () => {});
  await act(async () => {});
};

beforeEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  Object.values(api).forEach((f) => f.mockReset());
  api.getPendingSwapRequests.mockResolvedValue(ok([]));
  api.getCompetitionMatch.mockResolvedValue(ok(null));
  api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [] }));
  vi.spyOn(debateHubService, "connect").mockImplementation(async () => {});
  vi.spyOn(debateHubService, "disconnect").mockImplementation(async () => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("free AI Hint (Rebuttal only)", () => {
  it("reads the BE code from an answer or from an axios rejection", () => {
    expect(getAiHintErrorCode({ success: false, code: "AI_HINT_FAILED" })).toBe("AI_HINT_FAILED");
    expect(getAiHintErrorCode({ status: 409, errors: { code: "AI_HINT_IN_PROGRESS" } })).toBe("AI_HINT_IN_PROGRESS");
    expect(getAiHintErrorCode(new Error("Network"))).toBeNull();
  });

  it("a reload in Round 2 with an empty sessionStorage still asks; alreadyProcessed shows the same hint", async () => {
    hint.mockResolvedValue(ok({ creditsCharged: 0, remainingBalance: 0, hint: "Bác bỏ giả định về thời gian dùng mạng.", alreadyProcessed: true }) as never);
    api.getSessionDetails.mockResolvedValue(ok(session(2)));
    await renderRoom();
    await flush();

    expect(hint).toHaveBeenCalledTimes(1);
    expect(hint.mock.calls[0][0]).toMatchObject({ sessionId: 42, roundNumber: 2 });
    expect(await screen.findByText("Gợi ý phản biện (AI Hint — Miễn phí)")).toBeInTheDocument();
    expect(screen.getByText(/Bác bỏ giả định về thời gian dùng mạng/)).toBeInTheDocument();
    expect(screen.queryByTestId("free-hint-status")).not.toBeInTheDocument();
  });

  it("AI_HINT_FAILED: 'Chưa tạo được gợi ý.' with 'Thử lại', which asks again with another requestId (never by itself)", async () => {
    hint.mockResolvedValueOnce({ success: false, message: "AI lỗi", code: "AI_HINT_FAILED", data: null } as never);
    api.getSessionDetails.mockResolvedValue(ok(session(2)));
    await renderRoom();
    await flush();

    const card = await screen.findByTestId("free-hint-status");
    expect(card).toHaveAttribute("data-status", "failed");
    expect(within(card).getByText("Chưa tạo được gợi ý.")).toBeInTheDocument();
    expect(card.querySelector("[aria-live=polite]")).not.toBeNull();
    expect(hint).toHaveBeenCalledTimes(1);

    hint.mockResolvedValueOnce(ok({ creditsCharged: 0, remainingBalance: 0, hint: "Gợi ý mới" }) as never);
    fireEvent.click(within(card).getByRole("button", { name: "Thử lại" }));
    await flush();
    expect(hint).toHaveBeenCalledTimes(2);
    expect(hint.mock.calls[1][0].requestId).not.toBe(hint.mock.calls[0][0].requestId);
    expect(await screen.findByText("Gợi ý mới")).toBeInTheDocument();
  });

  it("AI_HINT_IN_PROGRESS (axios 409): 'Đang tạo gợi ý…', asks again every 5 s and stops after 6 retries", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    hint.mockRejectedValue({ status: 409, statusCode: 409, success: false, message: "Đang tạo", code: "AI_HINT_IN_PROGRESS" });
    api.getSessionDetails.mockResolvedValue(ok(session(2)));
    await renderRoom();
    await flush();

    expect(hint).toHaveBeenCalledTimes(1);
    const card = screen.getByTestId("free-hint-status");
    expect(card).toHaveAttribute("data-status", "retrying");
    expect(card).toHaveTextContent("Đang tạo gợi ý…");

    for (let i = 0; i < 6; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5_000);
      });
    }
    expect(hint).toHaveBeenCalledTimes(7); // the first call + 6 retries

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(hint).toHaveBeenCalledTimes(7);
    expect(screen.getByTestId("free-hint-status")).toHaveAttribute("data-status", "failed");
  });

  it("leaving the room during a 409 retry: the pending retry never fires", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    hint.mockRejectedValue({ status: 409, code: "AI_HINT_IN_PROGRESS" });
    api.getSessionDetails.mockResolvedValue(ok(session(2)));
    const { unmount } = render(
      <MemoryRouter initialEntries={["/debater/debate/42"]}>
        <Routes>
          <Route path="/debater/debate/:sessionId" element={<DebateRoom />} />
        </Routes>
      </MemoryRouter>
    );
    await flush();
    await flush();
    expect(hint).toHaveBeenCalledTimes(1);
    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(hint).toHaveBeenCalledTimes(1);
  });

  it("a cached hint on screen: no loading card while the call confirms it", async () => {
    sessionStorage.setItem("adpp_ai_hint_42", "Gợi ý đã lưu");
    hint.mockReturnValue(new Promise(() => {}) as never);
    api.getSessionDetails.mockResolvedValue(ok(session(2)));
    await renderRoom();
    await flush();
    expect(hint).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Gợi ý đã lưu")).toBeInTheDocument();
    expect(screen.queryByTestId("free-hint-status")).not.toBeInTheDocument();
  });

  it("AI_HINT_REBUTTAL_ONLY: nothing is shown", async () => {
    hint.mockResolvedValue({ success: false, message: "Chỉ ở vòng Phản biện", code: "AI_HINT_REBUTTAL_ONLY", data: null } as never);
    api.getSessionDetails.mockResolvedValue(ok(session(2)));
    await renderRoom();
    await flush();
    expect(hint).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("free-hint-status")).not.toBeInTheDocument();
    expect(screen.queryByText("Chưa tạo được gợi ý.")).not.toBeInTheDocument();
  });

  it.each([1, 3])("never in Round %i", async (stage) => {
    api.getSessionDetails.mockResolvedValue(ok(session(stage)));
    await renderRoom();
    await flush();
    expect(hint).not.toHaveBeenCalled();
  });

  it("Round 1: shows the notice that suggestions will appear in Round 2 (and no AI Coaching analysis button)", async () => {
    api.getSessionDetails.mockResolvedValue(ok(session(1)));
    await renderRoom();
    await flush();

    fireEvent.click(screen.getByLabelText("Gợi ý phản biện (AI Hints)"));
    expect(screen.getByText("Gợi ý phản biện sẽ mở ở Vòng 2")).toBeInTheDocument();
    expect(screen.queryByText(/Yêu cầu phân tích AI/i)).not.toBeInTheDocument();
    expect(hint).not.toHaveBeenCalled();
  });

  it("Round 3: keeps the Round 2 hint on screen without making any new request", async () => {
    sessionStorage.setItem("adpp_ai_hint_42", "Gợi ý phản biện từ Vòng 2");
    api.getSessionDetails.mockResolvedValue(ok(session(3)));
    await renderRoom();
    await flush();

    fireEvent.click(screen.getByLabelText("Gợi ý phản biện (AI Hints)"));
    expect(screen.getByText("Gợi ý phản biện (AI Hint — Miễn phí)")).toBeInTheDocument();
    expect(screen.getByText("Gợi ý phản biện từ Vòng 2")).toBeInTheDocument();
    expect(hint).not.toHaveBeenCalled();
  });

  it("never in a competition match, even in the Rebuttal", async () => {
    api.getSessionDetails.mockResolvedValue(ok(session(2, { debateType: 4, title: "[Giải đấu] Tứ kết", competitionId: 5, competitionMatchId: 101 })));
    await renderRoom("/debater/debate/42?mode=competition");
    await flush();
    expect(hint).not.toHaveBeenCalled();
  });
});
