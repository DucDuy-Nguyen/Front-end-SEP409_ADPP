import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import MatchReview from "../pages/organizer/Review/MatchReview";
import { groupRubrics, prefillScores } from "../pages/organizer/Review/reviewLogic";
import organizerApi from "../api/organizerApi";
import debateApi from "../api/debateApi";
import { creditHub } from "../services/creditHub";
import type { RoundRubricRow } from "../types";

vi.mock("../api/organizerApi", () => ({ default: { getMatchReview: vi.fn(), finalizeMatch: vi.fn() } }));
vi.mock("../api/debateApi", () => ({ default: { getTranscript: vi.fn(), getRecordings: vi.fn().mockResolvedValue({ success: true, data: [] }), getRecordingBlob: vi.fn() } }));

const org = vi.mocked(organizerApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const CRITERIA = [
  { criteriaId: 1, name: "Lập luận", maxScore: 5, weight: 1, criterionCode: "ARG" },
  { criteriaId: 2, name: "Bằng chứng", maxScore: 5, weight: 1, criterionCode: "EVI" },
  { criteriaId: 3, name: "Phản biện", maxScore: 5, weight: 1, criterionCode: "REB" },
  { criteriaId: 4, name: "Diễn đạt", maxScore: 5, weight: 1, criterionCode: "DEL" },
  { criteriaId: 5, name: "Cấu trúc", maxScore: 5, weight: 1, criterionCode: "STR" },
];
const STAGES = ["opening", "rebuttal", "closing"];
// A FLAT list from the BE: 3 rounds × 2 sides × 5 criteria = 30 rows (PRO 4.4 → 4, CON 2.6 → 3)
const rubric: RoundRubricRow[] = STAGES.flatMap((stage, i) =>
  (["PRO", "CON"] as const).flatMap((side) =>
    CRITERIA.map((c) => ({
      roundId: 20 + i,
      roundNumber: i + 1,
      stage,
      matchParticipantId: side === "PRO" ? 101 : 102,
      side,
      criteriaId: c.criteriaId,
      criterionCode: c.criterionCode,
      criteriaName: c.name,
      aiScore: side === "PRO" ? 4.4 : 2.6,
      aiFeedback: side === "PRO" ? `PRO ${c.name} vòng ${i + 1}` : null,
    }))
  )
);

const review = (over: Record<string, unknown> = {}) => ({
  matchId: 11,
  status: "Evaluating",
  debateSessionId: 300,
  evaluationStatus: "Completed",
  aiScorePro: 7.5,
  aiScoreCon: 6,
  aiSuggestedWinnerSide: "PRO",
  aiConfidenceScore: 0.82,
  aiSummary: "PRO lập luận chặt hơn.",
  aiOverallFeedback: "Cả hai cần thêm số liệu.",
  participants: [
    { matchParticipantId: 101, side: "PRO", displayName: "An" },
    { matchParticipantId: 102, side: "CON", displayName: "Bình" },
  ],
  criteria: CRITERIA,
  roundRubrics: rubric,
  ...over,
});

const renderReview = () =>
  render(
    <MemoryRouter initialEntries={["/organizer/competitions/5/matches/11/review"]}>
      <Routes>
        <Route path="/organizer/competitions/:id/matches/:mid/review" element={<MatchReview />} />
        <Route path="/organizer/judging" element={<p>Hàng chờ</p>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(debateApi.getTranscript).mockResolvedValue(ok({ sessionId: 300, title: "", topic: "", status: 0, arguments: [] }));
});

describe("review logic", () => {
  it("groups the flat rows by round, criteria in order, PRO and CON side by side", () => {
    const rounds = groupRubrics([...rubric].reverse(), CRITERIA);
    expect(rounds.map((r) => r.label)).toEqual(["Mở đầu", "Phản biện", "Kết luận"]);
    expect(rounds.every((r) => r.rows.length === 5)).toBe(true);
    expect(rounds[0].rows.map((r) => r.name)).toEqual(CRITERIA.map((c) => c.name));
    expect(rounds[0].rows[0].pro?.aiScore).toBe(4.4);
    expect(rounds[0].rows[0].con?.aiScore).toBe(2.6);
  });

  it("prefills `${roundId}-${mp}-${criteriaId}`, rounded and kept in 1–5", () => {
    const cells = prefillScores([
      { ...rubric[0], aiScore: 0.2 },
      { ...rubric[1], aiScore: 7 },
    ]);
    expect(cells["20-101-1"]).toEqual({ score: "1", feedback: "PRO Lập luận vòng 1" });
    expect(cells["20-101-2"].score).toBe("5");
  });
});

describe("match review page", () => {
  it("shows 3 rounds × 5 criteria (30 scores) PRO | CON; feedback opens on click; AI summary on top", async () => {
    org.getMatchReview.mockResolvedValue(ok(review()));
    renderReview();
    expect(await screen.findByTestId("rubric-round-1")).toHaveTextContent("Vòng 1 · Mở đầu");
    expect(screen.getByTestId("rubric-round-2")).toHaveTextContent("Vòng 2 · Phản biện");
    expect(screen.getByTestId("rubric-round-3")).toHaveTextContent("Vòng 3 · Kết luận");
    const rows = screen.getAllByTestId("rubric-row");
    expect(rows).toHaveLength(15);
    expect(rows.flatMap((r) => within(r).getAllByText("/5"))).toHaveLength(30);
    expect(within(rows[0]).getByText("Lập luận")).toBeInTheDocument();

    expect(screen.getByText("AI đề xuất An thắng")).toBeInTheDocument();
    expect(screen.getByText("82%")).toBeInTheDocument();
    expect(screen.getByText("Cả hai cần thêm số liệu.")).toBeInTheDocument();

    const cell = within(rows[0]).getByRole("button", { name: /Lập luận, PRO/ });
    expect(screen.queryByText("PRO Lập luận vòng 1")).not.toBeInTheDocument();
    fireEvent.click(cell);
    expect(cell).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("PRO Lập luận vòng 1")).toBeInTheDocument();
  });

  it("accepts the AI result by default and goes back to the queue", async () => {
    org.getMatchReview.mockResolvedValue(ok(review()));
    org.finalizeMatch.mockResolvedValue(ok({}));
    renderReview();
    fireEvent.click(await screen.findByRole("button", { name: "Chốt theo kết quả AI" }));
    await waitFor(() => expect(org.finalizeMatch).toHaveBeenCalledWith("5", "11", { decisionType: "ACCEPT" }));
    expect(await screen.findByText("Hàng chờ")).toBeInTheDocument();
  });

  it("opened from a competition's sessions tab: back and finalize return there", async () => {
    org.getMatchReview.mockResolvedValue(ok(review()));
    org.finalizeMatch.mockResolvedValue(ok({}));
    render(
      <MemoryRouter initialEntries={[{ pathname: "/organizer/competitions/5/matches/11/review", state: { from: "/organizer/competitions/5/sessions" } }]}>
        <Routes>
          <Route path="/organizer/competitions/:id/matches/:mid/review" element={<MatchReview />} />
          <Route path="/organizer/competitions/:id/sessions" element={<p>Bảng phiên</p>} />
          <Route path="/organizer/judging" element={<p>Hàng chờ</p>} />
        </Routes>
      </MemoryRouter>
    );
    const back = await screen.findByRole("link", { name: /Phiên thi đấu/ });
    expect(back).toHaveAttribute("href", "/organizer/competitions/5/sessions");
    fireEvent.click(await screen.findByRole("button", { name: "Chốt theo kết quả AI" }));
    expect(await screen.findByText("Bảng phiên")).toBeInTheDocument();
  });

  it("override: grid prefilled from aiScore, all 30 scores sent, no winner", async () => {
    org.getMatchReview.mockResolvedValue(ok(review()));
    org.finalizeMatch.mockResolvedValue(ok({}));
    renderReview();
    fireEvent.click(await screen.findByRole("radio", { name: "Chấm lại" }));
    expect(screen.getByLabelText("Vòng 1, Lập luận, PRO")).toHaveValue("4");
    expect(screen.getByLabelText("Vòng 3, Cấu trúc, CON")).toHaveValue("3");
    expect(screen.getByLabelText("Nhận xét vòng 2, Bằng chứng, PRO")).toHaveValue("PRO Bằng chứng vòng 2");
    expect(screen.getByTestId("grid-totals")).toHaveTextContent("PRO 60");

    fireEvent.click(screen.getByRole("button", { name: "Chốt kết quả" }));
    expect(await screen.findByText("Vui lòng nhập lý do quyết định.")).toBeInTheDocument();
    expect(org.finalizeMatch).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Lý do quyết định/), { target: { value: "Điều chỉnh vòng 1" } });
    fireEvent.click(screen.getByRole("button", { name: "Chốt kết quả" }));
    await waitFor(() => expect(org.finalizeMatch).toHaveBeenCalledTimes(1));
    const body = org.finalizeMatch.mock.calls[0][2] as { decisionType: string; decisionReason: string; scores: unknown[] };
    expect(body.decisionType).toBe("OVERRIDE");
    expect(body.decisionReason).toBe("Điều chỉnh vòng 1");
    expect(body.scores).toHaveLength(30);
    expect(body).not.toHaveProperty("winnerMatchParticipantId");
    expect(body.scores).toContainEqual({ roundId: 20, matchParticipantId: 101, criteriaId: 1, score: 4, feedback: "PRO Lập luận vòng 1" });
    expect(body.scores).toContainEqual({ roundId: 22, matchParticipantId: 102, criteriaId: 5, score: 3, feedback: "" });
  });

  it("a 400 tie from the server reads the tie message", async () => {
    org.getMatchReview.mockResolvedValue(ok(review()));
    org.finalizeMatch.mockRejectedValue({ status: 400, message: "Scores are tied" });
    renderReview();
    fireEvent.click(await screen.findByRole("radio", { name: "Chấm lại" }));
    fireEvent.change(screen.getByLabelText(/Lý do quyết định/), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Chốt kết quả" }));
    expect(await screen.findByText("Điểm đang hòa, hãy điều chỉnh")).toBeInTheDocument();
  });

  it("a generic 400 is not reported as a tie", async () => {
    org.getMatchReview.mockResolvedValue(ok(review()));
    org.finalizeMatch.mockRejectedValue({ status: 400, message: "Thiếu lý do" });
    renderReview();
    fireEvent.click(await screen.findByRole("radio", { name: "Chấm lại" }));
    fireEvent.change(screen.getByLabelText(/Lý do quyết định/), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Chốt kết quả" }));
    expect(await screen.findByText("Thiếu lý do")).toBeInTheDocument();
    expect(screen.queryByText("Điểm đang hòa, hãy điều chỉnh")).not.toBeInTheDocument();
  });

  it("no evaluation status: no spinner, no polling, nothing to finalize yet", async () => {
    vi.useFakeTimers();
    try {
      org.getMatchReview.mockResolvedValue(ok(review({ evaluationStatus: null, roundRubrics: [] })));
      renderReview();
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(screen.queryByTestId("ai-pending")).not.toBeInTheDocument();
      expect(screen.getByTestId("no-ai")).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(15_000));
      expect(org.getMatchReview).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("failed AI without any round list warns before the judge starts", async () => {
    org.getMatchReview.mockResolvedValue(ok(review({ evaluationStatus: "Failed", roundRubrics: [] })));
    renderReview();
    expect(await screen.findByText(/chưa có danh sách vòng đấu/)).toBeInTheDocument();
  });

  it("failed AI evaluation shows its error and forces manual finalize", async () => {
    org.getMatchReview.mockResolvedValue(
      ok(review({ evaluationStatus: "Failed", evaluationError: "Hết thời gian gọi AI", roundRubrics: [], rounds: [{ roundId: 20, roundNumber: 1, stage: "opening" }] }))
    );
    renderReview();
    expect(await screen.findByText(/AI chấm không thành công: Hết thời gian gọi AI/)).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Đồng ý với AI" })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Lý do quyết định/)).toBeInTheDocument();
    expect(screen.getByLabelText("Vòng 1, Lập luận, PRO")).toHaveValue("");
  });

  it("Pending: spinner, asks again every 5 s, then shows the result", async () => {
    vi.useFakeTimers();
    try {
      org.getMatchReview.mockResolvedValueOnce(ok(review({ evaluationStatus: "Pending", roundRubrics: [] }))).mockResolvedValue(ok(review()));
      renderReview();
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(screen.getByTestId("ai-pending")).toHaveTextContent("AI đang chấm…");
      expect(screen.queryByRole("button", { name: "Chốt theo kết quả AI" })).not.toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(5_000));
      expect(org.getMatchReview).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId("ai-pending")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Chốt theo kết quả AI" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("Pending: a CompetitionMatchStatusChanged for this match reloads at once (others are ignored)", async () => {
    org.getMatchReview.mockResolvedValueOnce(ok(review({ evaluationStatus: "Pending", roundRubrics: [] }))).mockResolvedValue(ok(review()));
    renderReview();
    await screen.findByTestId("ai-pending");
    act(() => creditHub.emitMatchStatusChanged({ competitionId: 5, matchId: 99, status: "Evaluating", evaluationStatus: "Completed" }));
    expect(org.getMatchReview).toHaveBeenCalledTimes(1);
    act(() => creditHub.emitMatchStatusChanged({ competitionId: 5, matchId: 11, status: "Evaluating", evaluationStatus: "Completed" }));
    expect(await screen.findByRole("button", { name: "Chốt theo kết quả AI" })).toBeInTheDocument();
  });

  it("a finalized match shows the decision, scores and winner, and cannot be finalized again", async () => {
    org.getMatchReview.mockResolvedValue(
      ok(
        review({
          status: "Completed",
          decisionType: "OVERRIDE",
          decisionReason: "CON phản biện tốt hơn",
          participants: [
            { matchParticipantId: 101, side: "PRO", displayName: "An", finalScore: 55, isWinner: false },
            { matchParticipantId: 102, side: "CON", displayName: "Bình", finalScore: 61, isWinner: true },
          ],
        })
      )
    );
    renderReview();
    const done = await screen.findByTestId("finalized");
    expect(done).toHaveTextContent("Giám khảo chấm lại");
    expect(done).toHaveTextContent("Lý do: CON phản biện tốt hơn");
    expect(done).toHaveTextContent("61.0");
    expect(within(done).getByText("Thắng")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Chốt/ })).not.toBeInTheDocument();
  });
});
