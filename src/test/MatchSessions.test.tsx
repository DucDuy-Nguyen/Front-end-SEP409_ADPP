import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import MatchSessionCard from "../pages/organizer/Sessions/MatchSessionCard";
import SessionsBoard from "../pages/organizer/Sessions/SessionsBoard";
import MatchWatch from "../pages/organizer/Sessions/MatchWatch";
import CompetitionReadyPanel from "../components/competition/room/CompetitionReadyPanel";
import { applyCheckIn, applyPresence, sessionBanner } from "../pages/organizer/Sessions/sessionLogic";
import { creditHub } from "../services/creditHub";
import { formatMatchTime } from "../utils/competitionTime";
import organizerApi from "../api/organizerApi";
import competitionApi from "../api/competitionApi";
import debateApi from "../api/debateApi";
import type { CompetitionMatchContext, MatchSession, MatchSessionSide } from "../types";

vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ user: { userId: 1, fullName: "BTC" }, isAuthenticated: true }) }));
vi.mock("../api/organizerApi", () => ({ default: { getSessions: vi.fn() } }));
vi.mock("../api/competitionApi", () => ({
  default: { checkInMatch: vi.fn(), forfeitMatch: vi.fn(), prepareDebate: vi.fn(), getMatchDetail: vi.fn(), setMatchTiming: vi.fn() },
}));
vi.mock("../api/debateApi", () => ({
  default: { getCompetitionMatch: vi.fn(), getSessionDetails: vi.fn(), getTranscript: vi.fn(), startDebateSession: vi.fn() },
}));
vi.mock("../api/topicApi", () => ({ default: { getAll: vi.fn().mockResolvedValue({ success: true, data: { items: [] } }) } }));
vi.mock("../services/debateHub", () => ({
  debateHubService: { connect: vi.fn().mockResolvedValue(undefined), disconnect: vi.fn().mockResolvedValue(undefined) },
}));

const org = vi.mocked(organizerApi);
const comp = vi.mocked(competitionApi);
const debate = vi.mocked(debateApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;
const inMinutes = (min: number) => new Date(Date.now() + min * 60_000).toISOString();

const side = (s: "PRO" | "CON", userId: number, name: string, online = false, ready = false): MatchSessionSide => ({
  side: s,
  displayName: name,
  ready,
  online,
  players: [{ userId, fullName: name, online, ready }],
});

const session = (over: Partial<MatchSession> = {}): MatchSession => ({
  matchId: 101,
  roundNumber: 1,
  roundName: "Tứ kết",
  bracketPosition: 1,
  status: "Ready",
  scheduledAt: inMinutes(20),
  checkInDeadline: inMinutes(30),
  debateSessionId: 900,
  debateSessionStatus: "Waiting",
  pro: side("PRO", 11, "An"),
  con: side("CON", 12, "Bình"),
  bothReady: false,
  bothOnline: false,
  canPrepare: false,
  canStart: false,
  canForfeit: false,
  canWatch: false,
  ...over,
});

const card = (m: MatchSession) =>
  render(
    <MemoryRouter>
      <MatchSessionCard competitionId={5} match={m} now={Date.now()} onPrepare={vi.fn()} onStart={vi.fn()} onForfeit={vi.fn()} />
    </MemoryRouter>
  );

describe("sessions board: a finished match lights its winner", () => {
  it("Completed: the winning side is lit with 'Thắng' and its score, the other steps back", () => {
    card(
      session({
        status: "Completed",
        debateSessionStatus: "Completed",
        pro: { ...side("PRO", 11, "An"), isWinner: false, finalScore: 30 },
        con: { ...side("CON", 12, "Bình"), isWinner: true, finalScore: 42.5 },
      })
    );
    const con = screen.getByTestId("side-CON");
    const pro = screen.getByTestId("side-PRO");
    expect(con).toHaveAttribute("data-winner", "true");
    expect(within(con).getByTestId("winner-badge")).toHaveTextContent("Thắng");
    expect(within(con).getByTestId("score-CON")).toHaveTextContent("42,5");
    expect(pro).not.toHaveAttribute("data-winner");
    expect(within(pro).queryByTestId("winner-badge")).toBeNull();
    expect(pro.className).toContain("opacity-60");
  });

  it("a forfeit: the winner is lit without a score", () => {
    card(
      session({
        status: "Completed",
        decisionType: "FORFEIT",
        pro: { ...side("PRO", 11, "An"), isWinner: true, finalScore: null },
        con: { ...side("CON", 12, "Bình"), isWinner: false, finalScore: null },
      })
    );
    expect(within(screen.getByTestId("side-PRO")).getByTestId("winner-badge")).toBeInTheDocument();
    expect(screen.queryByTestId("score-PRO")).toBeNull();
  });

  it("not finished yet (Evaluating): nobody is lit", () => {
    card(session({ status: "Evaluating", pro: { ...side("PRO", 11, "An"), isWinner: false }, con: { ...side("CON", 12, "Bình"), isWinner: false } }));
    expect(screen.queryByTestId("winner-badge")).toBeNull();
    expect(screen.getByTestId("side-PRO")).not.toHaveAttribute("data-winner");
  });
});

describe("sessions board: banner by state", () => {
  it("nobody in → wait for players; one side in → wait for the other; both in → wait for ready", () => {
    expect(sessionBanner(session())?.text).toBe("Chờ thí sinh vào phòng");
    expect(sessionBanner(session({ pro: side("PRO", 11, "An", true) }))?.text).toBe("Chờ Bình");
    expect(sessionBanner(session({ con: side("CON", 12, "Bình", true) }))?.text).toBe("Chờ An");
    expect(
      sessionBanner(session({ pro: side("PRO", 11, "An", true), con: side("CON", 12, "Bình", true), bothOnline: true }))?.text
    ).toBe("Chờ thí sinh bấm Sẵn sàng");
  });

  it("both ready → green; past the deadline with nobody ready → orange", () => {
    expect(sessionBanner(session({ bothReady: true }))).toEqual({ tone: "success", text: "Tất cả đã sẵn sàng — đang công bố đề" });
    expect(sessionBanner(session({ checkInDeadline: inMinutes(-1) }))).toEqual({
      tone: "warning",
      text: "Cả hai vắng mặt – cần giám khảo quyết định",
    });
    // No room yet or the match is over: no banner
    expect(sessionBanner(session({ debateSessionId: null }))).toBeNull();
    expect(sessionBanner(session({ status: "Completed" }))).toBeNull();
  });

  it("presence and check-in events update players and sides", () => {
    const online = applyPresence(session(), [11, 12]);
    expect(online.bothOnline).toBe(true);
    expect(online.pro?.players[0].online).toBe(true);
    const ready = applyCheckIn(online, { userId: 11, proReady: true, conReady: false });
    expect(ready.pro?.ready).toBe(true);
    expect(ready.pro?.players[0].ready).toBe(true);
    expect(ready.con?.players[0].ready).toBe(false);
  });
});

describe("sessions board: card actions follow the flags", () => {
  it("all ready but still Waiting (canStart): green banner, no start button, only the 'Công bố đề' retry", () => {
    const onStart = vi.fn();
    render(
      <MemoryRouter>
        <MatchSessionCard
          competitionId={5}
          match={session({ bothReady: true, canStart: true, pro: side("PRO", 11, "An", true, true), con: side("CON", 12, "Bình", true, true) })}
          now={Date.now()}
          onPrepare={vi.fn()}
          onStart={onStart}
          onForfeit={vi.fn()}
        />
      </MemoryRouter>
    );
    const banner = screen.getByTestId("session-banner");
    expect(banner).toHaveAttribute("data-tone", "success");
    expect(banner).toHaveTextContent("Tất cả đã sẵn sàng — đang công bố đề");
    expect(screen.queryByRole("button", { name: /Bắt đầu/ })).not.toBeInTheDocument();
    expect(screen.getByTestId("ready-wait-step")).toHaveTextContent("Đã chuẩn bị — chờ thí sinh sẵn sàng (2/2)");
    fireEvent.click(screen.getByRole("button", { name: "Công bố đề" }));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("An: trong phòng")).toBeInTheDocument();
    expect(screen.getByLabelText("Bình: đã sẵn sàng")).toBeInTheDocument();
  });

  it("no flags → no actions; a prepared room shows who is ready (x/y)", () => {
    card(session({ pro: side("PRO", 11, "An", true, true) }));
    expect(screen.getByTestId("ready-wait-step")).toHaveTextContent("Đã chuẩn bị — chờ thí sinh sẵn sàng (1/2)");
    expect(screen.queryByRole("button", { name: /Bắt đầu/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Công bố đề" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Chuẩn bị phiên" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Quan sát/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xử thua…" })).not.toBeInTheDocument();
  });

  it("canPrepare, canWatch, canForfeit and Evaluating each show their action (Chấm điểm: the assigned judge only)", () => {
    render(
      <MemoryRouter>
        <MatchSessionCard
          competitionId={5}
          match={session({ canPrepare: true, canWatch: true, canForfeit: true, status: "Evaluating", debateSessionStatus: "Completed", assignedJudgeUserId: 8 })}
          now={Date.now()}
          onPrepare={vi.fn()}
          onStart={vi.fn()}
          onForfeit={vi.fn()}
          myUserId={8}
        />
      </MemoryRouter>
    );
    expect(screen.getByRole("button", { name: "Chuẩn bị phiên" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Quan sát/ })).toHaveAttribute("href", "/organizer/sessions/900/watch");
    expect(screen.getByRole("link", { name: "Chấm điểm" })).toHaveAttribute("href", "/organizer/competitions/5/matches/101/review");
    expect(screen.getByRole("button", { name: "Xử thua…" })).toBeInTheDocument();
  });

  it("the owner gets no 'Chấm điểm', and a match without a judge says it needs one", () => {
    render(
      <MemoryRouter>
        <MatchSessionCard
          competitionId={5}
          match={session({ status: "Evaluating", debateSessionStatus: "Completed", assignedJudgeUserId: null })}
          now={Date.now()}
          onPrepare={vi.fn()}
          onStart={vi.fn()}
          onForfeit={vi.fn()}
          myUserId={1}
          isOwner
        />
      </MemoryRouter>
    );
    expect(screen.queryByRole("link", { name: "Chấm điểm" })).not.toBeInTheDocument();
    expect(screen.getByTestId("no-judge-101")).toHaveTextContent("Chưa có giám khảo – cần phân công trước khi chốt kết quả");
  });

  it("past the deadline with both absent: orange banner", () => {
    card(session({ checkInDeadline: inMinutes(-2), canForfeit: true }));
    const banner = screen.getByTestId("session-banner");
    expect(banner).toHaveAttribute("data-tone", "warning");
    expect(banner).toHaveTextContent("Cả hai vắng mặt – cần giám khảo quyết định");
  });
});

describe("sessions board: realtime", () => {
  beforeEach(() => vi.clearAllMocks());

  const board = (m: MatchSession) =>
    ok({ competitionId: 5, title: "Giải mùa thu", status: "Ongoing", forfeitAfterMinutes: 10, myRole: "Owner", serverTime: new Date().toISOString(), matches: [m] });

  it("header shows the rule; BothReady says the topic is being revealed; 'Công bố đề' opens the retry confirm", async () => {
    org.getSessions.mockResolvedValue(board(session({ canStart: true })));
    render(
      <MemoryRouter>
        <SessionsBoard competitionId={5} />
      </MemoryRouter>
    );
    expect(await screen.findByText("Vắng quá 10 phút bị xử thua")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Giải mùa thu" })).toBeInTheDocument();

    act(() => creditHub.emitMatchPresence({ matchId: 101, onlineUserIds: [11] }));
    expect(screen.getByLabelText("An: trong phòng")).toBeInTheDocument();
    expect(screen.getByTestId("session-banner")).toHaveTextContent("Chờ Bình");

    act(() => creditHub.emitMatchBothReady({ matchId: 101 }));
    const toast = await screen.findByText("Tứ kết · Trận 1: tất cả đã sẵn sàng, đề đang được công bố");
    expect(screen.getByTestId("session-card-101")).toHaveAttribute("data-highlighted", "true");
    const toastBox = toast.closest("[role=status]") as HTMLElement;
    expect(within(toastBox).getByRole("link", { name: "Quan sát" })).toHaveAttribute("href", "/organizer/sessions/900/watch");
    expect(within(toastBox).queryByRole("button", { name: /Bắt đầu/ })).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId("session-card-101")).getByRole("button", { name: "Công bố đề" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("đã sẵn sàng nhưng đề chưa được công bố");
  });

  it("an event of another competition's match is ignored", async () => {
    org.getSessions.mockResolvedValue(board(session()));
    render(
      <MemoryRouter>
        <SessionsBoard competitionId={5} />
      </MemoryRouter>
    );
    await screen.findByTestId("session-card-101");
    act(() => creditHub.emitMatchBothReady({ matchId: 999 }));
    expect(screen.queryByText(/tất cả đã sẵn sàng/)).not.toBeInTheDocument();
  });
});

describe("player room: Chuẩn bị thi đấu", () => {
  beforeEach(() => vi.clearAllMocks());

  const ctx = (over: Partial<CompetitionMatchContext> = {}): CompetitionMatchContext => ({
    competitionId: 5,
    matchId: 101,
    roundName: "Tứ kết",
    scheduledAt: inMinutes(10),
    checkInDeadline: inMinutes(20),
    mySide: "PRO",
    isStaff: false,
    canReady: true,
    myReady: false,
    checkIn: { proReady: false, conReady: false },
    proName: "An",
    conName: "Bình",
    ...over,
  });

  it("Sẵn sàng posts the check-in, then waits for the others, then says the topic is coming (never 'wait for the organizer')", async () => {
    debate.getCompetitionMatch.mockResolvedValue(ok(ctx()));
    comp.checkInMatch.mockResolvedValue(ok({}));
    render(<CompetitionReadyPanel sessionId={900} waiting />);
    fireEvent.click(await screen.findByRole("button", { name: "Sẵn sàng" }));
    await waitFor(() => expect(comp.checkInMatch).toHaveBeenCalledWith(5, 101));
    expect(await screen.findByText(/Đã sẵn sàng · Chờ các thí sinh khác/)).toBeInTheDocument();
    expect(screen.getByLabelText("PRO: đã sẵn sàng")).toBeInTheDocument();

    act(() => creditHub.emitMatchCheckIn({ matchId: 101, userId: 12, proReady: true, conReady: true }));
    expect(screen.getByText(/Đang công bố đề…/)).toBeInTheDocument();
    expect(screen.queryByText(/Ban tổ chức bắt đầu|giám khảo bắt đầu/)).not.toBeInTheDocument();
  });

  const reason = () => screen.getByTestId("ready-reason");
  const button = () => screen.getByRole("button", { name: "Sẵn sàng" });

  it("before check-in opens: button shown but off, with the local opening time and a countdown", async () => {
    const opensAt = inMinutes(10);
    debate.getCompetitionMatch.mockResolvedValue(ok(ctx({ canReady: false, checkIn: { proReady: false, conReady: false, opensAt, deadline: inMinutes(30) } })));
    render(<CompetitionReadyPanel sessionId={900} waiting />);
    await screen.findByTestId("competition-ready-panel");
    expect(button()).toBeDisabled();
    expect(reason()).toHaveAttribute("data-state", "notOpen");
    expect(reason()).toHaveTextContent(`Mở check-in lúc ${formatMatchTime(opensAt)}`);
    expect(reason()).toHaveTextContent(/còn (09:5\d|10:00)/);
  });

  it("past the deadline: orange banner, button off", async () => {
    const deadline = inMinutes(-3);
    debate.getCompetitionMatch.mockResolvedValue(ok(ctx({ canReady: false, checkInDeadline: deadline })));
    render(<CompetitionReadyPanel sessionId={900} waiting />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      `Đã quá hạn có mặt (${formatMatchTime(deadline)}). Liên hệ Ban tổ chức để dời lịch.`
    );
    expect(button()).toBeDisabled();
  });

  it("match not Ready or competition not Ongoing: 'Trận chưa sẵn sàng để check-in'", async () => {
    debate.getCompetitionMatch.mockResolvedValue(ok(ctx({ canReady: false, status: "Scheduled" })));
    const { unmount } = render(<CompetitionReadyPanel sessionId={900} waiting />);
    await screen.findByTestId("competition-ready-panel");
    expect(reason()).toHaveTextContent("Trận chưa sẵn sàng để check-in");
    expect(button()).toBeDisabled();
    unmount();

    debate.getCompetitionMatch.mockResolvedValue(ok(ctx({ canReady: false, competitionStatus: "RegistrationClosed" })));
    render(<CompetitionReadyPanel sessionId={901} waiting />);
    await screen.findByTestId("competition-ready-panel");
    expect(reason()).toHaveTextContent("Trận chưa sẵn sàng để check-in");
  });

  it("open: the countdown to the deadline turns red under 5 minutes", async () => {
    debate.getCompetitionMatch.mockResolvedValue(ok(ctx({ checkInDeadline: inMinutes(4) })));
    render(<CompetitionReadyPanel sessionId={900} waiting />);
    await screen.findByTestId("competition-ready-panel");
    expect(button()).toBeEnabled();
    const countdown = screen.getByText(/để xác nhận có mặt/);
    expect(countdown).toHaveClass("text-ap-danger");
  });

  it("asks again every 30 s: the button turns on when check-in opens", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    try {
      debate.getCompetitionMatch
        .mockResolvedValueOnce(ok(ctx({ canReady: false })))
        .mockResolvedValue(ok(ctx({ canReady: true })));
      render(<CompetitionReadyPanel sessionId={900} waiting />);
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(button()).toBeDisabled();
      expect(reason()).toHaveAttribute("data-state", "unavailable");
      await act(() => vi.advanceTimersByTimeAsync(30_000));
      expect(debate.getCompetitionMatch).toHaveBeenCalledTimes(2);
      expect(button()).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("hides once the session leaves Waiting; nothing for a non-competition room", async () => {
    debate.getCompetitionMatch.mockResolvedValue(ok(ctx()));
    const { rerender } = render(<CompetitionReadyPanel sessionId={900} waiting />);
    await screen.findByTestId("competition-ready-panel");
    rerender(<CompetitionReadyPanel sessionId={900} waiting={false} />);
    expect(screen.queryByTestId("competition-ready-panel")).not.toBeInTheDocument();

    debate.getCompetitionMatch.mockResolvedValue(ok(null));
    render(<CompetitionReadyPanel sessionId={901} waiting />);
    await waitFor(() => expect(debate.getCompetitionMatch).toHaveBeenCalledWith(901));
    expect(screen.queryByTestId("competition-ready-panel")).not.toBeInTheDocument();
  });

  it("staff who are not players are sent to watch mode", async () => {
    const onStaff = vi.fn();
    debate.getCompetitionMatch.mockResolvedValue(ok(ctx({ mySide: null, isStaff: true, canReady: false })));
    render(<CompetitionReadyPanel sessionId={900} waiting onStaff={onStaff} />);
    await waitFor(() => expect(onStaff).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("competition-ready-panel")).not.toBeInTheDocument();
  });
});

describe("watch mode", () => {
  beforeEach(() => vi.clearAllMocks());

  it("is read-only: header names both sides, no input, no send", async () => {
    debate.getSessionDetails.mockResolvedValue(
      ok({
        sessionId: 900,
        title: "Trận 1",
        topic: "Mạng xã hội",
        debateType: 2,
        currentStage: 1,
        currentTurnSide: 1,
        status: "InProgress",
        createdByUserId: 1,
        createdAt: "",
        participants: [
          { participantId: 1, userId: 11, speakerName: "An", isAI: false, side: 1, joinedAt: "" },
          { participantId: 2, userId: 12, speakerName: "Bình", isAI: false, side: 2, joinedAt: "" },
        ],
      })
    );
    debate.getTranscript.mockResolvedValue(
      ok({
        sessionId: 900,
        title: "",
        topic: "",
        status: 2,
        arguments: [{ argumentId: 1, turnOrder: 1, stage: 1, side: 1, userId: 11, speakerName: "An", isAI: false, content: "Luận điểm mở đầu", submittedAt: "" }],
      })
    );
    debate.getCompetitionMatch.mockResolvedValue(ok({ competitionId: 5, matchId: 101, mySide: null, isStaff: true, proName: "An", conName: "Bình" }));

    const { container } = render(
      <MemoryRouter initialEntries={["/organizer/sessions/900/watch"]}>
        <Routes>
          <Route path="/organizer/sessions/:sessionId/watch" element={<MatchWatch />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole("heading", { name: /Đang quan sát · An vs Bình/ })).toBeInTheDocument();
    expect(await screen.findByText("Luận điểm mở đầu")).toBeInTheDocument();
    // Opened directly: back to the competition's "Phiên thi đấu" tab
    expect(screen.getByRole("link", { name: "Quay lại Phiên thi đấu" })).toHaveAttribute("href", "/organizer/competitions/5/sessions");
    // Nothing that speaks or sends: the only fields are the organizer's "Thời gian trận"
    const timing = screen.getByTestId("match-timing");
    const fields = [...container.querySelectorAll("input, textarea, select, [contenteditable=true]")].filter((el) => !timing.contains(el));
    expect(fields).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /Gửi|Nói|Ghi âm/ })).not.toBeInTheDocument();
    // Cameras of both debaters, watch only: no switch of my own
    expect(screen.getByTestId("room-video-grid")).toBeInTheDocument();
    expect(screen.getByTestId("video-tile-11")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /camera|mic gửi/i })).not.toBeInTheDocument();
    // In progress: no waiting panel
    expect(screen.queryByTestId("watch-waiting-panel")).not.toBeInTheDocument();
  });

  it("each turn: 'Chuẩn bị · CON' with its minute, then 'Đang nói · CON' with the turn's time", async () => {
    const t0 = Date.now();
    // A server time without "Z" (UTC): read with parseApiDate
    const utc = (ms: number) => new Date(ms).toISOString().replace("Z", "");
    const base = {
      sessionId: 900,
      title: "Trận 1",
      topic: "Mạng xã hội",
      debateType: 2,
      currentStage: 1,
      currentTurnSide: 2,
      status: "InProgress",
      createdByUserId: 1,
      createdAt: "",
      serverTime: utc(t0),
      participants: [
        { participantId: 1, userId: 11, speakerName: "An", isAI: false, side: 1, joinedAt: "" },
        { participantId: 2, userId: 12, speakerName: "Bình", isAI: false, side: 2, joinedAt: "" },
      ],
    };
    debate.getSessionDetails.mockResolvedValue(
      ok({
        ...base,
        isPreparing: true,
        preparationEndsAt: utc(t0 + 45_000),
        currentTurn: { turnId: 2, stage: 1, side: 2, turnOrder: 1, roundLabel: "Mở đầu", timeLimitSeconds: 180, status: "Pending", startedAt: null },
      })
    );
    debate.getTranscript.mockResolvedValue(ok({ sessionId: 900, title: "", topic: "", status: 2, arguments: [] }));
    debate.getCompetitionMatch.mockResolvedValue(ok({ competitionId: 5, matchId: 101, mySide: null, isStaff: true, proName: "An", conName: "Bình" }));

    const { unmount } = render(
      <MemoryRouter initialEntries={["/organizer/sessions/900/watch"]}>
        <Routes>
          <Route path="/organizer/sessions/:sessionId/watch" element={<MatchWatch />} />
        </Routes>
      </MemoryRouter>
    );
    const clock = await screen.findByTestId("watch-clock");
    expect(clock).toHaveTextContent("Chuẩn bị · CON");
    expect(clock).toHaveTextContent(/00:4[45]/);
    expect(screen.getByText(/CON đang chuẩn bị/)).toBeInTheDocument();
    unmount();

    debate.getSessionDetails.mockResolvedValue(
      ok({
        ...base,
        isPreparing: false,
        preparationEndsAt: utc(t0 - 10_000),
        currentTurn: { turnId: 2, stage: 1, side: 2, turnOrder: 1, roundLabel: "Mở đầu", timeLimitSeconds: 180, status: "Active", startedAt: utc(t0 - 10_000) },
      })
    );
    render(
      <MemoryRouter initialEntries={["/organizer/sessions/900/watch"]}>
        <Routes>
          <Route path="/organizer/sessions/:sessionId/watch" element={<MatchWatch />} />
        </Routes>
      </MemoryRouter>
    );
    const speaking = await screen.findByTestId("watch-clock");
    expect(speaking).toHaveTextContent("Đang nói · CON");
    expect(speaking).toHaveTextContent(/02:4[89]|02:50/);
  });
});
