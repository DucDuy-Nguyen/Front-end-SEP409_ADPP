import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import MatchTimingSummary from "../components/competition/match/MatchTimingSummary";
import competitionApi from "../api/competitionApi";
import { creditHub } from "../services/creditHub";
import { durationText, timingSummaryText, turnPrepChoices, turnPrepError, turnPrepOptionLabel } from "../utils/matchTiming";

vi.mock("../api/competitionApi", () => ({ default: { getMatchDetail: vi.fn() } }));
const api = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;
const timing = (over: Record<string, unknown> = {}) => ({
  matchId: 101,
  prepSeconds: null,
  turnSeconds: null,
  turnPrepSeconds: null,
  effectivePrepSeconds: 300,
  effectiveTurnSeconds: 180,
  effectiveTurnPrepSeconds: 60,
  locked: false,
  ...over,
});

describe("match timing summary", () => {
  beforeEach(() => vi.clearAllMocks());

  it("helpers: text, bounds", () => {
    expect(durationText(60)).toBe("1 phút");
    expect(durationText(90)).toBe("1 phút 30 giây");
    expect(durationText(45)).toBe("45 giây");
    expect(timingSummaryText({ prep: 300, turn: 180, turnPrep: 0 })).toBe("Chuẩn bị 5:00 · Mỗi lượt 3:00 · Chuẩn bị mỗi lượt không, nói ngay");
    expect(turnPrepError(0)).toBe("");
    expect(turnPrepError(301)).not.toBe("");
    expect(turnPrepError("")).not.toBe("");
    expect(turnPrepChoices()).toHaveLength(21);
    expect(turnPrepChoices(50)).toContain(50); // a server value off the 15 s grid stays selectable
    expect(turnPrepChoices(400)).toHaveLength(21);
    expect(turnPrepOptionLabel(0)).toBe("Không chuẩn bị, nói ngay");
    expect(turnPrepOptionLabel(75)).toBe("1:15");
  });

  it("shows 'Chuẩn bị · Mỗi lượt · Chuẩn bị mỗi lượt' and reads again on CompetitionMatchTimingChanged", async () => {
    api.getMatchDetail.mockResolvedValueOnce(ok({ matchId: 101, timing: timing() }));
    render(<MatchTimingSummary competitionId={5} matchId={101} />);
    expect(await screen.findByTestId("match-timing-summary")).toHaveTextContent("Chuẩn bị 5:00 · Mỗi lượt 3:00 · Chuẩn bị mỗi lượt 1:00");

    api.getMatchDetail.mockResolvedValueOnce(ok({ matchId: 101, timing: timing({ turnPrepSeconds: 30, effectiveTurnPrepSeconds: 30 }) }));
    await act(async () => {
      creditHub.emitMatchTimingChanged({ competitionId: 5, matchId: 101, prepSeconds: null, turnSeconds: null, turnPrepSeconds: 30 });
    });
    expect(await screen.findByText(/Chuẩn bị mỗi lượt 0:30/)).toBeInTheDocument();
    expect(api.getMatchDetail).toHaveBeenCalledTimes(2);
  });

  it("nothing when the match detail cannot be read", async () => {
    api.getMatchDetail.mockRejectedValue({ status: 403 });
    render(<MatchTimingSummary competitionId={5} matchId={101} />);
    await act(async () => {});
    expect(screen.queryByTestId("match-timing-summary")).not.toBeInTheDocument();
  });
});
