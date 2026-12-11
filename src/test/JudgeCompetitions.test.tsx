import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, act, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { BracketMatch } from "../types";
import organizerApi from "../api/organizerApi";
import JudgeCompetitions from "../pages/judge/JudgeCompetitions";
import JudgeCompetitionDetail from "../pages/judge/JudgeCompetitionDetail";
import BracketMatchCard from "../components/competition/bracket/BracketMatchCard";
import { JUDGE_MATCHES_POLL_MS, dateRangeLabel, judgeMatchStatus, matchTimeLabel } from "../pages/judge/judgeLogic";

const ME = 9;

vi.mock("../api/organizerApi", () => ({ default: { getMyCompetitions: vi.fn(), getMatches: vi.fn() } }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ user: { userId: 9, organizerVerificationStatus: "JudgeOnly" } }) }));
vi.mock("../hooks/useCompetitionStarted", () => ({ useMyMatchEvents: vi.fn() }));
vi.mock("../components/competition/cover/CompetitionCover", () => ({ default: () => <div data-testid="cover" /> }));
vi.mock("../pages/organizer/shared/StartMatchSheet", () => ({
  default: ({ target }: { target: { proName: string } }) => <div role="dialog" data-testid="start-sheet">{target.proName}</div>,
}));

// The bracket itself is covered elsewhere: here a stand-in that shows what the page asks of it
const bracketMatches: Partial<BracketMatch>[] = [
  { matchId: 101, bracketPosition: 1, status: "Ready", debateSessionId: 55, assignedJudgeUserId: ME },
  { matchId: 102, bracketPosition: 2, status: "Ongoing", debateSessionId: 56, assignedJudgeUserId: 3 },
  { matchId: 103, bracketPosition: 3, status: "Evaluating", debateSessionId: 57, assignedJudgeUserId: ME },
];
vi.mock("../components/competition/bracket/CompetitionBracketView", () => ({
  default: ({
    matchEmphasis,
    onOpenMatch,
  }: {
    matchEmphasis?: (m: BracketMatch) => string | null;
    onOpenMatch?: (m: BracketMatch) => boolean;
  }) => (
    <div data-testid="bracket">
      {bracketMatches.map((m) => (
        <button
          key={m.matchId}
          type="button"
          data-testid={`bracket-${m.matchId}`}
          data-emphasis={matchEmphasis?.(m as BracketMatch) ?? ""}
          onClick={() => {
            const handled = onOpenMatch?.(m as BracketMatch);
            document.body.setAttribute("data-last-handled", String(handled));
          }}
        >
          Trận {m.bracketPosition}
        </button>
      ))}
    </div>
  ),
}));

const org = vi.mocked(organizerApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data });

const comp = (over: Record<string, unknown> = {}) => ({
  competitionId: 5,
  title: "Giải Mùa Xuân",
  status: "Ongoing",
  myRole: "Judge",
  startDate: "2027-03-01T02:00:00Z",
  endDate: "2027-03-05T02:00:00Z",
  matchesAwaitingReview: 2,
  imageUrl: null,
  ...over,
});

const match = (id: number, over: Record<string, unknown> = {}) => ({
  matchId: id,
  competitionId: 5,
  roundName: "Tứ kết",
  proName: `Pro ${id}`,
  conName: `Con ${id}`,
  status: "Ready",
  scheduledAt: null,
  debateSessionId: null,
  ...over,
});

describe("judge helpers", () => {
  it("formats the time, the date range and the status", () => {
    expect(matchTimeLabel(null)).toBe("Chưa xếp giờ");
    expect(matchTimeLabel(new Date(2027, 2, 4, 9, 5).toISOString())).toBe("04/03 09:05");
    expect(dateRangeLabel(new Date(2027, 2, 1).toISOString(), new Date(2027, 2, 5).toISOString())).toBe("01/03/2027 – 05/03/2027");
    expect(dateRangeLabel(new Date(2027, 2, 1).toISOString(), null)).toBe("01/03/2027");
    expect(judgeMatchStatus("Ongoing")).toMatchObject({ label: "Đang diễn ra", live: true });
    expect(judgeMatchStatus("Scheduled").label).toBe("Chờ xếp cặp");
    expect(judgeMatchStatus("Evaluating").label).toBe("Chờ chấm điểm");
    expect(judgeMatchStatus("Bye").label).toBe("Bye");
  });
});

describe("/judge/competitions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists only the competitions judged, as read-only cards that open the judge's page", async () => {
    org.getMyCompetitions.mockResolvedValue(
      ok([comp(), comp({ competitionId: 6, title: "Giải tôi tổ chức", myRole: "Owner" }), comp({ competitionId: 7, title: "Giải Thu", matchesAwaitingReview: 0, status: "Completed" })]) as never
    );
    render(
      <MemoryRouter>
        <JudgeCompetitions />
      </MemoryRouter>
    );
    const card = await screen.findByTestId("judge-competition-5");
    expect(card).toHaveAttribute("href", "/judge/competitions/5");
    expect(card).toHaveTextContent("Giải Mùa Xuân");
    expect(within(card).getByTestId("awaiting-badge")).toHaveTextContent("2 chờ chấm");
    expect(within(screen.getByTestId("judge-competition-7")).queryByTestId("awaiting-badge")).not.toBeInTheDocument();
    expect(screen.queryByText("Giải tôi tổ chức")).not.toBeInTheDocument();
    // No organizer action
    expect(screen.queryByRole("button", { name: /Sửa|Xóa|Tạo giải|Hủy giải/ })).not.toBeInTheDocument();
  });
});

describe("/judge/competitions/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    org.getMyCompetitions.mockResolvedValue(ok([comp()]) as never);
  });

  const renderDetail = () =>
    render(
      <MemoryRouter initialEntries={["/judge/competitions/5"]}>
        <Routes>
          <Route path="/judge/competitions/:id" element={<JudgeCompetitionDetail />} />
        </Routes>
      </MemoryRouter>
    );

  it("keeps the BE's order and shows, per match, the round, sides, time, status and the allowed actions", async () => {
    org.getMatches.mockResolvedValue(
      ok([
        match(102, { status: "Ongoing", debateSessionId: 56, canWatch: true, scheduledAt: new Date(2027, 2, 4, 9, 0).toISOString() }),
        match(101, { status: "Ready", debateSessionId: 55, canStart: true, canWatch: true }),
        match(103, { status: "Evaluating", canFinalize: true, roundName: "Bán kết" }),
        match(104, { status: "Completed" }),
      ]) as never
    );
    renderDetail();
    const list = await screen.findByTestId("judge-matches");
    expect(org.getMatches).toHaveBeenCalledWith({ competitionId: 5 });
    expect(await screen.findByRole("heading", { name: "Giải Mùa Xuân" })).toBeInTheDocument();
    expect(within(list).getAllByRole("listitem").map((li) => li.id)).toEqual(["judge-match-102", "judge-match-101", "judge-match-103", "judge-match-104"]);

    const live = screen.getByTestId("judge-match-102");
    expect(live).toHaveTextContent("Pro 102 vs Con 102");
    expect(live).toHaveTextContent("04/03 09:00");
    expect(within(live).getByTestId("judge-match-status")).toHaveTextContent("Đang diễn ra");
    expect(within(live).getByRole("link", { name: /Quan sát/ })).toHaveAttribute("href", "/organizer/sessions/56/watch");

    const ready = screen.getByTestId("judge-match-101");
    expect(ready).toHaveTextContent("Chưa xếp giờ");
    expect(within(ready).getByTestId("judge-match-status")).toHaveTextContent("Sắp bắt đầu");
    fireEvent.click(within(ready).getByRole("button", { name: /Bắt đầu/ }));
    expect(screen.getByTestId("start-sheet")).toHaveTextContent("Pro 101");

    const grading = screen.getByTestId("judge-match-103");
    expect(within(grading).getByRole("link", { name: /Chấm điểm/ })).toHaveAttribute("href", "/organizer/competitions/5/matches/103/review");
    expect(within(grading).queryByRole("link", { name: /Quan sát/ })).not.toBeInTheDocument();

    const done = screen.getByTestId("judge-match-104");
    expect(within(done).getByTestId("judge-match-status")).toHaveTextContent("Đã xong");
    expect(within(done).queryByRole("link")).not.toBeInTheDocument();
    expect(within(done).queryByRole("button")).not.toBeInTheDocument();
  });

  it("no match: says so", async () => {
    org.getMatches.mockResolvedValue(ok([]) as never);
    renderDetail();
    expect(await screen.findByTestId("judge-matches-empty")).toHaveTextContent("Bạn chưa được phân công trận nào trong giải này");
  });

  it("the bracket lights the judge's matches and fades the others; tapping one of theirs flashes its row and offers Quan sát when watchable", async () => {
    org.getMatches.mockResolvedValue(ok([match(101, { debateSessionId: 55 }), match(103, { status: "Evaluating" })]) as never);
    renderDetail();
    await screen.findByTestId("judge-matches");
    expect(screen.getByTestId("bracket-101")).toHaveAttribute("data-emphasis", "mine");
    expect(screen.getByTestId("bracket-102")).toHaveAttribute("data-emphasis", "dim");

    // Someone else's match: left to the bracket's own sheet
    fireEvent.click(screen.getByTestId("bracket-102"));
    expect(document.body.getAttribute("data-last-handled")).toBe("false");
    expect(screen.queryByTestId("judge-bracket-popover")).not.toBeInTheDocument();

    // Theirs and Ready with a room: the row flashes, the popover offers Quan sát
    fireEvent.click(screen.getByTestId("bracket-101"));
    expect(document.body.getAttribute("data-last-handled")).toBe("true");
    expect(screen.getByTestId("judge-match-101")).toHaveAttribute("data-flash", "true");
    const pop = screen.getByTestId("judge-bracket-popover");
    expect(within(pop).getByRole("link", { name: /Quan sát/ })).toHaveAttribute("href", "/organizer/sessions/55/watch");
    fireEvent.click(within(pop).getByRole("button", { name: "Đóng" }));
    expect(screen.queryByTestId("judge-bracket-popover")).not.toBeInTheDocument();

    // Theirs but being graded: the row only
    fireEvent.click(screen.getByTestId("bracket-103"));
    expect(screen.getByTestId("judge-match-103")).toHaveAttribute("data-flash", "true");
    expect(screen.queryByTestId("judge-bracket-popover")).not.toBeInTheDocument();
  });

  it("refreshes the matches every 30 s", async () => {
    const spy = vi.spyOn(window, "setInterval");
    org.getMatches.mockResolvedValue(ok([match(101)]) as never);
    renderDetail();
    await screen.findByTestId("judge-matches");
    let tick: (() => void) | undefined;
    await waitFor(() => {
      tick = spy.mock.calls.find(([, ms]) => ms === JUDGE_MATCHES_POLL_MS)?.[0] as () => void;
      expect(tick).toBeDefined();
    });
    org.getMatches.mockResolvedValue(ok([match(101, { status: "Ongoing" })]) as never);
    await act(async () => {
      tick!();
    });
    await waitFor(() => expect(within(screen.getByTestId("judge-match-101")).getByTestId("judge-match-status")).toHaveTextContent("Đang diễn ra"));
    spy.mockRestore();
  });
});

describe("BracketMatchCard emphasis", () => {
  const slot = (name: string) => ({ kind: "Entrant", entrant: { entrantId: 1, displayName: name } }) as never;
  const m = { matchId: 1, bracketPosition: 1, status: "Ready", pro: slot("A"), con: slot("B") } as BracketMatch;

  it("mine: the 'Bạn chấm' label; dim: faded", () => {
    const { rerender } = render(<BracketMatchCard match={m} isTeam={false} hoverKey={null} onHover={() => {}} emphasis="mine" />);
    expect(screen.getByText("Bạn chấm")).toBeInTheDocument();
    expect(screen.getByTestId("bracket-match")).toHaveAttribute("data-emphasis", "mine");
    rerender(<BracketMatchCard match={m} isTeam={false} hoverKey={null} onHover={() => {}} emphasis="dim" />);
    expect(screen.queryByText("Bạn chấm")).not.toBeInTheDocument();
    expect(screen.getByTestId("bracket-match")).toHaveClass("opacity-50");
  });
});
