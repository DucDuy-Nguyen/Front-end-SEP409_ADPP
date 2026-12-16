import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { extractPriorityFocus } from "../utils/priorityCoaching";
import { formatAiHintContent } from "../utils/aiHintFormatter";
import AICoachingPanel from "../components/debate/coaching/AICoachingPanel";
import { PriorityCoachingCard } from "../components/debate/coaching/PriorityCoaching";

const coaching = (overrides: Record<string, unknown> = {}) => ({
  priority_criterion: "Logic",
  focus_criteria: [
    {
      name: "Logic",
      current_score: 2,
      diagnosis: "Lập luận nhảy bước.",
      methods: ["Nêu tiền đề", "Nối bằng vì vậy"],
      application: "Ở vòng 2, thêm bước giải thích.",
      priority_detail: {
        where_to_fix: "Câu thứ hai của phần phản biện.",
        drill: "Viết 3 chuỗi tiền đề → kết luận.",
        checklist: ["Có tiền đề chưa?", "Kết luận có theo sau không?"],
      },
    },
    { name: "Evidence", current_score: 3, diagnosis: "Thiếu số liệu.", methods: ["Dẫn nguồn"], application: "Thêm một nguồn." },
  ],
  idea_development: { core_claim: "Luận điểm", directions: [], evidence_to_look_for: [] },
  ...overrides,
});

describe("extractPriorityFocus", () => {
  it("reads the priority criterion, its detail and the other criteria", () => {
    const p = extractPriorityFocus(coaching())!;
    expect(p.criterion).toBe("Logic");
    expect(p.label).toBe("Lập luận");
    expect(p.detail.checklist).toEqual(["Có tiền đề chưa?", "Kết luận có theo sau không?"]);
    expect(p.others.map((o) => o.name)).toEqual(["Evidence"]);
    expect(extractPriorityFocus(coaching({ priority_criterion: "Evidence" }))!.label).toBe("Dẫn chứng");
    expect(extractPriorityFocus(coaching({ priority_criterion: "Persuasiveness" }))!.label).toBe("Tính thuyết phục");
  });

  it("is null without a priority criterion or without its detail (balanced, older judgements)", () => {
    expect(extractPriorityFocus(null)).toBeNull();
    expect(extractPriorityFocus(coaching({ priority_criterion: null }))).toBeNull();
    const noDetail = coaching();
    delete (noDetail.focus_criteria[0] as Record<string, unknown>).priority_detail;
    expect(extractPriorityFocus(noDetail)).toBeNull();
  });

  it("the hint text leaves the priority criterion out (it is shown on its own), keeps the others", () => {
    const text = formatAiHintContent(coaching());
    expect(text).not.toContain("Lập luận nhảy bước.");
    expect(text).toContain("Thiếu số liệu.");
    // No priority: every criterion is in the text as before
    expect(formatAiHintContent(coaching({ priority_criterion: null }))).toContain("Lập luận nhảy bước.");
  });
});

describe("AI Hint panel", () => {
  it("marks the priority criterion 'Ưu tiên' with where to fix, the drill and the checklist", () => {
    render(
      <AICoachingPanel
        currentRound={2}
        advice={[{ type: "strategy", label: "Gợi ý", content: "Khác", priorityFocus: extractPriorityFocus(coaching()) }]}
      />
    );
    const block = screen.getByTestId("hint-priority-criterion");
    expect(within(block).getByTestId("priority-badge")).toHaveTextContent("Ưu tiên");
    expect(block).toHaveTextContent("Câu thứ hai của phần phản biện.");
    expect(block).toHaveTextContent("Viết 3 chuỗi tiền đề → kết luận.");
    expect(within(block).getAllByRole("checkbox")).toHaveLength(2);
  });

  it("without priority detail: no badge, no extra parts", () => {
    render(<AICoachingPanel currentRound={2} advice={[{ type: "strategy", label: "Gợi ý", content: "Nội dung" }]} />);
    expect(screen.queryByTestId("priority-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("priority-detail")).not.toBeInTheDocument();
  });
});

describe("Result card 'Cách cải thiện …'", () => {
  it("shows diagnosis → methods → application → where to fix → drill → checklist, others folded; no score", () => {
    render(<PriorityCoachingCard priority={extractPriorityFocus(coaching())!} />);
    const card = screen.getByTestId("priority-coaching-card");
    expect(screen.getByRole("heading", { name: "Cách cải thiện Lập luận" })).toBeInTheDocument();

    const content = card.textContent ?? "";
    const order = [
      "Lập luận nhảy bước.",
      "Nêu tiền đề",
      "Ở vòng 2, thêm bước giải thích.",
      "Câu thứ hai của phần phản biện.",
      "Viết 3 chuỗi tiền đề → kết luận.",
      "Có tiền đề chưa?",
    ].map((t) => content.indexOf(t));
    expect(order.every((pos) => pos >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(within(card).getAllByRole("checkbox").every((c) => (c as HTMLInputElement).disabled)).toBe(true);

    // The other criteria are folded until opened
    expect(card).not.toHaveTextContent("Thiếu số liệu.");
    // Shown with the label of CRITERION_LABELS, not the raw "Evidence"
    expect(screen.queryByRole("button", { name: "Evidence" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dẫn chứng" }));
    expect(card).toHaveTextContent("Thiếu số liệu.");
    // current_score is never shown
    expect(card).not.toHaveTextContent(/\/\s*5|điểm/i);
  });
});
