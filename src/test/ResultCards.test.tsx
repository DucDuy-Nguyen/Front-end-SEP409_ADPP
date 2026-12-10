import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CriterionCard, InsightCard, firstSentence } from "../components/debate/result/ResultCards";

const criterion = (over: Partial<Parameters<typeof CriterionCard>[0]["criterion"]> = {}) => ({
  key: "logic",
  label: "Lập luận",
  score: 4,
  maxScore: 5,
  percent: 80,
  reasoning: "Lập luận chặt chẽ. Tuy nhiên thiếu số liệu ở vòng hai.",
  ...over,
});

describe("firstSentence", () => {
  it("keeps the first sentence, or the whole text when there is no full stop", () => {
    expect(firstSentence("Câu một. Câu hai.")).toBe("Câu một.");
    expect(firstSentence("  Không có dấu chấm  ")).toBe("Không có dấu chấm");
    expect(firstSentence("Giá trị 3.5 điểm là tốt. Câu sau.")).toBe("Giá trị 3.5 điểm là tốt.");
  });
});

describe("CriterionCard", () => {
  it("shows the score and one line, the full reasoning behind Chi tiết", () => {
    render(<CriterionCard criterion={criterion()} />);
    expect(screen.getByText("4/5")).toBeInTheDocument();
    expect(screen.getByText("Lập luận chặt chẽ.")).toBeInTheDocument();
    expect(screen.getByText("Chi tiết")).toBeInTheDocument();
    expect(screen.getByText("Lập luận chặt chẽ. Tuy nhiên thiếu số liệu ở vòng hai.")).toBeInTheDocument();
  });

  it("has no Chi tiết when the reasoning is one sentence, and says Chưa chấm without a score", () => {
    const { rerender } = render(<CriterionCard criterion={criterion({ reasoning: "Một câu duy nhất." })} />);
    expect(screen.queryByText("Chi tiết")).not.toBeInTheDocument();
    rerender(<CriterionCard criterion={criterion({ score: null, percent: null })} />);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("Chưa chấm")).toBeInTheDocument();
    expect(screen.queryByText("Chi tiết")).not.toBeInTheDocument();
  });
});

describe("InsightCard", () => {
  it("shows the first items and the rest behind +N ý khác", () => {
    render(<InsightCard title="Điểm mạnh" tone="blue" icon={null} items={["a", "b", "c", "d", "e"]} limit={3} />);
    expect(screen.getByText("c")).toBeInTheDocument();
    expect(screen.queryByText("d")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "+2 ý khác" }));
    expect(screen.getByText("e")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn" }));
    expect(screen.queryByText("d")).not.toBeInTheDocument();
  });

  it("has no toggle within the limit, and an empty state", () => {
    const { rerender } = render(<InsightCard title="X" tone="amber" icon={null} items={["a"]} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    rerender(<InsightCard title="X" tone="amber" icon={null} items={[]} />);
    expect(screen.getByText("Chưa có dữ liệu.")).toBeInTheDocument();
  });
});
