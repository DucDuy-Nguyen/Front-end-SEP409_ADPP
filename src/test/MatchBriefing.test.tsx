import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import MatchBriefing from "../components/debate/room/MatchBriefing";
import DebateHeader from "../components/debate/room/DebateHeader";

// setup.ts treats the briefing as read for every room test: the real store is tested here
vi.unmock("../utils/matchBriefing");
import { hasSeenMatchBriefing, markMatchBriefingSeen } from "../utils/matchBriefing";

const base = {
  motion: "Nên cấm điện thoại trong trường học",
  proGuide: "Chứng minh lợi ích cho việc học.",
  conGuide: "Chứng minh tác hại của lệnh cấm.",
  onContinue: () => {},
};

describe("MatchBriefing", () => {
  beforeEach(() => sessionStorage.clear());

  it("shows the user's side, both sides' topic tasks, the 3 rounds and the grading", () => {
    render(<MatchBriefing {...base} mode="ai" side="con" isTeam={false} turnSeconds={180} preparationSeconds={60} />);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Nên cấm điện thoại trong trường học")).toBeInTheDocument();
    expect(screen.getByTestId("briefing-my-guide")).toHaveTextContent("Chứng minh tác hại của lệnh cấm.");
    expect(screen.getByText("Chứng minh lợi ích cho việc học.")).toBeInTheDocument();
    expect(screen.getByText("AI ở phe Ủng hộ")).toBeInTheDocument();
    expect(screen.getByText("Mỗi lượt nói tối đa 3 phút")).toBeInTheDocument();
    expect(screen.getByText("60 giây chuẩn bị trước mỗi lượt của bạn")).toBeInTheDocument();
    expect(screen.getByText(/AI chấm cả hai phe theo 5 tiêu chí/)).toBeInTheDocument();
    expect(screen.getByText("Dẫn chứng")).toBeInTheDocument();
  });

  it("1v1 order: PRO first in rounds 1-2, CON first in the closing; 2v2 alternates 4 turns", () => {
    const { unmount } = render(<MatchBriefing {...base} mode="1v1" side="pro" isTeam={false} />);
    expect(within(screen.getByTestId("briefing-round-1")).getByText("Thứ tự: PRO → CON")).toBeInTheDocument();
    expect(within(screen.getByTestId("briefing-round-3")).getByText("Thứ tự: CON → PRO")).toBeInTheDocument();
    unmount();
    render(<MatchBriefing {...base} mode="2v2" side="pro" isTeam />);
    expect(within(screen.getByTestId("briefing-round-3")).getByText("Thứ tự: PRO → CON → PRO → CON")).toBeInTheDocument();
    expect(screen.getByText(/hai thành viên của mỗi đội/)).toBeInTheDocument();
  });

  it("marks the user's own turn in words, not only by color", () => {
    render(<MatchBriefing {...base} mode="1v1" side="pro" isTeam={false} />);
    const round = screen.getByTestId("briefing-round-2");
    expect(within(round).getByText("Bạn cần")).toBeInTheDocument();
    expect(within(round).getByText("Đối thủ sẽ")).toBeInTheDocument();
  });

  it("competition: graded by judges; a running preparation clock is announced", () => {
    render(<MatchBriefing {...base} mode="competition" side="pro" isTeam={false} clockRunning />);
    expect(screen.getByText(/Trận giải đấu do giám khảo chấm/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Thời gian chuẩn bị đã bắt đầu");
  });

  it("the continue button has the focus and closes it", () => {
    const onContinue = vi.fn();
    render(<MatchBriefing {...base} mode="ai" side="pro" isTeam={false} onContinue={onContinue} />);
    const button = screen.getByTestId("match-briefing-continue");
    expect(button).toHaveFocus();
    // aria-modal: Tab and Shift+Tab stay inside the dialog
    fireEvent.keyDown(button, { key: "Tab" });
    expect(button).toHaveFocus();
    fireEvent.keyDown(button, { key: "Tab", shiftKey: true });
    expect(button).toHaveFocus();
    fireEvent.click(button);
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("opened again from 'Hướng dẫn': back-to-match label, Escape closes, no clock warning", () => {
    const onContinue = vi.fn();
    render(<MatchBriefing {...base} mode="1v1" side="pro" isTeam={false} clockRunning reopened onContinue={onContinue} />);
    expect(screen.getByTestId("match-briefing-continue")).toHaveTextContent("Quay lại trận đấu");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("first showing: Escape does not skip it", () => {
    const onContinue = vi.fn();
    render(<MatchBriefing {...base} mode="ai" side="pro" isTeam={false} onContinue={onContinue} />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onContinue).not.toHaveBeenCalled();
  });

  it("the header's 'Hướng dẫn' button opens it; no button without a handler", () => {
    const onOpenGuide = vi.fn();
    const props = {
      motionText: "M",
      mode: "1v1" as const,
      debaterSide: "pro" as const,
      secondsRemaining: 60,
      onExit: () => {},
      onSubmitDebate: () => {},
    };
    const { unmount } = render(<DebateHeader {...props} onOpenGuide={onOpenGuide} />);
    fireEvent.click(screen.getByRole("button", { name: "Xem hướng dẫn trận đấu" }));
    expect(onOpenGuide).toHaveBeenCalledTimes(1);
    unmount();
    render(<DebateHeader {...props} />);
    expect(screen.queryByTestId("header-open-guide-btn")).not.toBeInTheDocument();
  });

  it("remembers per session and user", () => {
    expect(hasSeenMatchBriefing(7, 1)).toBe(false);
    markMatchBriefingSeen(7, 1);
    expect(hasSeenMatchBriefing(7, 1)).toBe(true);
    expect(hasSeenMatchBriefing(7, 2)).toBe(false);
    expect(hasSeenMatchBriefing(8, 1)).toBe(false);
  });
});
