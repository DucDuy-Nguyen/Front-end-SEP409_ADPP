import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DebateRoom from "../pages/debater/DebatePractice/DebateRoom";
import MatchTimingSection, { clockToSeconds, timingFieldError } from "../components/competition/match/MatchTimingSection";
import CompetitionFormModal from "../components/competition/management/CompetitionFormModal";
import { creditHub } from "../services/creditHub";
import { debateHubService } from "../services/debateHub";
import competitionApi from "../api/competitionApi";
import { MATCH_PREP_RANGE, type MatchTimingResponse } from "../types";

window.HTMLElement.prototype.scrollIntoView = vi.fn();

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 1, id: 1, fullName: "An", role: "Debater" },
    role: "Debater",
    isAuthenticated: true,
  }),
}));

vi.mock("../hooks/useCredit", () => ({
  useCredit: () => ({
    organizerEntitlements: { remainingByScale: { SMALL: 5, MEDIUM: 5, LARGE: 5 } },
    refreshEntitlements: vi.fn(async () => {}),
    loading: false,
  }),
}));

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
    leaveSession: vi.fn().mockResolvedValue({ success: true }),
  },
}));

vi.mock("../api/debateApi", () => ({
  default: { getCompetitionMatch: (...args: unknown[]) => mockGetCompetitionMatch(...args) },
}));
vi.mock("../api/competitionApi", () => ({
  default: {
    checkInMatch: vi.fn(),
    getMatchDetail: vi.fn(),
    setMatchTiming: vi.fn(),
    createCompetition: vi.fn(),
    patchCompetition: vi.fn(),
  },
}));

const comp = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

// A server clock far from this machine's: the room must count on serverTime, never on Date.now()
const SERVER_NOW = Date.parse("2024-03-01T08:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

const players = [
  { participantId: 1, userId: 1, speakerName: "An", isAI: false, side: 1, joinedAt: "" },
  { participantId: 2, userId: 2, speakerName: "Bình", isAI: false, side: 2, joinedAt: "" },
];

/** A competition room before the reveal: what a player gets. */
const hiddenSession = () =>
  ok({
    sessionId: 42,
    title: "Trận đấu giải",
    topic: "",
    motion: "",
    proGuide: "",
    conGuide: "",
    debateType: 4,
    currentStage: 1,
    currentTurnSide: 1,
    status: "Waiting",
    createdByUserId: 9,
    createdAt: "",
    participants: players,
    competitionId: 5,
    competitionMatchId: 101,
    isTopicHidden: true,
    serverTime: iso(SERVER_NOW),
  });

/** Right after the reveal: InProgress, preparing until turn 1. */
const revealedSession = (prepLeftSeconds: number) =>
  ok({
    sessionId: 42,
    title: "Tứ kết",
    topic: "AI có nên thay giáo viên?",
    motion: "AI có nên thay giáo viên?",
    proGuide: "Bảo vệ",
    conGuide: "Phản đối",
    debateType: 4,
    currentStage: 1,
    currentTurnSide: 1,
    status: "InProgress",
    createdByUserId: 9,
    createdAt: "",
    startedAt: iso(SERVER_NOW),
    participants: players,
    competitionId: 5,
    competitionMatchId: 101,
    isTopicHidden: false,
    isPreparing: true,
    preparationSeconds: 300,
    preparationEndsAt: iso(SERVER_NOW + prepLeftSeconds * 1000),
    currentTurn: { turnId: 1, stage: 1, side: 1, turnOrder: 1, timeLimitSeconds: 180, status: "Pending", startedAt: iso(SERVER_NOW + prepLeftSeconds * 1000) },
    serverTime: iso(SERVER_NOW),
  });

const matchContext = {
  competitionId: 5,
  matchId: 101,
  roundName: "Tứ kết",
  mySide: "PRO",
  isStaff: false,
  canReady: true,
  myReady: false,
  status: "Ready",
  competitionStatus: "Ongoing",
  checkIn: { proReady: false, conReady: false },
  proName: "An",
  conName: "Bình",
};

const renderRoom = async () => {
  const utils = render(
    <MemoryRouter initialEntries={["/debater/debate/42?mode=competition"]}>
      <Routes>
        <Route path="/debater/debate/:sessionId" element={<DebateRoom />} />
      </Routes>
    </MemoryRouter>
  );
  await act(async () => {});
  await act(async () => {});
  return utils;
};

const hubCallbacks: { current: Parameters<typeof debateHubService.connect>[1] | null } = { current: null };

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  mockGetSessionDetails.mockReset();
  mockGetCompetitionMatch.mockReset();
  mockGetCompetitionMatch.mockResolvedValue(ok(matchContext));
  hubCallbacks.current = null;
  vi.spyOn(debateHubService, "connect").mockImplementation(async (_id, cbs) => {
    hubCallbacks.current = cbs;
  });
  vi.spyOn(debateHubService, "disconnect").mockImplementation(async () => {});
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
});

describe("competition room before the reveal", () => {
  it("shows no topic, motion or side tasks: 'Đề sẽ được công bố…', the players and 0/2 ready", async () => {
    mockGetSessionDetails.mockResolvedValue(hiddenSession());
    await renderRoom();

    const panel = await screen.findByTestId("competition-ready-panel");
    expect(within(panel).getByTestId("hidden-topic-notice")).toHaveTextContent("Đề sẽ được công bố khi tất cả thí sinh sẵn sàng");
    expect(within(panel).getByTestId("ready-count")).toHaveTextContent("0/2 đã sẵn sàng");
    expect(within(panel).getByTestId("ready-player-1")).toHaveAttribute("data-ready", "false");
    expect(within(panel).getByTestId("ready-player-2")).toHaveTextContent("Bình");

    // The URL default motion and the placeholder never show as a topic; no "Kiến nghị", no side task, no briefing
    expect(screen.queryByText(/Mạng xã hội có gây hại/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Kiến nghị/)).not.toBeInTheDocument();
    expect(screen.queryByText("Bảo vệ")).not.toBeInTheDocument();
    expect(screen.getAllByText("Đề chưa công bố").length).toBeGreaterThan(0);
    // Nobody presses a start any more
    expect(screen.queryByText(/Chờ giám khảo bắt đầu|chờ chủ phòng bắt đầu|Ban tổ chức bắt đầu/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Bắt đầu trận/ })).not.toBeInTheDocument();
  });

  it("'Sẵn sàng' posts the check-in of the room's match and ticks me; it cannot be undone", async () => {
    mockGetSessionDetails.mockResolvedValue(hiddenSession());
    comp.checkInMatch.mockResolvedValue(ok({ matchId: 101, proReady: true, conReady: false, readyUserIds: [1], totalPlayers: 2 }));
    await renderRoom();

    fireEvent.click(await screen.findByRole("button", { name: "Sẵn sàng" }));
    await waitFor(() => expect(comp.checkInMatch).toHaveBeenCalledWith(5, 101));
    const panel = screen.getByTestId("competition-ready-panel");
    await waitFor(() => expect(within(panel).getByTestId("ready-player-1")).toHaveAttribute("data-ready", "true"));
    expect(within(panel).getByLabelText("An: đã sẵn sàng")).toBeInTheDocument();
    expect(within(panel).getByTestId("ready-count")).toHaveTextContent("1/2 đã sẵn sàng");
    expect(within(panel).getByText(/Đã sẵn sàng · Chờ các thí sinh khác/)).toBeInTheDocument();
    expect(within(panel).queryByRole("button", { name: "Sẵn sàng" })).not.toBeInTheDocument();

    // The other player through the hub: ✓ for them too
    act(() => creditHub.emitMatchCheckIn({ competitionId: 5, matchId: 101, userId: 2, proReady: true, conReady: true, readyUserIds: [1, 2], totalPlayers: 2 }));
    expect(within(panel).getByTestId("ready-player-2")).toHaveAttribute("data-ready", "true");
    expect(within(panel).getByTestId("ready-count")).toHaveTextContent("2/2 đã sẵn sàng");
  });

  it("Enter presses 'Sẵn sàng' (not while typing in a field)", async () => {
    mockGetSessionDetails.mockResolvedValue(hiddenSession());
    comp.checkInMatch.mockResolvedValue(ok({ readyUserIds: [1], totalPlayers: 2 }));
    await renderRoom();
    await screen.findByRole("button", { name: "Sẵn sàng" });

    const field = document.createElement("input");
    document.body.appendChild(field);
    fireEvent.keyDown(field, { key: "Enter" });
    expect(comp.checkInMatch).not.toHaveBeenCalled();
    field.remove();

    fireEvent.keyDown(document.body, { key: "Enter" });
    await waitFor(() => expect(comp.checkInMatch).toHaveBeenCalledTimes(1));
  });
});

describe("the reveal", () => {
  it("MatchTopicRevealed of this room refetches the session: the topic comes in and the clock counts on serverTime", async () => {
    mockGetSessionDetails.mockResolvedValue(hiddenSession());
    await renderRoom();
    await screen.findByTestId("competition-ready-panel");
    const reads = mockGetSessionDetails.mock.calls.length;

    // Another room's reveal changes nothing
    act(() =>
      creditHub.emitMatchTopicRevealed({
        competitionId: 5, matchId: 102, debateSessionId: 43, topicTitle: "Khác", revealedAt: iso(SERVER_NOW),
        preparationEndsAt: iso(SERVER_NOW + 300_000), prepSeconds: 300, turnSeconds: 180, serverTime: iso(SERVER_NOW),
      })
    );
    expect(mockGetSessionDetails.mock.calls.length).toBe(reads);

    mockGetSessionDetails.mockResolvedValue(revealedSession(300));
    await act(async () => {
      creditHub.emitMatchTopicRevealed({
        competitionId: 5, matchId: 101, debateSessionId: 42, topicTitle: "AI", motion: "AI có nên thay giáo viên?", revealedAt: iso(SERVER_NOW),
        preparationEndsAt: iso(SERVER_NOW + 300_000), prepSeconds: 300, turnSeconds: 180, serverTime: iso(SERVER_NOW),
      });
    });
    await act(async () => {});
    expect(mockGetSessionDetails.mock.calls.length).toBeGreaterThan(reads);

    const card = await screen.findByTestId("topic-reveal-card");
    expect(within(card).getByTestId("revealed-motion")).toHaveTextContent("AI có nên thay giáo viên?");
    // 5 minutes on the server clock, although this machine's clock is years later
    expect(within(card).getByTestId("prep-clock").textContent).toMatch(/^0[45]:\d{2}$/);
    expect(within(card).getByRole("timer")).toHaveAccessibleName(/Thời gian chuẩn bị còn 0[45]:\d{2}/);
    expect(screen.queryByTestId("competition-ready-panel")).not.toBeInTheDocument();
    expect(screen.queryByTestId("prep-starting-banner")).not.toBeInTheDocument();
  });

  it("SessionStarted of the room hub also reveals it", async () => {
    mockGetSessionDetails.mockResolvedValue(hiddenSession());
    await renderRoom();
    await screen.findByTestId("competition-ready-panel");
    mockGetSessionDetails.mockResolvedValue(revealedSession(120));
    await act(async () => {
      hubCallbacks.current?.onSessionStarted?.({} as never);
    });
    await act(async () => {});
    expect(await screen.findByTestId("topic-reveal-card")).toHaveTextContent("AI có nên thay giáo viên?");
  });

  it("the last 10 seconds: 'Chuẩn bị bắt đầu' counting down, read out at once", async () => {
    mockGetSessionDetails.mockResolvedValue(revealedSession(8));
    await renderRoom();
    const banner = await screen.findByTestId("prep-starting-banner");
    expect(banner).toHaveAttribute("aria-live", "assertive");
    expect(banner).toHaveTextContent("Chuẩn bị bắt đầu");
    expect(banner).toHaveTextContent(/[78]/);
  });

  it("more than 10 seconds left: no banner yet", async () => {
    mockGetSessionDetails.mockResolvedValue(revealedSession(45));
    await renderRoom();
    await screen.findByTestId("topic-reveal-card");
    expect(screen.queryByTestId("prep-starting-banner")).not.toBeInTheDocument();
  });
});

describe("Thời gian trận (organizer)", () => {
  const timing = (over: Partial<MatchTimingResponse> = {}): MatchTimingResponse => ({
    matchId: 101,
    prepSeconds: null,
    turnSeconds: null,
    effectivePrepSeconds: 300,
    effectiveTurnSeconds: 180,
    locked: false,
    ...over,
  });

  it("reads mm:ss and checks the bounds", () => {
    expect(clockToSeconds("4:30")).toBe(270);
    expect(clockToSeconds("7")).toBe(420);
    expect(clockToSeconds("abc")).toBeNull();
    expect(timingFieldError("0:30", MATCH_PREP_RANGE)).toMatch(/1:00–15:00/);
    expect(timingFieldError("16:00", MATCH_PREP_RANGE)).toMatch(/1:00–15:00/);
    expect(timingFieldError("5:00", MATCH_PREP_RANGE)).toBe("");
  });

  it("own times are sent in seconds; 'Theo mặc định giải' sends null", async () => {
    comp.setMatchTiming.mockResolvedValue(ok(timing({ prepSeconds: 420, turnSeconds: 150, effectivePrepSeconds: 420, effectiveTurnSeconds: 150 })));
    render(<MatchTimingSection competitionId={5} matchId={101} initial={timing()} />);

    const defaultBox = screen.getByRole("checkbox", { name: /Theo mặc định giải/ });
    expect(defaultBox).toBeChecked();
    expect(screen.getByLabelText("Chuẩn bị")).toBeDisabled();
    fireEvent.click(defaultBox);
    fireEvent.change(screen.getByLabelText("Chuẩn bị"), { target: { value: "7:00" } });
    fireEvent.change(screen.getByLabelText("Mỗi lượt"), { target: { value: "2:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thời gian" }));
    await waitFor(() => expect(comp.setMatchTiming).toHaveBeenCalledWith(5, 101, { prepSeconds: 420, turnSeconds: 150, turnPrepSeconds: null }));
    expect(await screen.findByText("Đã lưu")).toBeInTheDocument();

    comp.setMatchTiming.mockResolvedValue(ok(timing()));
    fireEvent.click(screen.getByRole("checkbox", { name: /Theo mặc định giải/ }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu thời gian" }));
    await waitFor(() => expect(comp.setMatchTiming).toHaveBeenLastCalledWith(5, 101, { prepSeconds: null, turnSeconds: null, turnPrepSeconds: null }));
  });

  it("out of range is blocked before sending", async () => {
    render(<MatchTimingSection competitionId={5} matchId={101} initial={timing()} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Theo mặc định giải/ }));
    fireEvent.change(screen.getByLabelText("Chuẩn bị"), { target: { value: "20:00" } });
    fireEvent.change(screen.getByLabelText("Mỗi lượt"), { target: { value: "0:30" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thời gian" }));
    expect(comp.setMatchTiming).not.toHaveBeenCalled();
    expect(screen.getByText("Chọn trong khoảng 1:00–15:00.")).toBeInTheDocument();
    expect(screen.getByText("Chọn trong khoảng 1:00–10:00.")).toBeInTheDocument();
    expect(screen.getByLabelText("Chuẩn bị")).toHaveAttribute("aria-invalid", "true");
  });

  it("locked once the topic is revealed: everything off with the note", () => {
    render(<MatchTimingSection competitionId={5} matchId={101} initial={timing({ prepSeconds: 420, locked: true })} />);
    expect(screen.getByLabelText("Chuẩn bị")).toBeDisabled();
    expect(screen.getByLabelText("Mỗi lượt")).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /Theo mặc định giải/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Lưu thời gian" })).not.toBeInTheDocument();
    expect(screen.getByTestId("timing-locked-note")).toHaveTextContent("Đã khóa vì đề đã công bố.");
  });

  it("a 409 from the server locks it", async () => {
    comp.setMatchTiming.mockRejectedValue({ status: 409, message: "locked" });
    comp.getMatchDetail.mockResolvedValue(ok({ matchId: 101, status: "Ongoing", timing: timing({ locked: true }) }));
    render(<MatchTimingSection competitionId={5} matchId={101} initial={timing()} />);
    fireEvent.click(screen.getByRole("button", { name: "Lưu thời gian" }));
    expect(await screen.findByTestId("timing-locked-note")).toBeInTheDocument();
    expect(screen.getByLabelText("Chuẩn bị")).toBeDisabled();
  });

  it("per-turn preparation: always sends all three; 'Theo giải (x giây)' sends null, an own value its seconds", async () => {
    comp.setMatchTiming.mockResolvedValue(ok(timing({ turnPrepSeconds: 0, effectiveTurnPrepSeconds: 0 })));
    render(<MatchTimingSection competitionId={5} matchId={101} initial={timing({ effectiveTurnPrepSeconds: 45 })} defaultTurnPrepSeconds={45} />);
    const select = screen.getByLabelText("Chuẩn bị mỗi lượt");
    expect(select).toHaveValue("");
    expect(within(select).getByRole("option", { name: "Theo giải (45 giây)" })).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "Không chuẩn bị, nói ngay" })).toBeInTheDocument();

    fireEvent.change(select, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thời gian" }));
    await waitFor(() => expect(comp.setMatchTiming).toHaveBeenCalledWith(5, 101, { prepSeconds: null, turnSeconds: null, turnPrepSeconds: 0 }));
    expect(await screen.findByTestId("match-timing-summary")).toHaveTextContent("Chuẩn bị mỗi lượt không, nói ngay");

    comp.setMatchTiming.mockResolvedValue(ok(timing({ effectiveTurnPrepSeconds: 45 })));
    fireEvent.change(screen.getByLabelText("Chuẩn bị mỗi lượt"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thời gian" }));
    await waitFor(() => expect(comp.setMatchTiming).toHaveBeenLastCalledWith(5, 101, { prepSeconds: null, turnSeconds: null, turnPrepSeconds: null }));
  });

  it("the per-turn preparation is locked with the rest once the topic is revealed", () => {
    render(<MatchTimingSection competitionId={5} matchId={101} initial={timing({ locked: true, turnPrepSeconds: 30 })} />);
    expect(screen.getByLabelText("Chuẩn bị mỗi lượt")).toBeDisabled();
    expect(screen.getByLabelText("Chuẩn bị mỗi lượt")).toHaveValue("30");
  });

  it("reads the match timing itself when not given", async () => {
    comp.getMatchDetail.mockResolvedValue(ok({ matchId: 101, status: "Ready", isTopicHidden: true, timing: timing({ turnSeconds: 240, effectiveTurnSeconds: 240 }) }));
    render(<MatchTimingSection competitionId={5} matchId={101} />);
    await waitFor(() => expect(screen.getByLabelText("Mỗi lượt")).toHaveValue("4:00"));
    expect(comp.getMatchDetail).toHaveBeenCalledWith(5, 101);
    expect(screen.getByRole("checkbox", { name: /Theo mặc định giải/ })).not.toBeChecked();
  });
});

describe("competition form: default match times", () => {
  const renderModal = () =>
    render(
      <MemoryRouter>
        <CompetitionFormModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} />
      </MemoryRouter>
    );

  it("sends the minutes as seconds", async () => {
    comp.createCompetition.mockResolvedValue(ok({ competitionId: 1 }));
    renderModal();
    fireEvent.change(screen.getByPlaceholderText(/Giải Tranh Biện Sinh Viên Toàn Quốc/), { target: { value: "Giải mới" } });
    expect(screen.getByLabelText(/Thời gian chuẩn bị mặc định/)).toHaveValue(5);
    expect(screen.getByLabelText(/Thời gian mỗi lượt/)).toHaveValue(3);
    fireEvent.change(screen.getByLabelText(/Thời gian chuẩn bị mặc định/), { target: { value: "8" } });
    fireEvent.change(screen.getByLabelText(/Thời gian mỗi lượt/), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo cuộc thi" }));
    await waitFor(() => expect(comp.createCompetition).toHaveBeenCalledTimes(1));
    expect(comp.createCompetition.mock.calls[0][0]).toMatchObject({ matchPrepSeconds: 480, matchTurnSeconds: 240 });
  });

  it("sends matchTurnPrepSeconds: 60 by default, 0 for 'Không chuẩn bị, nói ngay'", async () => {
    comp.createCompetition.mockResolvedValue(ok({ competitionId: 1 }));
    renderModal();
    fireEvent.change(screen.getByPlaceholderText(/Giải Tranh Biện Sinh Viên Toàn Quốc/), { target: { value: "Giải mới" } });
    const select = screen.getByLabelText(/Chuẩn bị trước mỗi lượt/);
    expect(select).toHaveValue("60");
    expect(within(select).getByRole("option", { name: "1:15" })).toHaveValue("75");
    expect(within(select).getAllByRole("option")).toHaveLength(21); // 0, 15, …, 300
    fireEvent.change(select, { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Tạo cuộc thi" }));
    await waitFor(() => expect(comp.createCompetition).toHaveBeenCalledTimes(1));
    expect(comp.createCompetition.mock.calls[0][0]).toMatchObject({ matchTurnPrepSeconds: 0 });
  });

  it("editing: PATCH carries matchTurnPrepSeconds when it changed; a BE error shows under the field", async () => {
    comp.patchCompetition.mockRejectedValue({ status: 400, message: "Dữ liệu không hợp lệ", errors: { MatchTurnPrepSeconds: ["Phải từ 0 đến 300 giây."] } });
    const edit = {
      competitionId: 7,
      title: "Giải cũ",
      competitionType: "INDIVIDUAL",
      registrationStart: "2030-01-01T00:00:00Z",
      registrationEnd: "2030-01-05T00:00:00Z",
      startDate: "2030-01-10T00:00:00Z",
      isPublic: true,
      matchTurnPrepSeconds: 60,
    };
    render(
      <MemoryRouter>
        <CompetitionFormModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} competitionToEdit={edit as never} />
      </MemoryRouter>
    );
    fireEvent.change(screen.getByLabelText(/Chuẩn bị trước mỗi lượt/), { target: { value: "120" } });
    fireEvent.submit(screen.getByLabelText(/Chuẩn bị trước mỗi lượt/).closest("form") as HTMLFormElement);
    await waitFor(() => expect(comp.patchCompetition).toHaveBeenCalledTimes(1));
    expect(comp.patchCompetition.mock.calls[0][1]).toMatchObject({ matchTurnPrepSeconds: 120 });
    expect(await screen.findByText("Phải từ 0 đến 300 giây.")).toBeInTheDocument();
  });

  it("editing a competition stored at 90 s: saving another field does not turn it into 2 minutes", async () => {
    comp.patchCompetition.mockResolvedValue(ok({ competitionId: 7 }));
    const edit = {
      competitionId: 7,
      title: "Giải cũ",
      competitionType: "INDIVIDUAL",
      registrationStart: "2030-01-01T00:00:00Z",
      registrationEnd: "2030-01-05T00:00:00Z",
      startDate: "2030-01-10T00:00:00Z",
      isPublic: true,
      matchPrepSeconds: 90,
      matchTurnSeconds: 150,
      matchTurnPrepSeconds: 60,
    };
    render(
      <MemoryRouter>
        <CompetitionFormModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} competitionToEdit={edit as never} />
      </MemoryRouter>
    );
    expect(screen.getByText(/Hiện tại 1:30, giữ nguyên nếu không đổi/)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Giải Tranh Biện Sinh Viên Toàn Quốc/), { target: { value: "Giải đổi tên" } });
    fireEvent.submit(screen.getByLabelText(/Chuẩn bị trước mỗi lượt/).closest("form") as HTMLFormElement);
    await waitFor(() => expect(comp.patchCompetition).toHaveBeenCalledTimes(1));
    const body = comp.patchCompetition.mock.calls[0][1] as Record<string, unknown>;
    expect(body).toMatchObject({ title: "Giải đổi tên" });
    expect(body).not.toHaveProperty("matchPrepSeconds");
    expect(body).not.toHaveProperty("matchTurnSeconds");
  });

  it("blocks values outside 1–15 and 1–10 minutes", () => {
    renderModal();
    fireEvent.change(screen.getByPlaceholderText(/Giải Tranh Biện Sinh Viên Toàn Quốc/), { target: { value: "Giải mới" } });
    fireEvent.change(screen.getByLabelText(/Thời gian chuẩn bị mặc định/), { target: { value: "16" } });
    fireEvent.change(screen.getByLabelText(/Thời gian mỗi lượt/), { target: { value: "0" } });
    // The browser's own min/max check stops the click first; the form's check is the one behind it
    const field = screen.getByLabelText(/Thời gian chuẩn bị mặc định/) as HTMLInputElement;
    expect(field.checkValidity()).toBe(false);
    fireEvent.submit(field.form as HTMLFormElement);
    expect(comp.createCompetition).not.toHaveBeenCalled();
    expect(screen.getByText("Nhập số phút từ 1 đến 15.")).toBeInTheDocument();
    expect(screen.getByText("Nhập số phút từ 1 đến 10.")).toBeInTheDocument();
  });
});
