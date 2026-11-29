import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { matchStatusInfo, hasOfficialResult } from "../components/competition/matchStatus";
import CompetitionBracketView from "../components/competition/bracket/CompetitionBracketView";
import MyMatchCard from "../components/competition/common/MyMatchCard";
import { creditHub } from "../services/creditHub";
import competitionApi from "../api/competitionApi";
import type { Bracket, BracketMatch, MyMatch } from "../types";

vi.mock("../api/competitionApi", () => ({
  default: { getBracket: vi.fn(), getMatchDetail: vi.fn(), checkInMatch: vi.fn() },
}));

const api = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

describe("matchStatusInfo", () => {
  it.each([
    ["Scheduled", null, null, {}, "Chờ đối thủ", "neutral"],
    ["Scheduled", null, null, { bothSides: true, competitionStarted: false }, "Chưa diễn ra", "neutral"],
    ["Scheduled", null, null, { bothSides: true, competitionStarted: true }, "Chờ đối thủ", "neutral"],
    ["Ready", null, null, {}, "Sẵn sàng", "accent"],
    ["Ongoing", null, null, {}, "Đang đấu", "danger"],
    ["Evaluating", "Pending", null, {}, "AI đang chấm", "warning"],
    ["Evaluating", undefined, null, {}, "AI đang chấm", "warning"],
    ["Evaluating", "Completed", null, {}, "Chờ giám khảo chốt", "warning"],
    ["Evaluating", "Failed", null, {}, "Chấm AI lỗi – chấm tay", "warning"],
    ["Evaluating", "TimedOut", null, {}, "Chấm AI lỗi – chấm tay", "warning"],
    ["Completed", null, null, {}, "Kết thúc", "neutral"],
    ["Completed", null, "FORFEIT", {}, "Kết thúc (xử thua)", "neutral"],
    ["Bye", null, null, {}, "Miễn đấu", "neutral"],
    ["Cancelled", null, null, {}, "Đã hủy", "neutral"],
  ])("%s / %s / %s → label", (status, evaluation, decision, ctx, label, tone) => {
    const info = matchStatusInfo(status, evaluation, decision, ctx);
    expect(info.label).toBe(label);
    expect(info.tone).toBe(tone);
  });

  it("Ongoing pulses; an unknown status shows the raw text, never empty", () => {
    expect(matchStatusInfo("Ongoing").live).toBe(true);
    expect(matchStatusInfo("Paused").label).toBe("Paused");
    expect(matchStatusInfo(null).label).toBe("—");
    expect(matchStatusInfo("").label).not.toBe("");
  });

  it("only Completed has an official result", () => {
    expect(hasOfficialResult("Completed")).toBe(true);
    expect(hasOfficialResult("Evaluating")).toBe(false);
  });
});

const entrant = (id: number, name: string) => ({ kind: "Entrant", entrant: { userId: id, displayName: name, members: [] }, isWinner: false });
const live: BracketMatch = { matchId: 101, bracketPosition: 1, status: "Ongoing", debateSessionId: 900, pro: entrant(1, "An"), con: entrant(2, "Bình") };
const bracket = (m: BracketMatch, competitionStatus = "Ongoing"): Bracket => ({
  competitionId: 5,
  isPreview: false,
  competitionType: "INDIVIDUAL",
  competitionStatus,
  bracketSize: 2,
  entrantCount: 2,
  entrants: [],
  rounds: [{ roundNumber: 1, roundName: "Final", status: "Ongoing", matches: [m] }],
});

describe("live status (CompetitionMatchStatusChanged)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("the bracket badge changes at once, without waiting for a reload", async () => {
    api.getBracket.mockResolvedValueOnce(ok(bracket(live))).mockReturnValue(new Promise(() => {}) as never);
    render(
      <MemoryRouter>
        <CompetitionBracketView competitionId={5} />
      </MemoryRouter>
    );
    // Desktop tree and mobile column both render the card: check the first
    const [card] = await screen.findAllByTestId("bracket-match");
    expect(within(card).getByTestId("match-status-badge")).toHaveTextContent("Đang đấu");

    act(() => creditHub.emitMatchStatusChanged({ competitionId: 5, matchId: 101, status: "Evaluating", evaluationStatus: "Pending" }));
    expect(within(card).getByTestId("match-status-badge")).toHaveTextContent("AI đang chấm");
    // It still reads the tree again for the winner / next match
    expect(api.getBracket).toHaveBeenCalledTimes(2);

    // Another competition's event is ignored
    act(() => creditHub.emitMatchStatusChanged({ competitionId: 6, matchId: 101, status: "Completed" }));
    expect(within(card).getByTestId("match-status-badge")).toHaveTextContent("AI đang chấm");
  });

  it("an Ongoing competition is read again every 30 s (viewers get no events)", async () => {
    vi.useFakeTimers();
    try {
      api.getBracket.mockResolvedValue(ok(bracket(live)));
      render(
        <MemoryRouter>
          <CompetitionBracketView competitionId={5} />
        </MemoryRouter>
      );
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(api.getBracket).toHaveBeenCalledTimes(1);
      await act(() => vi.advanceTimersByTimeAsync(30_000));
      expect(api.getBracket).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("not Ongoing: no polling", async () => {
    vi.useFakeTimers();
    try {
      api.getBracket.mockResolvedValue(ok(bracket({ ...live, status: "Completed" }, "Completed")));
      render(
        <MemoryRouter>
          <CompetitionBracketView competitionId={5} />
        </MemoryRouter>
      );
      await act(() => vi.advanceTimersByTimeAsync(60_000));
      expect(api.getBracket).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("player: no AI result page, result only once Completed", () => {
  const mine = (over: Partial<MyMatch>): MyMatch => ({
    matchId: 101,
    roundNumber: 1,
    roundName: "Chung kết",
    side: "PRO",
    opponentName: "Bình",
    status: "Evaluating",
    evaluationStatus: "Pending",
    outcome: "Lost",
    decisionType: "FORFEIT",
    debateSessionId: 900,
    ...over,
  });

  it("Evaluating: badge only, no result link, no result text", () => {
    render(
      <MemoryRouter>
        <MyMatchCard match={mine({})} competitionId={5} />
      </MemoryRouter>
    );
    expect(screen.getByTestId("match-status-badge")).toHaveTextContent("AI đang chấm");
    expect(screen.queryByText(/Thua do vắng mặt/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /kết quả|Xem lại/i })).not.toBeInTheDocument();
  });

  it("Completed: the official result shows", () => {
    render(
      <MemoryRouter>
        <MyMatchCard match={mine({ status: "Completed", evaluationStatus: null })} competitionId={5} />
      </MemoryRouter>
    );
    expect(screen.getByText(/Thua do vắng mặt/)).toBeInTheDocument();
    expect(screen.getByTestId("match-status-badge")).toHaveTextContent("Kết thúc (xử thua)");
  });
});
