import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import MatchResultPage, { PUBLISH_PENDING_TEXT, orderSides } from "../pages/debater/Competitions/MatchResultPage";
import Competitions from "../pages/debater/Competitions/Competitions";
import CompetitionStartedToast from "../components/competition/common/CompetitionStartedToast";
import competitionApi from "../api/competitionApi";
import { creditHub } from "../services/creditHub";
import type { MatchResult, MatchResultSide } from "../types";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, fullName: "An", role: "Debater" }, role: "Debater", isAuthenticated: true }),
}));
vi.mock("../api/competitionApi", () => ({
  default: { getMatchResult: vi.fn(), getCompetitions: vi.fn(), getMyCompetitions: vi.fn(), getCompetitionById: vi.fn() },
}));
vi.mock("../api/organizerApi", () => ({ default: { getMyCompetitions: vi.fn(), getMatches: vi.fn() } }));

const api = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const CRITERIA = [
  { criteriaId: 1, name: "Lập luận", maxScore: 5, weight: 2, criterionCode: "ARG" },
  { criteriaId: 2, name: "Bằng chứng", maxScore: 5, weight: 1, criterionCode: "EVI" },
];
const STAGES = ["opening", "rebuttal", "closing"];

const side = (s: "PRO" | "CON", over: Partial<MatchResultSide> = {}): MatchResultSide => ({
  side: s,
  displayName: s === "PRO" ? "An" : "Bình",
  members: [],
  finalScore: s === "PRO" ? 42.5 : 30,
  isWinner: s === "PRO",
  isMe: false,
  criteriaTotals: CRITERIA.map((c) => ({
    criterionCode: c.criterionCode,
    name: c.name,
    score: s === "PRO" ? 12 : 9,
    maxScore: 15,
    weight: c.weight,
    weightedScore: (s === "PRO" ? 12 : 9) * c.weight,
  })),
  rounds: STAGES.map((stage, i) => ({
    roundNumber: i + 1,
    stage,
    weightedScore: 10,
    criteria: CRITERIA.map((c) => ({ criterionCode: c.criterionCode, name: c.name, score: 4, maxScore: 5, feedback: `${s} ${c.name} vòng ${i + 1}` })),
    strengths: [`${s} mạnh vòng ${i + 1}`],
    weaknesses: [],
    suggestions: [],
  })),
  aiAnalysis: { overallScore: 7.5, progressTrend: "improving", skippedStages: [], strengths: ["Rõ ràng"], weaknesses: ["Thiếu số liệu"], suggestions: [] },
  ...over,
});

const result = (over: Partial<MatchResult> = {}): MatchResult => ({
  matchId: 11,
  roundNumber: 1,
  roundName: "Tứ kết",
  decisionType: "ACCEPT",
  decisionReason: null,
  completedAt: "2026-11-29T05:00:00Z",
  winnerSide: "PRO",
  scoreSource: "AI",
  debateSessionId: 300,
  topic: { title: "AI có nên thay giáo viên?" },
  criteria: CRITERIA,
  pro: side("PRO"),
  con: side("CON"),
  aiSummary: "PRO lập luận chặt hơn.",
  aiOverallFeedback: null,
  ...over,
});

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/debater/competitions/5/matches/11/result"]}>
      <Routes>
        <Route path="/debater/competitions/:id/matches/:matchId/result" element={<MatchResultPage />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe("match result page", () => {
  it("409 (not confirmed yet): says the result comes after the organizer confirms", async () => {
    api.getMatchResult.mockRejectedValue({ status: 409, message: "The result of this match has not been published yet." });
    renderPage();
    expect(await screen.findByText(PUBLISH_PENDING_TEXT)).toBeInTheDocument();
    expect(screen.queryByText(/not been published/)).not.toBeInTheDocument();
    expect(api.getMatchResult).toHaveBeenCalledWith("5", "11");
  });

  it("other errors show the server message, not the pending text", async () => {
    api.getMatchResult.mockRejectedValue({ status: 403, message: "Không có quyền" });
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Không có quyền");
    expect(screen.queryByText(PUBLISH_PENDING_TEXT)).not.toBeInTheDocument();
  });

  it("AI: header, totals, source line, rounds and analysis without the advisory tag", async () => {
    api.getMatchResult.mockResolvedValue(ok(result()));
    renderPage();
    expect(await screen.findByRole("heading", { name: "AI có nên thay giáo viên?" })).toBeInTheDocument();
    expect(screen.getByText("Tứ kết")).toBeInTheDocument();
    expect(screen.getByTestId("score-PRO")).toHaveTextContent("42,5");
    expect(screen.getByTestId("score-CON")).toHaveTextContent("30");
    expect(within(screen.getByTestId("side-PRO")).getByTestId("win-tag")).toHaveTextContent("Thắng");
    expect(within(screen.getByTestId("side-CON")).queryByTestId("win-tag")).toBeNull();
    expect(screen.getByTestId("score-source")).toHaveTextContent("Điểm do AI chấm, BTC xác nhận");
    expect(screen.getByTestId("criteria-comparison")).toHaveTextContent("Trọng số ×2");
    expect(screen.getByTestId("analysis")).toHaveTextContent("Phân tích tổng thể");
    expect(screen.queryByTestId("advisory-tag")).toBeNull();
    expect(screen.getByRole("link", { name: /Bản ghi trận đấu/ })).toHaveAttribute("href", "/debater/debate/300");

    // Round tabs: Mở đầu / Phản biện / Kết luận; feedback opens on click
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["Mở đầu", "Phản biện", "Kết luận"]);
    fireEvent.click(screen.getByRole("tab", { name: "Phản biện" }));
    expect(screen.getAllByText("PRO mạnh vòng 2").length).toBeGreaterThan(0);
    expect(screen.queryByText("PRO Lập luận vòng 2")).toBeNull();
    const proRound = screen.getByTestId("round-side-PRO");
    fireEvent.click(within(proRound).getByRole("button", { name: /Lập luận/ }));
    expect(screen.getByText("PRO Lập luận vòng 2")).toBeInTheDocument();
  });

  it("FORFEIT: 'Thắng do đối thủ vắng mặt' and no scores at all", async () => {
    api.getMatchResult.mockResolvedValue(
      ok(result({ decisionType: "FORFEIT", scoreSource: "NONE", pro: side("PRO", { finalScore: null, criteriaTotals: [], rounds: [], aiAnalysis: null }), con: side("CON", { isWinner: false, finalScore: null, criteriaTotals: [], rounds: [], aiAnalysis: null }) }))
    );
    renderPage();
    expect(await screen.findByTestId("score-source")).toHaveTextContent("Thắng do đối thủ vắng mặt");
    expect(screen.queryByTestId("score-PRO")).toBeNull();
    expect(screen.queryByTestId("score-CON")).toBeNull();
    expect(screen.queryByTestId("criteria-comparison")).toBeNull();
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.queryByTestId("analysis")).toBeNull();
    expect(screen.getByTestId("win-tag")).toBeInTheDocument();
  });

  it("FORFEIT hides scores even if the server sent some", async () => {
    api.getMatchResult.mockResolvedValue(ok(result({ decisionType: "FORFEIT", scoreSource: "NONE" })));
    renderPage();
    await screen.findByTestId("score-source");
    expect(screen.queryByTestId("score-PRO")).toBeNull();
    expect(screen.queryByTestId("criteria-comparison")).toBeNull();
  });

  it("JUDGE: 'Điểm do giám khảo chấm' with the reason, and the AI analysis is marked as advice", async () => {
    api.getMatchResult.mockResolvedValue(ok(result({ decisionType: "OVERRIDE", scoreSource: "JUDGE", decisionReason: "PRO phản biện tốt hơn" })));
    renderPage();
    const source = await screen.findByTestId("score-source");
    expect(source).toHaveTextContent("Điểm do giám khảo chấm");
    expect(source).toHaveTextContent("PRO phản biện tốt hơn");
    expect(screen.getByTestId("advisory-tag")).toHaveTextContent("Phân tích của AI (tham khảo)");
  });

  it("isMe: only my side gets 'Bạn', and my side comes first in rounds and analysis", async () => {
    api.getMatchResult.mockResolvedValue(ok(result({ con: side("CON", { isMe: true }) })));
    renderPage();
    const con = await screen.findByTestId("side-CON");
    expect(con).toHaveAttribute("data-me", "true");
    expect(within(con).getByTestId("me-tag")).toHaveTextContent("Bạn");
    expect(within(screen.getByTestId("side-PRO")).queryByTestId("me-tag")).toBeNull();
    expect(screen.getByTestId("side-PRO")).not.toHaveAttribute("data-me");

    const panel = screen.getByRole("tabpanel");
    const order = [...panel.querySelectorAll("[data-testid^='round-side-']")].map((el) => el.getAttribute("data-testid"));
    expect(order).toEqual(["round-side-CON", "round-side-PRO"]);
    const analysis = [...screen.getByTestId("analysis").querySelectorAll("[data-testid^='analysis-']")].map((el) => el.getAttribute("data-testid"));
    expect(analysis).toEqual(["analysis-CON", "analysis-PRO"]);
  });

  it("orderSides keeps PRO first when I am not playing", () => {
    expect(orderSides(result()).map((s) => s.side)).toEqual(["PRO", "CON"]);
  });
});

describe("my competitions: published results", () => {
  const myMatch = (over: Record<string, unknown> = {}) => ({
    matchId: 1,
    roundNumber: 1,
    roundName: "Tứ kết",
    side: "PRO",
    opponentName: "Bình",
    status: "Completed",
    outcome: "Won",
    myScore: 42.5,
    opponentScore: 30,
    hasResult: true,
    ...over,
  });
  const comp = (matches: unknown[]) => ({
    competitionId: 3,
    title: "Giải mùa đông",
    competitionType: "INDIVIDUAL",
    competitionStatus: "Ongoing",
    registrationEnd: "2026-12-01T00:00:00Z",
    startDate: "2026-12-05T00:00:00Z",
    entryStatus: "Approved",
    joinedAt: "2026-11-20T00:00:00Z",
    isCaptain: false,
    result: "Active",
    isHistory: false,
    matchesPlayed: 2,
    wins: 1,
    losses: 0,
    reachedRound: 2,
    totalRounds: 3,
    currentMatch: null,
    matches,
  });

  it("hasResult: win/lose, my score – theirs, and 'Xem kết quả'; finished but not published: waiting", async () => {
    api.getCompetitions.mockResolvedValue(ok([]));
    api.getMyCompetitions.mockResolvedValue(
      ok([comp([myMatch(), myMatch({ matchId: 2, roundName: "Bán kết", status: "Evaluating", outcome: "Pending", myScore: null, opponentScore: null, hasResult: false })])])
    );
    render(
      <MemoryRouter>
        <Competitions />
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole("tab", { name: /Cuộc thi của tôi/ }));
    fireEvent.click(await screen.findByRole("button", { name: /Giải mùa đông/ }));

    const done = screen.getByTestId("my-match-1");
    expect(done).toHaveTextContent("Thắng");
    expect(done).toHaveTextContent("42.5–30");
    expect(within(done).getByRole("link", { name: "Xem kết quả" })).toHaveAttribute("href", "/debater/competitions/3/matches/1/result");

    const waiting = screen.getByTestId("my-match-2");
    expect(waiting).toHaveTextContent("Đang chờ công bố kết quả");
    expect(within(waiting).queryByRole("link", { name: "Xem kết quả" })).toBeNull();
  });
});

describe("realtime: result published", () => {
  it("a Completed status shows 'Kết quả trận đã được công bố' with a link to the result", () => {
    render(
      <MemoryRouter>
        <CompetitionStartedToast />
      </MemoryRouter>
    );
    act(() => creditHub.emitMatchStatusChanged({ competitionId: 5, matchId: 11, status: "Completed" }));
    expect(screen.getByText("Kết quả trận đã được công bố")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Xem kết quả" })).toHaveAttribute("href", "/debater/competitions/5/matches/11/result");
  });

  it("a Completed status reloads my competitions", async () => {
    api.getCompetitions.mockResolvedValue(ok([]));
    api.getMyCompetitions.mockResolvedValue(ok([]));
    render(
      <MemoryRouter>
        <Competitions />
      </MemoryRouter>
    );
    await screen.findByRole("tab", { name: /Cuộc thi của tôi/ });
    const before = api.getMyCompetitions.mock.calls.length;
    act(() => creditHub.emitMatchStatusChanged({ competitionId: 3, matchId: 1, status: "Completed" }));
    expect(api.getMyCompetitions.mock.calls.length).toBeGreaterThan(before);
  });
});
