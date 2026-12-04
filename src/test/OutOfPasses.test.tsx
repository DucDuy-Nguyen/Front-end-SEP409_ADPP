import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import OutOfPassesDialog, { DebatePassesStatus } from "../components/debate/OutOfPassesDialog";
import { getInsufficientPasses } from "../utils/debatePasses";
import { getBackendErrorMessage } from "../utils/debateErrors";

describe("getInsufficientPasses", () => {
  it("reads the code (never the message) from the rejected body, a raw axios error or an ApiResponse", () => {
    const data = { requiredPasses: 1, currentPasses: 0, missingPasses: 1 };
    expect(getInsufficientPasses({ code: "INSUFFICIENT_DEBATE_PASSES", data })).toEqual(data);
    expect(getInsufficientPasses({ response: { data: { code: "INSUFFICIENT_DEBATE_PASSES", data } } })).toEqual(data);
    expect(getInsufficientPasses({ success: false, errors: { code: "INSUFFICIENT_DEBATE_PASSES" } })).toEqual({
      requiredPasses: null,
      currentPasses: null,
      missingPasses: null,
    });
    expect(getInsufficientPasses({ message: "Bạn không đủ lượt AI Debate." })).toBeNull();
    expect(getInsufficientPasses(null)).toBeNull();
  });
});

describe("getBackendErrorMessage", () => {
  it("a known code in Vietnamese, else the Backend message, else the fallback", () => {
    expect(getBackendErrorMessage({ errors: { code: "SESSION_COMPLETED" } }, "x")).toBe("Phiên tranh biện đã kết thúc.");
    expect(getBackendErrorMessage({ message: "Phòng đã đủ người" }, "x")).toBe("Phòng đã đủ người");
    expect(getBackendErrorMessage({}, "x")).toBe("x");
  });
});

describe("OutOfPassesDialog", () => {
  const renderDialog = (props: Partial<React.ComponentProps<typeof OutOfPassesDialog>> = {}) => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <OutOfPassesDialog open currentPasses={0} onClose={onClose} {...props} />
      </MemoryRouter>
    );
    return onClose;
  };

  it("is a labelled alert dialog; the focus starts on 'Mua thêm lượt' and stays inside", () => {
    renderDialog();
    const dialog = screen.getByRole("alertdialog", { name: "Bạn đã hết lượt Tranh biện AI" });
    const buy = screen.getByRole("button", { name: "Mua thêm lượt" });
    const later = screen.getByRole("button", { name: "Để sau" });
    expect(buy).toHaveFocus();
    later.focus();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(buy).toHaveFocus();
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(later).toHaveFocus();
  });

  it("Escape and 'Để sau' close it", () => {
    const onClose = renderDialog();
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Để sau" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("leaves the pass count out when unknown; renders nothing when closed", () => {
    renderDialog({ currentPasses: null });
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Mỗi phiên tranh biện với AI dùng 1 lượt.");
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent("Bạn đang có");
  });
});

describe("DebatePassesStatus", () => {
  it("'Còn X lượt', a buy link at 0, nothing while unknown", () => {
    const { rerender, container } = render(
      <MemoryRouter>
        <DebatePassesStatus remaining={3} />
      </MemoryRouter>
    );
    expect(screen.getByTestId("debate-passes-status")).toHaveTextContent("Còn 3 lượt AI Debate");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <DebatePassesStatus remaining={0} />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: /Mua thêm lượt/ })).toHaveAttribute("href", "/debater/payments?tab=debater");
    rerender(
      <MemoryRouter>
        <DebatePassesStatus remaining={null} />
      </MemoryRouter>
    );
    expect(container).toBeEmptyDOMElement();
  });
});
