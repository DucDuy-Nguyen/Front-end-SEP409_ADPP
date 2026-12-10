import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import JudgingQueue from "../pages/organizer/Judging/JudgingQueue";
import organizerApi from "../api/organizerApi";
import { AuthContext } from "../context/AuthContext";

vi.mock("../api/organizerApi", () => ({ default: { getMatches: vi.fn(), getMyCompetitions: vi.fn() } }));

const org = vi.mocked(organizerApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const ME = 9;

const match = (over: Record<string, unknown>) => ({
  matchId: 1,
  competitionId: 5,
  competitionTitle: "Giải mùa thu",
  roundName: "Tứ kết",
  proName: "An",
  conName: "Bình",
  status: "Evaluating",
  evaluationStatus: "Completed",
  myRole: "Judge",
  assignedJudgeUserId: ME,
  canFinalize: true,
  canStart: true,
  canForfeit: true,
  ...over,
});

const PENDING = [
  match({ matchId: 1 }),
  match({ matchId: 2, evaluationStatus: "Pending", canFinalize: false }),
  // Not mine: another judge's match, and one with no judge yet (the owner's competition)
  match({ matchId: 5, assignedJudgeUserId: 7, assignedJudgeName: "Thầy Minh", canFinalize: false }),
  match({ matchId: 6, assignedJudgeUserId: null, myRole: "Owner", canFinalize: false }),
];
const DONE = [
  match({ matchId: 3, status: "Completed", canFinalize: false, completedAt: "2026-11-28T10:00:00", decisionType: "ACCEPT", winnerSide: "PRO", proScore: 42.5, conScore: 30 }),
  match({ matchId: 4, status: "Completed", canFinalize: false, completedAt: "2026-11-29T10:00:00", decisionType: "FORFEIT", winnerSide: "CON", proScore: null, conScore: null }),
];

const renderPage = (entry: string | { pathname: string; search?: string; state?: unknown } = "/organizer/judging") =>
  render(
    <AuthContext.Provider value={{ user: { userId: ME } } as never}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/organizer/judging" element={<JudgingQueue />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

beforeEach(() => {
  vi.clearAllMocks();
  org.getMyCompetitions.mockResolvedValue(ok([{ competitionId: 5, title: "Giải mùa thu" }]));
  org.getMatches.mockImplementation(async (params?: { status?: string }) => ok(params?.status === "Completed" ? DONE : PENDING));
});

describe("Chấm điểm", () => {
  it("Chờ chấm: debates over waiting for a decision, with 'Chấm' where I may grade; no start/forfeit here", async () => {
    renderPage();
    expect(await screen.findByTestId("judging-pending")).toBeInTheDocument();
    expect(org.getMatches).toHaveBeenCalledWith({ competitionId: undefined, status: "Evaluating" });
    const row1 = screen.getByTestId("judging-row-1");
    expect(within(row1).getByRole("link", { name: "Chấm" })).toHaveAttribute("href", "/organizer/competitions/5/matches/1/review");
    expect(within(screen.getByTestId("judging-row-2")).getByRole("link", { name: /Xem/ })).toBeInTheDocument();
    // One match is mine to grade
    expect(screen.getByLabelText("1 trận cần bạn chấm")).toHaveTextContent("1");
    // Only the matches assigned to me: never another judge's, never one without a judge (the owner does not grade)
    expect(screen.queryByTestId("judging-row-5")).not.toBeInTheDocument();
    expect(screen.queryByTestId("judging-row-6")).not.toBeInTheDocument();
    expect(within(row1).getByRole("link", { name: "Mở giải" })).toHaveAttribute("href", "/organizer/competitions/5/bracket");
    // Running matches are managed in the competition, not here
    expect(screen.queryByRole("button", { name: /Bắt đầu/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Xử thua/ })).not.toBeInTheDocument();
  });

  it("Đã chấm: the history, newest first, with the winner, the scores and how it was decided", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("tab", { name: "Đã chấm" }));
    const list = await screen.findByTestId("judging-done");
    const rows = within(list).getAllByRole("listitem");
    expect(rows.map((r) => r.getAttribute("data-testid"))).toEqual(["judging-row-4", "judging-row-3"]);

    const accepted = screen.getByTestId("judging-row-3");
    expect(accepted).toHaveTextContent("42,5–30");
    expect(accepted).toHaveTextContent("Đồng ý với AI");
    expect(within(accepted).getByLabelText("Thắng").closest("[data-winner]")).toHaveTextContent("An");
    expect(within(accepted).getByRole("link", { name: /Xem/ })).toHaveAttribute("href", "/organizer/competitions/5/matches/3/review");

    const forfeit = screen.getByTestId("judging-row-4");
    expect(forfeit).toHaveTextContent("Xử thua do vắng mặt");
    expect(within(forfeit).getByLabelText("Thắng").closest("[data-winner]")).toHaveTextContent("Bình");
  });

  it("?view=done opens the history directly; the competition filter goes to both lists", async () => {
    renderPage("/organizer/judging?view=done&competitionId=5");
    expect(await screen.findByTestId("judging-done")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Đã chấm" })).toHaveAttribute("aria-selected", "true");
    expect(org.getMatches).toHaveBeenCalledWith({ competitionId: 5, status: "Completed" });
    expect(org.getMatches).toHaveBeenCalledWith({ competitionId: 5, status: "Evaluating" });
  });

  it("coming back after finalizing says so", async () => {
    renderPage({ pathname: "/organizer/judging", state: { finalizedMatchId: 1 } });
    expect(await screen.findByText("Đã chốt kết quả trận")).toBeInTheDocument();
  });
});
