import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import ScoringWeightsTab from "../pages/organizer/Competitions/tabs/ScoringWeightsTab";
import competitionApi from "../api/competitionApi";
import type { CompetitionCriteriaWeights, CompetitionDetail } from "../types";

vi.mock("../api/competitionApi", () => ({
  default: { getCriteriaWeights: vi.fn(), updateCriteriaWeights: vi.fn(), resetCriteriaWeights: vi.fn() },
}));

const api = vi.mocked(competitionApi);

const competition = { competitionId: 12, title: "Giải A", status: "Draft", isBlocked: false } as unknown as CompetitionDetail;

const weights = (over: Partial<CompetitionCriteriaWeights> = {}): CompetitionCriteriaWeights => ({
  competitionId: 12,
  isCustom: false,
  canEdit: true,
  criteria: [
    { criteriaId: 1, criterionCode: "LOGIC", criteriaName: "Logic", description: "Lập luận chặt chẽ", maxScore: 10, weightPercent: 20 },
    { criteriaId: 2, criterionCode: "EVIDENCE", criteriaName: "Dẫn chứng", maxScore: 10, weightPercent: 20 },
    { criteriaId: 3, criterionCode: "RELEVANCE", criteriaName: "Bám đề", maxScore: 10, weightPercent: 20 },
    { criteriaId: 4, criterionCode: "STRUCTURE", criteriaName: "Bố cục", maxScore: 10, weightPercent: 20 },
    { criteriaId: 5, criterionCode: "PERSUASIVENESS", criteriaName: "Thuyết phục", maxScore: 10, weightPercent: 20 },
  ],
  ...over,
});

const renderTab = (props: Partial<React.ComponentProps<typeof ScoringWeightsTab>> = {}) =>
  render(<ScoringWeightsTab competition={competition} isOwner {...props} />);

describe("ScoringWeightsTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows every criterion the API returns, with sliders, lock buttons and the default badge", async () => {
    api.getCriteriaWeights.mockResolvedValue({ success: true, message: "", data: weights() } as never);
    renderTab();
    const sliders = await screen.findAllByRole("slider");
    expect(sliders).toHaveLength(5);
    expect(sliders[0]).toHaveAttribute("aria-valuetext", "Logic 20%");
    expect(screen.getByTestId("weight-lock-1")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("weights-source")).toHaveTextContent("Mặc định hệ thống");
    expect(screen.getByRole("button", { name: /Lưu/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cân bằng" })).toHaveAttribute("aria-pressed", "true");
  });

  it("is view-only when canEdit is false: no slider, lock, preset or save, and a note", async () => {
    api.getCriteriaWeights.mockResolvedValue({ success: true, message: "", data: weights({ canEdit: false, isCustom: true }) } as never);
    renderTab();
    expect(await screen.findByTestId("weights-readonly-note")).toHaveTextContent("Giải đã bắt đầu, không thể đổi tỉ lệ");
    expect(screen.queryAllByRole("slider")).toHaveLength(0);
    expect(screen.queryByTestId("weight-lock-1")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cân bằng" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Lưu/ })).toBeNull();
    expect(screen.getByTestId("weight-value-1")).toHaveTextContent("20%");
    expect(screen.getByTestId("weights-source")).toHaveTextContent("Tùy chỉnh");
  });

  it("is view-only for a judge (not the owner) even when the API says canEdit", async () => {
    api.getCriteriaWeights.mockResolvedValue({ success: true, message: "", data: weights() } as never);
    renderTab({ isOwner: false });
    expect(await screen.findByTestId("weights-readonly-note")).toHaveTextContent("Chỉ chủ giải mới chỉnh được tỉ lệ.");
    expect(screen.queryAllByRole("slider")).toHaveLength(0);
  });

  it("saves with a PUT of every criteriaId and weightPercent = bp / 100, then shows the BE message", async () => {
    api.getCriteriaWeights.mockResolvedValue({ success: true, message: "", data: weights() } as never);
    api.updateCriteriaWeights.mockImplementation(async (_id, body) => ({
      success: true,
      message: "Đã cập nhật tỉ lệ tiêu chí.",
      data: weights({ isCustom: true, criteria: weights().criteria.map((c, i) => ({ ...c, weightPercent: body.criteria[i].weightPercent })) }),
    }) as never);
    const onDirty = vi.fn();
    renderTab({ onDirtyChange: onDirty });
    const slider = await screen.findByTestId("weight-slider-1");

    fireEvent.change(slider, { target: { value: "3000" } });
    expect(onDirty).toHaveBeenLastCalledWith(true);
    // Locked criteria keep their value, the others share the rest
    fireEvent.click(screen.getByTestId("weight-lock-2"));
    fireEvent.change(screen.getByTestId("weight-input-1"), { target: { value: "33,34" } });
    fireEvent.blur(screen.getByTestId("weight-input-1"));

    const save = screen.getByRole("button", { name: /Lưu/ });
    expect(save).toBeEnabled();
    fireEvent.click(save);

    await waitFor(() => expect(api.updateCriteriaWeights).toHaveBeenCalledTimes(1));
    const [id, body] = api.updateCriteriaWeights.mock.calls[0];
    expect(id).toBe(12);
    expect(body.criteria.map((c) => c.criteriaId)).toEqual([1, 2, 3, 4, 5]);
    // 30 → LOGIC, the other four 17.5 each; EVIDENCE locked at 17.5; LOGIC 33.34 → 49.16 over the three open ones
    expect(body.criteria.map((c) => c.weightPercent)).toEqual([33.34, 17.5, 16.39, 16.39, 16.38]);
    expect(Math.round(body.criteria.reduce((a, c) => a + c.weightPercent * 100, 0))).toBe(10000);
    expect(await screen.findByText("Đã cập nhật tỉ lệ tiêu chí.")).toBeInTheDocument();
    expect(screen.getByTestId("weights-source")).toHaveTextContent("Tùy chỉnh");
    expect(screen.getByRole("button", { name: /Lưu/ })).toBeDisabled();
  });

  it("shows the BE message of a 400 as it is and keeps the changes", async () => {
    api.getCriteriaWeights.mockResolvedValue({ success: true, message: "", data: weights() } as never);
    api.updateCriteriaWeights.mockRejectedValue({ status: 400, message: "Tổng trọng số phải bằng 100." });
    renderTab();
    fireEvent.change(await screen.findByTestId("weight-slider-3"), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: /Lưu/ }));
    expect(await screen.findByText("Tổng trọng số phải bằng 100.")).toBeInTheDocument();
    expect(screen.getByTestId("weight-slider-3")).toHaveValue("5000");
    expect(screen.getByRole("button", { name: /Lưu/ })).toBeEnabled();
  });

  it("turns view-only after a 409", async () => {
    api.getCriteriaWeights.mockResolvedValue({ success: true, message: "", data: weights() } as never);
    api.updateCriteriaWeights.mockRejectedValue({ status: 409, message: "Giải đã bắt đầu." });
    renderTab();
    fireEvent.change(await screen.findByTestId("weight-slider-1"), { target: { value: "4000" } });
    fireEvent.click(screen.getByRole("button", { name: /Lưu/ }));
    expect(await screen.findByText("Giải đã bắt đầu.")).toBeInTheDocument();
    expect(screen.queryAllByRole("slider")).toHaveLength(0);
    expect(screen.getByTestId("weight-value-1")).toHaveTextContent("20%");
  });

  it("cannot lock a criterion when it would leave only one open", async () => {
    api.getCriteriaWeights.mockResolvedValue({ success: true, message: "", data: weights() } as never);
    renderTab();
    await screen.findAllByRole("slider");
    fireEvent.click(screen.getByTestId("weight-lock-1"));
    fireEvent.click(screen.getByTestId("weight-lock-2"));
    fireEvent.click(screen.getByTestId("weight-lock-3"));
    expect(screen.getByTestId("weight-lock-3")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("weight-lock-4")).toBeDisabled();
    expect(screen.getByTestId("weight-lock-5")).toBeDisabled();
    expect(screen.getByTestId("weight-slider-1")).toBeDisabled();
  });

  it("applies a preset, and Hoàn tác goes back to the last loaded weights", async () => {
    api.getCriteriaWeights.mockResolvedValue({ success: true, message: "", data: weights() } as never);
    renderTab();
    await screen.findAllByRole("slider");
    fireEvent.click(screen.getByRole("button", { name: "Ưu tiên lập luận" }));
    expect(screen.getByRole("button", { name: "Ưu tiên lập luận" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("weight-slider-1")).toHaveValue("3000");

    fireEvent.click(screen.getByRole("button", { name: /Ưu tiên một tiêu chí/ }));
    fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "Bố cục" }));
    expect(screen.getByRole("button", { name: /Ưu tiên: Bố cục/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("weight-slider-4")).toHaveValue("5000");

    fireEvent.click(screen.getByRole("button", { name: /Hoàn tác/ }));
    expect(screen.getByTestId("weight-slider-4")).toHaveValue("2000");
    expect(screen.getByRole("button", { name: /Lưu/ })).toBeDisabled();
  });

  it("asks before going back to the system default when there are unsaved changes, then calls DELETE", async () => {
    api.getCriteriaWeights.mockResolvedValue({ success: true, message: "", data: weights({ isCustom: true }) } as never);
    api.resetCriteriaWeights.mockResolvedValue({ success: true, message: "Đã về mặc định.", data: weights() } as never);
    renderTab();
    fireEvent.change(await screen.findByTestId("weight-slider-1"), { target: { value: "4000" } });
    fireEvent.click(screen.getByRole("button", { name: "Mặc định hệ thống" }));
    expect(api.resetCriteriaWeights).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Về mặc định" }));
    await waitFor(() => expect(api.resetCriteriaWeights).toHaveBeenCalledWith(12));
    expect(await screen.findByText("Đã về mặc định.")).toBeInTheDocument();
    expect(screen.getByTestId("weights-source")).toHaveTextContent("Mặc định hệ thống");
  });
});
