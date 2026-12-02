import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import EvidenceBank from "../pages/debater/Evidence/EvidenceBank";
import evidenceBankApi from "../api/evidenceBankApi";
import type { EvidenceFact, EvidenceFactPage } from "../types";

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
  topic: "technology",
  topicLabel: "Công nghệ",
  content: `Dẫn chứng số ${factId}`,
  citation: null,
  publisher: "VnExpress",
  url: `https://vnexpress.net/bai-${factId}`,
  publishedDate: "2024-03-12T00:00:00Z",
  score: null,
  isSaved: false,
  savedAt: null,
  ...over,
});

const pageOf = (items: EvidenceFact[], over: Partial<EvidenceFactPage> = {}): EvidenceFactPage => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 20,
  mode: "keyword",
  hasMore: false,
  ...over,
});

const renderPage = async () => {
  render(
    <MemoryRouter>
      <EvidenceBank />
    </MemoryRouter>
  );
  await waitFor(() => expect(api.getFacts).toHaveBeenCalled());
};

describe("Ngân hàng dẫn chứng (/debater/evidence)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getTopics.mockResolvedValue(
      ok([
        { code: "education", label: "Giáo dục", count: 12 },
        { code: "technology", label: "Công nghệ", count: 30 },
        { code: "environment", label: "Môi trường", count: 0 },
        { code: "society", label: "Xã hội", count: 5 },
      ])
    );
    api.getSaved.mockResolvedValue(ok(pageOf([], { total: 3, mode: "saved" })));
    api.getFacts.mockResolvedValue(ok(pageOf([fact(1), fact(2)], { total: 42 })));
  });

  it("topic chips with their counts (none for a topic with 0); keyword by default; 'N kết quả'", async () => {
    await renderPage();
    expect(await screen.findByRole("button", { name: /Công nghệ\s*30/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Giáo dục\s*12/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Môi trường/ })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Từ khoá" })).toHaveAttribute("aria-checked", "true");
    expect(api.getFacts).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "keyword", page: 1, pageSize: 20 }));
    expect(await screen.findByTestId("evidence-total")).toHaveTextContent("42 kết quả");
    expect(await screen.findByRole("tab", { name: "Đã lưu (3)" })).toBeInTheDocument();
  });

  it("a topic chip filters by its code", async () => {
    await renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Xã hội\s*5/ }));
    await waitFor(() => expect(api.getFacts).toHaveBeenLastCalledWith(expect.objectContaining({ topic: "society" })));
    expect(screen.getByRole("button", { name: /Xã hội\s*5/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("typing is debounced (400 ms) before searching", async () => {
    await renderPage();
    await screen.findByTestId("evidence-card-1");
    const calls = api.getFacts.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Tìm dẫn chứng"), { target: { value: "mạng xã hội" } });
    await new Promise((r) => setTimeout(r, 200));
    expect(api.getFacts).toHaveBeenCalledTimes(calls);
    await waitFor(() => expect(api.getFacts).toHaveBeenLastCalledWith(expect.objectContaining({ q: "mạng xã hội", mode: "keyword" })), {
      timeout: 1500,
    });
  });

  it("'Theo ý nghĩa' is only sent with words; a gentle relevance label, never the raw score", async () => {
    await renderPage();
    await screen.findByTestId("evidence-card-1");
    fireEvent.click(screen.getByRole("radio", { name: "Theo ý nghĩa" }));
    await waitFor(() => expect(api.getFacts).toHaveBeenCalled());
    expect(api.getFacts).not.toHaveBeenCalledWith(expect.objectContaining({ mode: "semantic" }));
    expect(screen.getByText(/Nhập nội dung để tìm theo ý nghĩa/)).toBeInTheDocument();

    api.getFacts.mockResolvedValue(
      ok(pageOf([fact(7, { score: 0.72 }), fact(8, { score: 0.53 }), fact(9, { score: 0.31 })], { total: null, mode: "semantic", hasMore: true }))
    );
    fireEvent.change(screen.getByLabelText("Tìm dẫn chứng"), { target: { value: "trẻ em nghiện điện thoại" } });
    await waitFor(
      () => expect(api.getFacts).toHaveBeenLastCalledWith(expect.objectContaining({ q: "trẻ em nghiện điện thoại", mode: "semantic" })),
      { timeout: 1500 }
    );
    const card7 = await screen.findByTestId("evidence-card-7");
    expect(within(card7).getByTestId("evidence-relevance")).toHaveTextContent("Rất liên quan");
    expect(within(screen.getByTestId("evidence-card-8")).getByTestId("evidence-relevance")).toHaveTextContent(/^Liên quan$/);
    expect(within(screen.getByTestId("evidence-card-9")).queryByTestId("evidence-relevance")).not.toBeInTheDocument();
    expect(screen.queryByText(/0[.,]72/)).not.toBeInTheDocument();
    // semantic: no total
    expect(screen.queryByTestId("evidence-total")).not.toBeInTheDocument();
  });

  it("a card: source 'publisher · date', 'Đọc bài gốc' in a new tab, no link without url, 'Cùng bài báo'", async () => {
    api.getFacts.mockResolvedValue(
      ok(
        pageOf([
          fact(1, { url: "https://a.vn/x" }),
          fact(2, { url: "https://a.vn/x", publishedDate: null }),
          fact(3, { url: null }),
        ])
      )
    );
    await renderPage();
    const c1 = await screen.findByTestId("evidence-card-1");
    expect(c1).toHaveTextContent("VnExpress · 12/3/2024");
    const link = within(c1).getByRole("link", { name: /Đọc bài gốc/ });
    expect(link).toHaveAttribute("href", "https://a.vn/x");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(within(c1).queryByTestId("evidence-same-article")).not.toBeInTheDocument();

    const c2 = screen.getByTestId("evidence-card-2");
    expect(within(c2).getByTestId("evidence-same-article")).toHaveTextContent("Cùng bài báo");
    expect(c2).not.toHaveTextContent("·");
    expect(within(screen.getByTestId("evidence-card-3")).queryByRole("link")).not.toBeInTheDocument();
  });

  it("only http(s) links are opened: a javascript: url gets no 'Đọc bài gốc'", async () => {
    api.getFacts.mockResolvedValue(ok(pageOf([fact(1, { url: "javascript:alert(1)" }), fact(2, { url: "ftp://x.vn/a" })])));
    await renderPage();
    expect(within(await screen.findByTestId("evidence-card-1")).queryByRole("link")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("evidence-card-2")).queryByRole("link")).not.toBeInTheDocument();
  });

  it("'Từ khoá | Theo ý nghĩa' is a radiogroup: one tab stop, arrow keys switch", async () => {
    await renderPage();
    const keyword = screen.getByRole("radio", { name: "Từ khoá" });
    const semantic = screen.getByRole("radio", { name: "Theo ý nghĩa" });
    expect(keyword).toHaveAttribute("tabindex", "0");
    expect(semantic).toHaveAttribute("tabindex", "-1");
    fireEvent.keyDown(keyword, { key: "ArrowRight" });
    expect(semantic).toHaveAttribute("aria-checked", "true");
    expect(semantic).toHaveFocus();
    fireEvent.keyDown(semantic, { key: "ArrowLeft" });
    expect(keyword).toHaveAttribute("aria-checked", "true");
  });

  it("'Sao chép trích dẫn' copies '\"content\" — publisher, url'", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await renderPage();
    const c1 = await screen.findByTestId("evidence-card-1");
    await act(async () => {
      fireEvent.click(within(c1).getByRole("button", { name: "Sao chép trích dẫn" }));
    });
    expect(writeText).toHaveBeenCalledWith('"Dẫn chứng số 1" — VnExpress, https://vnexpress.net/bai-1');
    expect(await screen.findByText("Đã sao chép trích dẫn")).toBeInTheDocument();
  });

  it("a long text is clamped with 'Xem thêm'", async () => {
    api.getFacts.mockResolvedValue(ok(pageOf([fact(1, { content: "x".repeat(400) })])));
    await renderPage();
    const c1 = await screen.findByTestId("evidence-card-1");
    const more = within(c1).getByRole("button", { name: "Xem thêm" });
    expect(c1.querySelector("p.line-clamp-4")).not.toBeNull();
    fireEvent.click(more);
    expect(within(c1).getByRole("button", { name: "Thu gọn" })).toHaveAttribute("aria-expanded", "true");
    expect(c1.querySelector("p.line-clamp-4")).toBeNull();
  });

  it("bookmark: saved at once, the count goes up", async () => {
    api.save.mockResolvedValue(ok(fact(1, { isSaved: true })));
    await renderPage();
    const c1 = await screen.findByTestId("evidence-card-1");
    await screen.findByRole("tab", { name: "Đã lưu (3)" });
    await act(async () => {
      fireEvent.click(within(c1).getByRole("button", { name: /^Lưu dẫn chứng/ }));
    });
    expect(api.save).toHaveBeenCalledWith(1);
    expect(within(c1).getByRole("button", { name: /^Bỏ lưu dẫn chứng/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("tab", { name: "Đã lưu (4)" })).toBeInTheDocument();
  });

  it("bookmark refused (409 SAVED_LIMIT_REACHED): rolled back with a message", async () => {
    api.save.mockRejectedValue({ success: false, status: 409, errors: { code: "SAVED_LIMIT_REACHED" } });
    await renderPage();
    const c1 = await screen.findByTestId("evidence-card-1");
    await screen.findByRole("tab", { name: "Đã lưu (3)" });
    await act(async () => {
      fireEvent.click(within(c1).getByRole("button", { name: /^Lưu dẫn chứng/ }));
    });
    expect(await screen.findByText(/đã lưu tối đa 500 dẫn chứng/)).toBeInTheDocument();
    expect(within(c1).getByRole("button", { name: /^Lưu dẫn chứng/ })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("tab", { name: "Đã lưu (3)" })).toBeInTheDocument();
  });

  it("'Đã lưu': the saved list; unsaving there takes the card away", async () => {
    api.getSaved.mockResolvedValue(ok(pageOf([fact(5, { isSaved: true })], { total: 1, mode: "saved" })));
    api.unsave.mockResolvedValue(ok({}));
    await renderPage();
    fireEvent.click(await screen.findByRole("tab", { name: "Đã lưu (1)" }));
    const c5 = await screen.findByTestId("evidence-card-5");
    expect(screen.queryByLabelText("Tìm dẫn chứng")).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(c5).getByRole("button", { name: /^Bỏ lưu dẫn chứng/ }));
    });
    expect(api.unsave).toHaveBeenCalledWith(5);
    expect(screen.queryByTestId("evidence-card-5")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Đã lưu (0)" })).toBeInTheDocument();
  });

  it("'Xem thêm' loads the next page and appends it", async () => {
    api.getFacts.mockResolvedValueOnce(ok(pageOf([fact(1)], { total: 2, hasMore: true })));
    await renderPage();
    await screen.findByTestId("evidence-card-1");
    api.getFacts.mockResolvedValueOnce(ok(pageOf([fact(2)], { total: 2, page: 2, hasMore: false })));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Xem thêm" }));
    });
    expect(api.getFacts).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
    expect(await screen.findByTestId("evidence-card-2")).toBeInTheDocument();
    expect(screen.getByTestId("evidence-card-1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xem thêm" })).not.toBeInTheDocument();
  });

  it("nothing found: the empty message", async () => {
    api.getFacts.mockResolvedValue(ok(pageOf([], { total: 0 })));
    await renderPage();
    expect(await screen.findByTestId("evidence-empty")).toHaveTextContent(
      "Không tìm thấy dẫn chứng phù hợp. Thử 'Theo ý nghĩa' hoặc từ khoá khác."
    );
  });

  it("503 EVIDENCE_BANK_UNAVAILABLE: an error with 'Thử lại', no crash", async () => {
    api.getFacts.mockRejectedValueOnce({ success: false, status: 503, errors: { code: "EVIDENCE_BANK_UNAVAILABLE" } });
    await renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("tạm thời không khả dụng");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    });
    expect(await screen.findByTestId("evidence-card-1")).toBeInTheDocument();
  });
});
