import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DebateRoom from "../pages/debater/DebatePractice/DebateRoom";
import DebateResult from "../pages/debater/DebatePractice/DebateResult";
import { debateHubService } from "../services/debateHub";
import { getNotParticipantHubMessage, getNotParticipantMessage } from "../utils/debateErrors";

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

const mockGetSessionDetails = vi.fn();
const mockGetTranscript = vi.fn();
const mockGetEvaluation = vi.fn();
const mockGetCompetitionMatch = vi.fn();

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
    getTranscript: (...a: unknown[]) => mockGetTranscript(...a),
    getEvaluation: (...a: unknown[]) => mockGetEvaluation(...a),
    getCompetitionMatch: (...a: unknown[]) => mockGetCompetitionMatch(...a),
    getPendingSwapRequests: vi.fn().mockResolvedValue({ success: true, data: [] }),
    startDebateSession: vi.fn().mockResolvedValue({ success: true }),
    leaveSession: vi.fn().mockResolvedValue({ success: true }),
    submitArgument: vi.fn(),
  },
}));

const BE_MESSAGE = "Bạn không có quyền xem trận đấu này.";
/** What axiosClient rejects with for a 403 NOT_PARTICIPANT. */
const notParticipant = () => ({
  success: false,
  message: BE_MESSAGE,
  errors: { code: "NOT_PARTICIPANT" },
  status: 403,
  statusCode: 403,
});

const p2pSession = () => ({
  sessionId: 123,
  title: "Phiên 1v1",
  topic: "Mạng xã hội có hại hơn lợi?",
  status: 1,
  debateType: 2,
  createdByUserId: 2,
  createdAt: "2026-11-20T09:55:00Z",
  currentStage: 1,
  currentTurnSide: 1,
  participants: [
    { userId: 1, side: 1, isAI: false, speakerName: "Debater Test" },
    { userId: 2, side: 2, isAI: false, speakerName: "Đối thủ" },
  ],
  preparationSeconds: 60,
  isPreparing: false,
  canSkipPreparation: false,
  totalRounds: 3,
  serverTime: new Date().toISOString(),
});

const flush = async () => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
};

const renderAt = async (path: string) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/debater/debate/:sessionId" element={<DebateRoom />} />
        <Route path="/debater/debate/:sessionId/result" element={<DebateResult />} />
        <Route path="/debater/history" element={<div data-testid="history-page" />} />
        <Route path="/" element={<div data-testid="home-page" />} />
      </Routes>
    </MemoryRouter>
  );
  await flush();
};

describe("NOT_PARTICIPANT: the 'Không có quyền truy cập' screen (MSG11)", () => {
  let consoleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    sessionStorage.clear();
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mockGetTranscript.mockResolvedValue({ success: true, data: { arguments: [] } });
    mockGetCompetitionMatch.mockResolvedValue({ success: true, data: null });
    vi.mocked(debateHubService.connect).mockImplementation(async () => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  describe("debate room", () => {
    it("403 on GET /debate/{id}: the screen with the Backend's message, no room and no SignalR", async () => {
      mockGetSessionDetails.mockRejectedValue(notParticipant());
      await renderAt("/debater/debate/123");

      const screenEl = await screen.findByTestId("debate-access-denied");
      expect(screen.getByRole("heading", { name: "Không có quyền truy cập" })).toBeInTheDocument();
      expect(screen.getByTestId("debate-access-denied-message")).toHaveTextContent(BE_MESSAGE);
      expect(screenEl).toBeInTheDocument();
      expect(screen.queryByTestId("header-open-guide-btn")).not.toBeInTheDocument();
      expect(debateHubService.connect).not.toHaveBeenCalled();
      // No raw object logged for this case
      expect(consoleError).not.toHaveBeenCalled();
    });

    it("no automatic retry: GET /debate/{id} is not asked again", async () => {
      mockGetSessionDetails.mockRejectedValue(notParticipant());
      await renderAt("/debater/debate/123");
      await screen.findByTestId("debate-access-denied");
      const calls = mockGetSessionDetails.mock.calls.length;
      // The room polls every 3 s while it is open
      await act(async () => {
        await new Promise((r) => setTimeout(r, 3500));
      });
      expect(mockGetSessionDetails.mock.calls.length).toBe(calls);
      expect(debateHubService.connect).not.toHaveBeenCalled();
    }, 10000);

    it("the Backend's message is shown as it is", async () => {
      mockGetSessionDetails.mockRejectedValue({ ...notParticipant(), message: "Phiên này chỉ dành cho người tham gia." });
      await renderAt("/debater/debate/123");
      expect(await screen.findByTestId("debate-access-denied-message")).toHaveTextContent(
        "Phiên này chỉ dành cho người tham gia."
      );
    });

    it("403 on GET /transcript: the same screen, SignalR left", async () => {
      mockGetSessionDetails.mockResolvedValue({ success: true, data: p2pSession() });
      mockGetTranscript.mockRejectedValue(notParticipant());
      await renderAt("/debater/debate/123");
      expect(await screen.findByTestId("debate-access-denied")).toBeInTheDocument();
      await waitFor(() => expect(debateHubService.disconnect).toHaveBeenCalled());
    });

    it("JoinRoom refused with the same text (HubException): the same screen", async () => {
      mockGetSessionDetails.mockResolvedValue({ success: true, data: p2pSession() });
      vi.mocked(debateHubService.connect).mockImplementation(async (_id, callbacks) => {
        callbacks.onJoinFailed?.(
          new Error(`An unexpected error occurred invoking 'JoinRoom' on the server. HubException: ${BE_MESSAGE}`)
        );
      });
      await renderAt("/debater/debate/123");
      expect(await screen.findByTestId("debate-access-denied-message")).toHaveTextContent(BE_MESSAGE);
      expect(debateHubService.connect).toHaveBeenCalledTimes(1);
    });

    it("'Về lịch sử tranh biện' opens the history", async () => {
      mockGetSessionDetails.mockRejectedValue(notParticipant());
      await renderAt("/debater/debate/123");
      fireEvent.click(await screen.findByRole("link", { name: /Về lịch sử tranh biện/ }));
      expect(await screen.findByTestId("history-page")).toBeInTheDocument();
    });

    it("an allowed session still joins SignalR", async () => {
      mockGetSessionDetails.mockResolvedValue({ success: true, data: p2pSession() });
      await renderAt("/debater/debate/123");
      await waitFor(() => expect(debateHubService.connect).toHaveBeenCalledTimes(1));
      expect(screen.queryByTestId("debate-access-denied")).not.toBeInTheDocument();
    });
  });

  describe("session report", () => {
    it("403 on GET /evaluation: the screen, no 'Thử lại'", async () => {
      mockGetSessionDetails.mockResolvedValue({ success: true, data: p2pSession() });
      mockGetEvaluation.mockRejectedValue(notParticipant());
      await renderAt("/debater/debate/123/result");

      expect(await screen.findByTestId("debate-access-denied-message")).toHaveTextContent(BE_MESSAGE);
      expect(screen.queryByTestId("result-retry-btn")).not.toBeInTheDocument();
      expect(screen.queryByTestId("result-load-error")).not.toBeInTheDocument();
      expect(consoleError).not.toHaveBeenCalled();
    });

    it("403 on GET /debate/{id}: the screen; 'Trang chủ' opens the home page", async () => {
      mockGetSessionDetails.mockRejectedValue(notParticipant());
      mockGetEvaluation.mockResolvedValue({ success: true, data: {} });
      await renderAt("/debater/debate/123/result");
      fireEvent.click(await screen.findByRole("link", { name: "Trang chủ" }));
      expect(await screen.findByTestId("home-page")).toBeInTheDocument();
    });

    it("another error keeps the generic error with 'Thử lại'", async () => {
      mockGetSessionDetails.mockRejectedValue({ success: false, message: "Lỗi máy chủ", status: 500 });
      mockGetEvaluation.mockResolvedValue({ success: true, data: {} });
      await renderAt("/debater/debate/123/result");
      expect(await screen.findByTestId("result-retry-btn")).toBeInTheDocument();
      expect(screen.queryByTestId("debate-access-denied")).not.toBeInTheDocument();
    });
  });
});

describe("NOT_PARTICIPANT detection", () => {
  it("reads errors.code, from the rejected body or a raw axios error, never the message", () => {
    expect(getNotParticipantMessage(notParticipant())).toBe(BE_MESSAGE);
    expect(getNotParticipantMessage({ response: { data: notParticipant() } })).toBe(BE_MESSAGE);
    expect(getNotParticipantMessage({ errors: { code: "NOT_PARTICIPANT" } })).toBe(BE_MESSAGE);
    expect(getNotParticipantMessage({ success: false, message: BE_MESSAGE })).toBeNull();
    expect(getNotParticipantMessage({ errors: { code: "NOT_YOUR_TURN" } })).toBeNull();
    expect(getNotParticipantMessage(null)).toBeNull();
  });

  it("reads the HubException text of JoinRoom; other refusals are not this", () => {
    expect(
      getNotParticipantHubMessage(new Error(`An unexpected error occurred invoking 'JoinRoom' on the server. HubException: ${BE_MESSAGE}`))
    ).toBe(BE_MESSAGE);
    expect(getNotParticipantHubMessage(new Error("HubException: Phòng tranh biện đã đầy. Bạn không có quyền tham gia phòng này."))).toBeNull();
    expect(getNotParticipantHubMessage(new Error("HubException: Trận đấu đã kết thúc"))).toBeNull();
  });
});
