import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DebateRoom from "../pages/debater/DebatePractice/DebateRoom";
import { debateHubService } from "../services/debateHub";
import { MY_PREPARATION_TEXT, OPPONENT_PREPARING_TEXT, preparationText } from "../components/debate/room/RoundStatusBar";
import { secondsUntilServerTime, serverClockOffsetMs } from "../utils/debatePreparation";
import { PREPARATION_IN_PROGRESS_MESSAGE } from "../utils/debateErrors";

window.HTMLElement.prototype.scrollIntoView = vi.fn();

const me = vi.hoisted(() => ({ userId: 2 }));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: me.userId, id: me.userId, fullName: "Tôi", role: "Debater" }, role: "Debater", isAuthenticated: true }),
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

const ok = <T,>(data: T) => ({ success: true, message: "", data });
/** A server time as the Backend sends it: UTC without "Z". */
const utc = (ms: number) => new Date(ms).toISOString().replace("Z", "");

/** A P2P 1v1 room: An is PRO (user 1), Bình is CON (user 2). */
const session = (over: Record<string, unknown> = {}) => ({
  sessionId: 42,
  title: "Phòng 1v1",
  topic: "Mạng xã hội có hại hơn lợi?",
  debateType: 2,
  currentStage: 1,
  currentTurnSide: 1,
  status: 2,
  isPreparing: false,
  preparationEndsAt: utc(Date.now() - 5_000),
  totalRounds: 3,
  createdByUserId: 1,
  createdAt: utc(Date.now() - 600_000),
  serverTime: utc(Date.now()),
  currentTurn: { turnId: 1, stage: 1, side: 1, turnOrder: 1, roundLabel: "Mở đầu", timeLimitSeconds: 180, status: "Active", startedAt: utc(Date.now() - 5_000) },
  participants: [
    { participantId: 1, userId: 1, speakerName: "An", isAI: false, side: 1 },
    { participantId: 2, userId: 2, speakerName: "Bình", isAI: false, side: 2 },
  ],
  ...over,
});

/** The minute CON gets after PRO's opening: same round, CON prepares. */
const conPreparing = () =>
  session({
    currentTurnSide: 2,
    isPreparing: true,
    preparationEndsAt: utc(Date.now() + 60_000),
    currentTurn: { turnId: 2, stage: 1, side: 2, turnOrder: 1, roundLabel: "Mở đầu", timeLimitSeconds: 180, status: "Pending", startedAt: null },
  });

const proOpening = { argumentId: 1, turnOrder: 1, stage: 1, side: 1, userId: 1, speakerName: "An", isAI: false, content: "Luận điểm mở đầu của PRO.", submittedAt: utc(Date.now()) };

const captureHub = () => {
  const hub: { current: Parameters<typeof debateHubService.connect>[1] | null } = { current: null };
  vi.spyOn(debateHubService, "connect").mockImplementation(async (_id, cbs) => {
    hub.current = cbs;
  });
  vi.spyOn(debateHubService, "disconnect").mockImplementation(async () => {});
  return hub;
};

const renderRoom = async () => {
  render(
    <MemoryRouter initialEntries={["/debater/debate/42"]}>
      <Routes>
        <Route path="/debater/debate/:sessionId" element={<DebateRoom />} />
      </Routes>
    </MemoryRouter>
  );
  await act(async () => {});
  await act(async () => {});
};

beforeEach(() => {
  sessionStorage.clear();
  vi.restoreAllMocks();
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  Object.values(api).forEach((f) => f.mockReset());
  api.getPendingSwapRequests.mockResolvedValue(ok([]));
  api.getCompetitionMatch.mockResolvedValue(ok(null));
  api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [] }));
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("server time helpers", () => {
  it("read a time without 'Z' as UTC (parseApiDate)", () => {
    const now = Date.parse("2026-11-29T10:00:00Z");
    expect(serverClockOffsetMs("2026-11-29T10:00:00", now)).toBe(0);
    expect(secondsUntilServerTime("2026-11-29T10:01:00", 0, now)).toBe(60);
  });

  it("the preparation line speaks to the speaker, the other side, or a viewer", () => {
    expect(preparationText(true, "CON", true)).toBe(MY_PREPARATION_TEXT);
    expect(preparationText(false, "CON", true)).toBe(OPPONENT_PREPARING_TEXT);
    expect(preparationText(null, "CON", true)).toBe("CON đang chuẩn bị");
  });
});

describe("per-turn preparation from the BE (preparationSeconds)", () => {
  it("the clock and its progress run over the BE's preparationSeconds, the line says the real length", async () => {
    me.userId = 2; // I am CON and I prepare
    captureHub();
    api.getSessionDetails.mockResolvedValue(ok({ ...conPreparing(), preparationSeconds: 90, preparationEndsAt: utc(Date.now() + 90_000) }));
    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [proOpening] }));
    await renderRoom();
    expect(screen.getByTestId("round-clock-label")).toHaveTextContent("Chuẩn bị");
    const bar = screen.getByTestId("preparation-progress");
    expect(bar).toHaveAttribute("aria-valuemax", "90");
    expect(Number(bar.getAttribute("aria-valuenow"))).toBeGreaterThan(60);
    expect(screen.getByTestId("round-status-text")).toHaveTextContent("Bạn có 1 phút 30 giây chuẩn bị");
  });

  it("preparationSeconds = 0: no preparation screen, no division by zero", async () => {
    me.userId = 2;
    captureHub();
    // Even if a stale flag says preparing, 0 seconds means the next speaker talks at once
    api.getSessionDetails.mockResolvedValue(ok({ ...conPreparing(), preparationSeconds: 0, preparationEndsAt: utc(Date.now()) }));
    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [proOpening] }));
    await renderRoom();
    expect(screen.queryByTestId("preparation-countdown")).not.toBeInTheDocument();
    expect(screen.queryByTestId("preparation-progress")).not.toBeInTheDocument();
    expect(screen.getByTestId("round-clock-label")).not.toHaveTextContent("Chuẩn bị");
    expect(screen.queryByText(/NaN|Infinity/)).not.toBeInTheDocument();
  });
});

describe("one minute of preparation before every turn (P2P)", () => {
  it("after PRO submits, CON prepares 60 s: 'Chuẩn bị · CON', no microphone, no sending", async () => {
    me.userId = 2; // I am CON
    const hub = captureHub();
    api.getSessionDetails.mockResolvedValue(ok(session()));
    await renderRoom();
    expect(screen.getByTestId("round-clock-label")).toHaveTextContent("Đang nói");

    // PRO's opening is in; the server starts MY minute (same round)
    api.getSessionDetails.mockResolvedValue(ok(conPreparing()));
    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [proOpening] }));
    await act(async () => {
      hub.current?.onArgumentSubmitted?.({ sessionId: 42, argument: proOpening } as never);
      hub.current?.onRoundStarted?.({
        sessionId: 42,
        roundNumber: 1,
        totalRounds: 3,
        roundLabel: "Mở đầu",
        startedAt: utc(Date.now()),
        currentTurnSide: "CON",
        isPreparing: true,
        preparationEndsAt: conPreparing().preparationEndsAt,
      });
    });
    await act(async () => {});

    expect(screen.getByTestId("round-clock-label")).toHaveTextContent("Chuẩn bị · CON");
    expect(screen.getByTestId("preparation-countdown")).toHaveTextContent(/01:00|00:59/);
    expect(screen.getByTestId("round-status-text")).toHaveTextContent(MY_PREPARATION_TEXT);
    expect(screen.getByTestId("round-label")).toHaveTextContent("Vòng 1/3 · Mở đầu");
    expect(screen.getByLabelText("Ghi âm giọng nói & phân tích biểu cảm")).toBeDisabled();
    expect(screen.getByLabelText("Gửi lập luận")).toBeDisabled();
  });

  it("the side that just spoke sees 'Đối thủ đang chuẩn bị'", async () => {
    me.userId = 1; // I am PRO
    api.getSessionDetails.mockResolvedValue(ok(conPreparing()));
    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [proOpening] }));
    await renderRoom();
    expect(screen.getByTestId("round-clock-label")).toHaveTextContent("Chuẩn bị · CON");
    expect(screen.getByTestId("round-status-text")).toHaveTextContent(OPPONENT_PREPARING_TEXT);
    expect(screen.getByLabelText("Ghi âm giọng nói & phân tích biểu cảm")).toBeDisabled();
  });

  it("a speech sent before the server's minute is over is refused (409): the room says so and reads the session again", async () => {
    me.userId = 2;
    // My clock says the minute is over, the server does not agree yet
    api.getSessionDetails.mockResolvedValue(
      ok(session({ currentTurnSide: 2, currentTurn: { turnId: 2, stage: 1, side: 2, turnOrder: 1, roundLabel: "Mở đầu", timeLimitSeconds: 180, status: "Active", startedAt: utc(Date.now()) } }))
    );
    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [proOpening] }));
    api.submitArgument.mockRejectedValue({ status: 409, message: "raw", errors: { code: "PREPARATION_IN_PROGRESS" } });
    await renderRoom();
    const readsBefore = api.getSessionDetails.mock.calls.length;

    fireEvent.change(screen.getByLabelText("Lập luận của bạn"), { target: { value: "Phản bác của CON." } });
    await act(async () => {
      fireEvent.click(screen.getByLabelText("Gửi lập luận"));
    });
    await act(async () => {});

    expect(api.submitArgument).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText(PREPARATION_IN_PROGRESS_MESSAGE).length).toBeGreaterThan(0);
    expect(api.getSessionDetails.mock.calls.length).toBeGreaterThan(readsBefore);
    // The text is kept for when the turn begins
    expect(screen.getByLabelText("Lập luận của bạn")).toHaveValue("Phản bác của CON.");
  });

  it("a new round: its first speaker prepares (RoundStarted for round 2)", async () => {
    me.userId = 1; // PRO opens the rebuttal round
    const hub = captureHub();
    api.getSessionDetails.mockResolvedValue(ok(conPreparing()));
    api.getTranscript.mockResolvedValue(ok({ sessionId: 42, arguments: [proOpening] }));
    await renderRoom();

    const round2 = session({
      currentStage: 2,
      currentTurnSide: 1,
      isPreparing: true,
      preparationEndsAt: utc(Date.now() + 60_000),
      currentTurn: { turnId: 3, stage: 2, side: 1, turnOrder: 2, roundLabel: "Phản biện", timeLimitSeconds: 180, status: "Pending", startedAt: null },
    });
    api.getSessionDetails.mockResolvedValue(ok(round2));
    await act(async () => {
      hub.current?.onRoundStarted?.({
        sessionId: 42,
        roundNumber: 2,
        totalRounds: 3,
        roundLabel: "Phản biện",
        startedAt: utc(Date.now()),
        currentTurnSide: "PRO",
        isPreparing: true,
        preparationEndsAt: round2.preparationEndsAt,
      });
    });
    await act(async () => {});

    expect(screen.getByTestId("round-label")).toHaveTextContent("Vòng 2/3 · Phản biện");
    expect(screen.getByTestId("round-clock-label")).toHaveTextContent("Chuẩn bị · PRO");
    expect(screen.getByTestId("round-status-text")).toHaveTextContent(MY_PREPARATION_TEXT);
    expect(screen.getByLabelText("Gửi lập luận")).toBeDisabled();
  });
});
