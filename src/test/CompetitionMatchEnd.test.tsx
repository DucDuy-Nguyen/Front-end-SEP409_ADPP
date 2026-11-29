import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import DebateRoom, { COMPETITION_LEAVE_WARNING, OPPONENT_LEFT_NOTICE } from "../pages/debater/DebatePractice/DebateRoom";
import DebateRoomEntry from "../pages/debater/DebatePractice/DebateRoomEntry";
import MyMatchCard from "../components/competition/common/MyMatchCard";
import { debateHubService } from "../services/debateHub";
import { creditHub } from "../services/creditHub";
import { getCompetitionMatchEnded, isCompetitionMatchEndedHubError } from "../utils/debateErrors";
import type { MyMatch } from "../types";

window.HTMLElement.prototype.scrollIntoView = vi.fn();

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 1, id: 1, fullName: "An", role: "Debater" },
    role: "Debater",
    isAuthenticated: true,
  }),
}));

const mockLeaveSession = vi.fn();
const mockGetSessionDetails = vi.fn();
const mockGetCompetitionMatch = vi.fn();

vi.mock("../api", () => ({
  aiApi: {
    createOpponentSession: vi.fn().mockResolvedValue({ opponent_session_id: "opp-1", status: "ready" }),
    getOpponentCasePlan: vi.fn().mockResolvedValue(null),
    generateOpponentTurn: vi.fn(),
    evaluateSpeechArgument: vi.fn(),
    evaluateDebateRound: vi.fn(),
    evaluateDebateSession: vi.fn(),
  },
  debateApi: {
    getSessionDetails: (...args: unknown[]) => mockGetSessionDetails(...args),
    getCompetitionMatch: (...args: unknown[]) => mockGetCompetitionMatch(...args),
    getTranscript: vi.fn().mockResolvedValue({ success: true, data: { arguments: [] } }),
    getPendingSwapRequests: vi.fn().mockResolvedValue({ success: true, data: [] }),
    submitArgument: vi.fn().mockResolvedValue({ success: true }),
    startDebateSession: vi.fn().mockResolvedValue({ success: true }),
    leaveSession: (...args: unknown[]) => mockLeaveSession(...args),
  },
}));

// CompetitionReadyPanel reads the match of the room from the module directly
vi.mock("../api/debateApi", () => ({
  default: { getCompetitionMatch: (...args: unknown[]) => mockGetCompetitionMatch(...args) },
}));
vi.mock("../api/competitionApi", () => ({ default: { checkInMatch: vi.fn() } }));

/** The 409 axiosClient rejects with for a player of a finished competition match. */
const matchEnded = (hasResult: boolean) => ({
  success: false,
  status: 409,
  statusCode: 409,
  message: "Trận đấu đã kết thúc. Bạn có thể xem kết quả khi Ban tổ chức công bố.",
  errors: { code: "COMPETITION_MATCH_ENDED", competitionId: 5, matchId: 101, matchStatus: hasResult ? "Completed" : "Evaluating", hasResult },
});

const session = (overrides: Record<string, unknown> = {}) => ({
  success: true,
  data: {
    sessionId: 42,
    title: "[Giải đấu] Tứ kết",
    topic: "AI có nên thay giáo viên?",
    debateType: 4,
    currentStage: 1,
    currentTurnSide: 1,
    status: 2,
    createdByUserId: 9,
    createdAt: "2026-11-29T00:00:00Z",
    participants: [
      { participantId: 1, userId: 1, speakerName: "An", isAI: false, side: 1 },
      { participantId: 2, userId: 2, speakerName: "Bình", isAI: false, side: 2 },
    ],
    ...overrides,
  },
});

const MyCompetitionsProbe = () => {
  const location = useLocation();
  return (
    <div data-testid="my-competitions">
      {location.search} · {(location.state as { notice?: string } | null)?.notice}
    </div>
  );
};

const renderRoom = async (element: React.ReactElement = <DebateRoom />) => {
  const utils = render(
    <MemoryRouter initialEntries={["/debater/debate/42?mode=competition"]}>
      <Routes>
        <Route path="/debater/debate/:sessionId" element={element} />
        <Route path="/debater/competitions" element={<MyCompetitionsProbe />} />
        <Route path="/debater/dashboard" element={<div data-testid="dashboard-page" />} />
      </Routes>
    </MemoryRouter>
  );
  await act(async () => {});
  await act(async () => {});
  return utils;
};

beforeEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
  mockLeaveSession.mockReset();
  mockGetSessionDetails.mockReset();
  mockGetCompetitionMatch.mockReset();
  mockGetCompetitionMatch.mockResolvedValue({ success: true, data: { competitionId: 5, matchId: 101, mySide: "PRO", status: "Ongoing" } });
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
});

describe("409 COMPETITION_MATCH_ENDED helpers", () => {
  it("reads the error details; other errors are not it", () => {
    expect(getCompetitionMatchEnded(matchEnded(true))).toEqual({ competitionId: 5, matchId: 101, matchStatus: "Completed", hasResult: true });
    expect(getCompetitionMatchEnded({ status: 409, errors: { code: "SESSION_COMPLETED" } })).toBeNull();
    expect(isCompetitionMatchEndedHubError(new Error("HubException: Trận đấu đã kết thúc. Bạn có thể xem kết quả..."))).toBe(true);
    expect(isCompetitionMatchEndedHubError(new Error("Connection lost"))).toBe(false);
  });
});

describe("DebateRoom: a finished competition match", () => {
  it("hasResult: 'Trận đấu đã kết thúc' with 'Xem kết quả', and no room (transcript, video, composer)", async () => {
    mockGetSessionDetails.mockRejectedValue(matchEnded(true));
    await renderRoom();

    const screenEl = screen.getByTestId("competition-match-ended");
    expect(within(screenEl).getByRole("heading", { name: "Trận đấu đã kết thúc" })).toBeInTheDocument();
    expect(within(screenEl).getByRole("link", { name: /Xem kết quả/ })).toHaveAttribute("href", "/debater/competitions/5/matches/101/result");
    expect(screen.queryByText(/Ban tổ chức đang chấm/)).toBeNull();
    expect(screen.queryByLabelText("Rời phòng tranh biện")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("no result yet: the organizer is scoring, and the way back to 'Cuộc thi của tôi'", async () => {
    mockGetSessionDetails.mockRejectedValue(matchEnded(false));
    await renderRoom();

    const screenEl = screen.getByTestId("competition-match-ended");
    expect(screenEl).toHaveTextContent("Ban tổ chức đang chấm, kết quả sẽ được công bố sớm");
    expect(within(screenEl).queryByRole("link", { name: /Xem kết quả/ })).toBeNull();
    expect(within(screenEl).getByRole("link", { name: /Về Cuộc thi của tôi/ })).toHaveAttribute("href", "/debater/competitions?tab=mine");
  });

  it("the entry page skips the device check for a finished match", async () => {
    mockGetSessionDetails.mockRejectedValue(matchEnded(true));
    await renderRoom(<DebateRoomEntry />);
    expect(screen.getByTestId("competition-match-ended")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Xem kết quả/ })).toBeInTheDocument();
  });
});

describe("DebateRoom: leaving a competition match being played", () => {
  it("asks in red, and staying calls nothing", async () => {
    mockGetSessionDetails.mockResolvedValue(session({ status: 2 }));
    await renderRoom();

    fireEvent.click(screen.getByLabelText("Rời phòng tranh biện"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("data-tone", "danger");
    expect(dialog).toHaveTextContent(COMPETITION_LEAVE_WARNING);
    expect(within(dialog).getByRole("button", { name: "Rời và chịu xử thua" })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Ở lại" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mockLeaveSession).not.toHaveBeenCalled();
  });

  it("leaving forfeits: the server's message, then 'Cuộc thi của tôi'", async () => {
    mockGetSessionDetails.mockResolvedValue(session({ status: 2 }));
    mockLeaveSession.mockResolvedValue({ success: true, message: "Bạn đã rời trận đấu khi đang thi đấu nên bị xử thua.", data: null });
    await renderRoom();

    fireEvent.click(screen.getByLabelText("Rời phòng tranh biện"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Rời và chịu xử thua" }));
    });

    expect(mockLeaveSession).toHaveBeenCalledWith(42);
    const page = screen.getByTestId("my-competitions");
    expect(page).toHaveTextContent("?tab=mine");
    expect(page).toHaveTextContent("Bạn đã rời trận đấu khi đang thi đấu nên bị xử thua.");
  });

  it("a failed leave keeps the player in the room and says why", async () => {
    mockGetSessionDetails.mockResolvedValue(session({ status: 2 }));
    mockLeaveSession.mockRejectedValue({ status: 409, message: "x", errors: { code: "SESSION_COMPLETED" } });
    await renderRoom();

    fireEvent.click(screen.getByLabelText("Rời phòng tranh biện"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Rời và chịu xử thua" }));
    });

    expect(screen.queryByTestId("my-competitions")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getAllByText("Phiên tranh biện đã kết thúc.").length).toBeGreaterThan(0);
    // Still guarded: asking to leave again opens the dialog again
    fireEvent.click(screen.getByLabelText("Rời phòng tranh biện"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("closing or reloading the tab is blocked while playing", async () => {
    mockGetSessionDetails.mockResolvedValue(session({ status: 2 }));
    await renderRoom();
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("before the match starts (Waiting) the old leave dialog is kept", async () => {
    vi.stubEnv("VITE_DEBATE_LEAVE_ENABLED", "true");
    mockGetSessionDetails.mockResolvedValue(session({ status: 1 }));
    await renderRoom();

    fireEvent.click(screen.getByLabelText("Rời phòng tranh biện"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).not.toHaveAttribute("data-tone", "danger");
    expect(within(dialog).getByRole("button", { name: "Rời trận" })).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent(COMPETITION_LEAVE_WARNING);
    vi.unstubAllEnvs();
  });
});

describe("DebateRoom: the opponent left", () => {
  const captureHub = () => {
    const callbacks: { current: Parameters<typeof debateHubService.connect>[1] | null } = { current: null };
    vi.spyOn(debateHubService, "connect").mockImplementation(async (_id, cbs) => {
      callbacks.current = cbs;
    });
    vi.spyOn(debateHubService, "disconnect").mockImplementation(async () => {});
    return callbacks;
  };

  it("SessionStatusChanged Cancelled: 'Đối thủ đã rời trận, bạn thắng', then 'Trận đấu đã kết thúc'", async () => {
    const hub = captureHub();
    mockGetSessionDetails.mockResolvedValue(session({ status: 2 }));
    await renderRoom();
    expect(hub.current).not.toBeNull();

    mockGetSessionDetails.mockRejectedValue(matchEnded(true));
    await act(async () => {
      hub.current?.onSessionStatusChanged?.({ sessionId: 42, status: "Cancelled", reason: "Bình đã rời trận đấu và bị xử thua." });
    });

    expect(screen.getByTestId("competition-match-ended-notice")).toHaveTextContent(OPPONENT_LEFT_NOTICE);
    expect(screen.getByRole("heading", { name: "Trận đấu đã kết thúc" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Xem kết quả/ })).toHaveAttribute("href", "/debater/competitions/5/matches/101/result");
  });

  it("CompetitionMatchForfeited of the other side: the same win notice", async () => {
    captureHub();
    mockGetSessionDetails.mockResolvedValue(session({ status: 2 }));
    await renderRoom();

    await act(async () => {
      creditHub.emitMatchForfeited({ competitionId: 5, matchId: 101, forfeitSide: "CON" });
    });

    expect(screen.getByTestId("competition-match-ended-notice")).toHaveTextContent(OPPONENT_LEFT_NOTICE);
    expect(screen.getByRole("link", { name: /Xem kết quả/ })).toHaveAttribute("href", "/debater/competitions/5/matches/101/result");
  });

  it("JoinRoom refused because the match is over: the room asks again and shows the ended screen", async () => {
    const hub = captureHub();
    mockGetSessionDetails.mockResolvedValue(session({ status: 2 }));
    await renderRoom();

    mockGetSessionDetails.mockRejectedValue(matchEnded(false));
    await act(async () => {
      hub.current?.onJoinFailed?.(new Error("HubException: Trận đấu đã kết thúc. Bạn có thể xem kết quả khi Ban tổ chức công bố."));
    });

    expect(screen.getByTestId("competition-match-ended")).toHaveTextContent("Ban tổ chức đang chấm, kết quả sẽ được công bố sớm");
  });
});

describe("MyMatchCard: a finished match has no 'Vào phòng'", () => {
  const card = (over: Partial<MyMatch>) =>
    render(
      <MemoryRouter>
        <MyMatchCard
          competitionId={5}
          match={{ matchId: 101, roundNumber: 1, roundName: "Tứ kết", side: "PRO", opponentName: "Bình", outcome: "Pending", debateSessionId: 42, status: "Ongoing", ...over } as MyMatch}
        />
      </MemoryRouter>
    );

  it("Ongoing: the way into the room", () => {
    card({});
    expect(screen.getByRole("link", { name: /Vào phòng đấu/ })).toBeInTheDocument();
  });

  it("Completed with a result: only 'Xem kết quả'", () => {
    card({ status: "Completed", hasResult: true, outcome: "Won" });
    expect(screen.queryByRole("link", { name: /Vào phòng đấu/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Xem kết quả" })).toHaveAttribute("href", "/debater/competitions/5/matches/101/result");
  });

  it("Evaluating: only 'Đang chờ công bố'", () => {
    card({ status: "Evaluating", hasResult: false });
    expect(screen.queryByRole("link", { name: /Vào phòng đấu/ })).toBeNull();
    expect(screen.queryByRole("link", { name: "Xem kết quả" })).toBeNull();
    expect(screen.getByTestId("result-waiting")).toHaveTextContent("Đang chờ công bố");
  });
});
