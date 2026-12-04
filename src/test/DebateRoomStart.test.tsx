import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DebateRoom from "../pages/debater/DebatePractice/DebateRoom";
import { hasSeenMatchBriefing } from "../utils/matchBriefing";

window.HTMLElement.prototype.scrollIntoView = vi.fn();

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 1, id: 1, fullName: "Debater Test", role: "Debater" },
    isAuthenticated: true,
  }),
}));

vi.mock("../services/debateHub", () => ({
  debateHubService: {
    connect: vi.fn(async () => {}),
    disconnect: vi.fn(async () => {}),
    sendSpeakingStatus: vi.fn(),
    sendLiveTranscript: vi.fn(),
  },
}));

// setup.ts treats the briefing as read; one test below makes it unread
vi.mock("../utils/matchBriefing", () => ({
  MATCH_BRIEFING_PREFIX: "adpp_match_briefing_",
  hasSeenMatchBriefing: vi.fn(() => true),
  markMatchBriefingSeen: vi.fn(),
}));

const mockGetSessionDetails = vi.fn();
const mockStartDebateSession = vi.fn();
const mockLeaveSession = vi.fn();

vi.mock("../api", () => ({
  aiApi: {
    createOpponentSession: vi.fn(async () => ({ opponent_session_id: "opp-1", status: "ready" })),
    getOpponentCasePlan: vi.fn(async () => null),
    generateOpponentTurn: vi.fn(),
    evaluateSpeechArgument: vi.fn(),
    evaluateDebateRound: vi.fn(),
    evaluateDebateSession: vi.fn(),
  },
  debateApi: {
    getSessionDetails: (...a: unknown[]) => mockGetSessionDetails(...a),
    getTranscript: vi.fn().mockResolvedValue({ success: true, data: { arguments: [] } }),
    getPendingSwapRequests: vi.fn().mockResolvedValue({ success: true, data: [] }),
    startDebateSession: (...a: unknown[]) => mockStartDebateSession(...a),
    leaveSession: (...a: unknown[]) => mockLeaveSession(...a),
    submitArgument: vi.fn(),
  },
}));

const waitingAiSession = () => ({
  sessionId: 123,
  title: "Phiên AI",
  topic: "Mạng xã hội có hại hơn lợi?",
  status: 1,
  debateType: 1,
  createdByUserId: 1,
  createdAt: "2026-11-20T09:55:00Z",
  currentStage: 1,
  currentTurnSide: 1,
  participants: [
    { userId: 1, side: 1, isAI: false, speakerName: "Debater Test" },
    { userId: null, side: 2, isAI: true, speakerName: "AI" },
  ],
  preparationSeconds: 60,
  isPreparing: false,
  canSkipPreparation: false,
  totalRounds: 3,
  serverTime: new Date().toISOString(),
});

const renderRoom = async () => {
  mockGetSessionDetails.mockImplementation(async () => ({ success: true, data: waitingAiSession() }));
  render(
    <MemoryRouter initialEntries={["/debater/debate/123?role=PRO"]}>
      <Routes>
        <Route path="/debater/debate/:sessionId" element={<DebateRoom />} />
        <Route path="/debater/debate" element={<div data-testid="ai-start-screen" />} />
        <Route path="/debater/payments" element={<div data-testid="payments-page" />} />
      </Routes>
    </MemoryRouter>
  );
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
};

describe("DebateRoom: starting an AI session", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(hasSeenMatchBriefing).mockReturnValue(true);
    mockLeaveSession.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("INSUFFICIENT_DEBATE_PASSES on start: the out-of-passes dialog; 'Để sau' goes back to the AI start screen", async () => {
    mockStartDebateSession.mockRejectedValue({
      success: false,
      code: "INSUFFICIENT_DEBATE_PASSES",
      message: "Bạn không đủ lượt AI Debate.",
      data: { requiredPasses: 1, currentPasses: 0, missingPasses: 1 },
    });
    await renderRoom();

    const dialog = await screen.findByRole("alertdialog", { name: "Bạn đã hết lượt Tranh biện AI" });
    expect(dialog).toHaveTextContent("Bạn đang có 0 lượt.");

    fireEvent.click(screen.getByRole("button", { name: "Để sau" }));
    expect(await screen.findByTestId("ai-start-screen")).toBeInTheDocument();
  });

  it("'Mua thêm lượt' from the room opens the packages page", async () => {
    mockStartDebateSession.mockRejectedValue({ code: "INSUFFICIENT_DEBATE_PASSES", data: { currentPasses: 0 } });
    await renderRoom();
    fireEvent.click(await screen.findByRole("button", { name: "Mua thêm lượt" }));
    expect(await screen.findByTestId("payments-page")).toBeInTheDocument();
  });

  describe("cancelling the session that cannot start (VITE_DEBATE_LEAVE_ENABLED=true)", () => {
    beforeEach(() => {
      vi.stubEnv("VITE_DEBATE_LEAVE_ENABLED", "true");
      mockStartDebateSession.mockRejectedValue({ code: "INSUFFICIENT_DEBATE_PASSES", data: { currentPasses: 0 } });
    });
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.stubEnv("VITE_AI_TURN_STREAM", "false"); // set by setup.ts for every test
    });

    it("'Để sau' cancels the session on the server, then goes back to the AI start screen", async () => {
      await renderRoom();
      fireEvent.click(await screen.findByRole("button", { name: "Để sau" }));
      expect(await screen.findByTestId("ai-start-screen")).toBeInTheDocument();
      expect(mockLeaveSession).toHaveBeenCalledTimes(1);
      expect(mockLeaveSession).toHaveBeenCalledWith(123);
    });

    it("the cancel fails: the learner still leaves the room, to the start screen ('Để sau')", async () => {
      mockLeaveSession.mockRejectedValue({ success: false, status: 500, message: "Máy chủ lỗi" });
      await renderRoom();
      fireEvent.click(await screen.findByRole("button", { name: "Để sau" }));
      expect(await screen.findByTestId("ai-start-screen")).toBeInTheDocument();
      expect(mockLeaveSession).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    it("the cancel fails: 'Mua thêm lượt' still opens the packages page", async () => {
      mockLeaveSession.mockRejectedValue({ success: false, status: 500, message: "Máy chủ lỗi" });
      await renderRoom();
      fireEvent.click(await screen.findByRole("button", { name: "Mua thêm lượt" }));
      expect(await screen.findByTestId("payments-page")).toBeInTheDocument();
      expect(mockLeaveSession).toHaveBeenCalledTimes(1);
    });
  });

  it("any other start failure is shown with the Backend's message, also when answered with success: false", async () => {
    mockStartDebateSession.mockResolvedValue({ success: false, message: "Phiên đã bị huỷ trên máy chủ" });
    await renderRoom();
    expect(await screen.findByText("Phiên đã bị huỷ trên máy chủ")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("does not start the session (nor its preparation clock) until the briefing is read", async () => {
    vi.mocked(hasSeenMatchBriefing).mockReturnValue(false);
    mockStartDebateSession.mockResolvedValue({ success: true });
    await renderRoom();

    expect(await screen.findByTestId("match-briefing")).toBeInTheDocument();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(mockStartDebateSession).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("match-briefing-continue"));
    await waitFor(() => expect(mockStartDebateSession).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("match-briefing")).not.toBeInTheDocument();
  });
});
