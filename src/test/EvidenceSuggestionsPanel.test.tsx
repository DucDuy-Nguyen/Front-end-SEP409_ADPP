import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import EvidenceSuggestionsPanel, { clearEvidenceSuggestionsCache } from "../components/evidence/EvidenceSuggestionsPanel";
import DebateSidebar from "../components/debate/room/DebateSidebar";
import evidenceBankApi from "../api/evidenceBankApi";
import type { EvidenceFact } from "../types";

vi.mock("../api/evidenceBankApi", () => ({
  default: {
    getTopics: vi.fn(),
    getFacts: vi.fn(),
    getSaved: vi.fn(),
    save: vi.fn(),
    unsave: vi.fn(),
    getSessionSuggestions: vi.fn(),
  },
}));

const api = vi.mocked(evidenceBankApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const fact = (factId: number, over: Partial<EvidenceFact> = {}): EvidenceFact => ({
  factId,
  topic: "society",
  topicLabel: "Xã hội",
  content: `Gợi ý ${factId}`,
  publisher: "Tuổi Trẻ",
  url: `https://tuoitre.vn/${factId}`,
  publishedDate: null,
  isSaved: false,
  ...over,
});

const suggestions = (items: EvidenceFact[], query: string | null = null) =>
  ok({ sessionId: 77, motion: "Nên cấm điện thoại trong trường học", topic: "society", query, items });

describe("Phòng luyện tập: tab 'Dẫn chứng'", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearEvidenceSuggestionsCache();
    api.getSessionSuggestions.mockResolvedValue(suggestions([fact(1), fact(2)]));
  });

  it("suggestions for the motion (no q), compact cards with source, link and bookmark; the bank in a new tab", async () => {
    render(<EvidenceSuggestionsPanel sessionId={77} />);
    expect(await screen.findByTestId("evidence-suggestions-heading")).toHaveTextContent(
      "Gợi ý cho đề: Nên cấm điện thoại trong trường học"
    );
    expect(api.getSessionSuggestions).toHaveBeenCalledWith(77, {});
    const c1 = screen.getByTestId("evidence-card-1");
    expect(c1).toHaveTextContent("Tuổi Trẻ");
    expect(within(c1).getByRole("link", { name: /Đọc bài gốc/ })).toHaveAttribute("target", "_blank");
    expect(within(c1).getByRole("button", { name: /^Lưu dẫn chứng/ })).toBeInTheDocument();
    expect(within(c1).queryByRole("button", { name: "Sao chép trích dẫn" })).not.toBeInTheDocument();
    expect(within(c1).queryByText(/Chèn vào lập luận/)).not.toBeInTheDocument();

    const bank = screen.getByRole("link", { name: /Mở ngân hàng dẫn chứng/ });
    expect(bank).toHaveAttribute("href", "/debater/evidence");
    expect(bank).toHaveAttribute("target", "_blank");
    expect(bank).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("kept for the session: opening the tab again does not ask again", async () => {
    const { unmount } = render(<EvidenceSuggestionsPanel sessionId={77} />);
    await screen.findByTestId("evidence-card-1");
    unmount();
    render(<EvidenceSuggestionsPanel sessionId={77} />);
    expect(screen.getByTestId("evidence-card-1")).toBeInTheDocument();
    expect(api.getSessionSuggestions).toHaveBeenCalledTimes(1);
  });

  it("the search asks again with q (debounced); clearing it goes back to the motion's suggestions from the cache", async () => {
    render(<EvidenceSuggestionsPanel sessionId={77} />);
    await screen.findByTestId("evidence-card-1");
    api.getSessionSuggestions.mockResolvedValueOnce(suggestions([fact(9)], "học sinh"));
    fireEvent.change(screen.getByLabelText("Tìm dẫn chứng cho trận này"), { target: { value: "học sinh" } });
    await waitFor(() => expect(api.getSessionSuggestions).toHaveBeenLastCalledWith(77, { q: "học sinh" }), { timeout: 1500 });
    expect(await screen.findByTestId("evidence-card-9")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Xoá tìm kiếm/ }));
    expect(await screen.findByTestId("evidence-card-1", {}, { timeout: 1500 })).toBeInTheDocument();
    expect(api.getSessionSuggestions).toHaveBeenCalledTimes(2);
  });

  it("what was typed is still there when the tab opens again (from the cache, no new call)", async () => {
    const { unmount } = render(<EvidenceSuggestionsPanel sessionId={77} />);
    await screen.findByTestId("evidence-card-1");
    api.getSessionSuggestions.mockResolvedValueOnce(suggestions([fact(9)], "học sinh"));
    fireEvent.change(screen.getByLabelText("Tìm dẫn chứng cho trận này"), { target: { value: "học sinh" } });
    expect(await screen.findByTestId("evidence-card-9", {}, { timeout: 1500 })).toBeInTheDocument();
    unmount();

    render(<EvidenceSuggestionsPanel sessionId={77} />);
    expect(screen.getByLabelText("Tìm dẫn chứng cho trận này")).toHaveValue("học sinh");
    expect(screen.getByTestId("evidence-card-9")).toBeInTheDocument();
    expect(api.getSessionSuggestions).toHaveBeenCalledTimes(2);
  });

  it("a bookmark is optimistic and rolled back on failure", async () => {
    api.save.mockRejectedValue({ success: false, status: 404, errors: { code: "NOT_FOUND" } });
    render(<EvidenceSuggestionsPanel sessionId={77} />);
    const c1 = await screen.findByTestId("evidence-card-1");
    await act(async () => {
      fireEvent.click(within(c1).getByRole("button", { name: /^Lưu dẫn chứng/ }));
    });
    expect(api.save).toHaveBeenCalledWith(1);
    expect(within(c1).getByRole("button", { name: /^Lưu dẫn chứng/ })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByText("Dẫn chứng này không còn tồn tại.").length).toBeGreaterThan(0);
  });

  it("403 in a competition: a message, no 'Thử lại'", async () => {
    api.getSessionSuggestions.mockRejectedValue({ success: false, status: 403, errors: { code: "EVIDENCE_NOT_ALLOWED_IN_COMPETITION" } });
    render(<EvidenceSuggestionsPanel sessionId={77} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("trận đấu của giải");
    expect(screen.queryByRole("button", { name: "Thử lại" })).not.toBeInTheDocument();
  });

  it("503: 'Thử lại' asks again", async () => {
    api.getSessionSuggestions.mockRejectedValueOnce({ success: false, status: 503, errors: { code: "EVIDENCE_BANK_UNAVAILABLE" } });
    render(<EvidenceSuggestionsPanel sessionId={77} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("tạm thời không khả dụng");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    });
    expect(await screen.findByTestId("evidence-card-1")).toBeInTheDocument();
  });
});

describe("DebateSidebar: the 'Dẫn chứng' tab", () => {
  const team = { teamName: "PRO", members: [] } as never;
  const base = {
    isOpen: true,
    proTeam: team,
    conTeam: team,
    currentRound: 1,
    casePlan: null,
    evaluationResult: null,
    onTabChange: vi.fn(),
    onClose: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    clearEvidenceSuggestionsCache();
    api.getSessionSuggestions.mockResolvedValue(suggestions([fact(1)]));
  });

  it("next to the coach tab in practice rooms (AI, 1v1); opening it shows the suggestions", async () => {
    const { rerender } = render(<DebateSidebar {...base} mode="ai" activeTab="coach" evidenceSessionId={77} />);
    expect(screen.getByRole("button", { name: "Dẫn chứng" })).toBeInTheDocument();
    rerender(<DebateSidebar {...base} mode="1v1" activeTab="evidence" evidenceSessionId={77} />);
    expect(await screen.findByTestId("evidence-card-1")).toBeInTheDocument();
  });

  it("never in a competition, nor without a Backend session", () => {
    const { rerender } = render(<DebateSidebar {...base} mode="competition" activeTab="evidence" evidenceSessionId={77} />);
    expect(screen.queryByRole("button", { name: "Dẫn chứng" })).not.toBeInTheDocument();
    rerender(<DebateSidebar {...base} mode="ai" activeTab="coach" evidenceSessionId={null} />);
    expect(screen.queryByRole("button", { name: "Dẫn chứng" })).not.toBeInTheDocument();
    expect(api.getSessionSuggestions).not.toHaveBeenCalled();
  });
});
