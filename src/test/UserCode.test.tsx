import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { CopyUserCodeButton, UserCodeTag } from "../components/common/UserCode";
import CandidatePicker, { candidateBody } from "../pages/organizer/shared/CandidatePicker";
import { formatUserCode, isUserCode, normalizeUserCode, parseUserIdentifier, USER_CODE_NOT_FOUND } from "../utils/userCode";

vi.mock("../api/organizerApi", () => ({
  default: { getCandidates: vi.fn().mockResolvedValue({ success: true, data: [] }) },
}));

describe("userCode helpers", () => {
  it("a user ID is 5 letters or digits; shown upper case, sent lower case", () => {
    expect(isUserCode("47th5")).toBe(true);
    expect(isUserCode(" 47TH5 ")).toBe(true);
    expect(isUserCode("47th")).toBe(false);
    expect(isUserCode("47th56")).toBe(false);
    expect(isUserCode("47-h5")).toBe(false);
    expect(formatUserCode("47th5")).toBe("47TH5");
    expect(formatUserCode(null)).toBe("");
    expect(normalizeUserCode(" 47TH5 ")).toBe("47th5");
  });

  it("'ID người dùng hoặc email': 5 characters → { userCode }, '@' → { email }, else nothing", () => {
    expect(parseUserIdentifier("47TH5")).toEqual({ userCode: "47th5" });
    expect(parseUserIdentifier(" an@x.vn ")).toEqual({ email: "an@x.vn" });
    expect(parseUserIdentifier("Nguyễn An")).toBeNull();
    expect(parseUserIdentifier("1234")).toBeNull();
    expect(parseUserIdentifier("")).toBeNull();
  });

  it("the request body: a picked user by userId, a typed ID by userCode, an email by email", () => {
    expect(candidateBody({ userId: 3, label: "An" })).toEqual({ userId: 3 });
    expect(candidateBody({ userCode: "47th5", label: "47TH5" })).toEqual({ userCode: "47th5" });
    expect(candidateBody({ email: "an@x.vn", label: "an@x.vn" })).toEqual({ email: "an@x.vn" });
  });
});

describe("UserCodeTag and CopyUserCodeButton", () => {
  it("'ID: 47TH5' in monospace; nothing without a code (never the numeric id)", () => {
    const { rerender } = render(<UserCodeTag code="47th5" />);
    expect(screen.getByTestId("user-code")).toHaveTextContent("ID: 47TH5");
    expect(screen.getByText("47TH5")).toHaveClass("font-mono");
    rerender(<UserCodeTag code={null} />);
    expect(screen.queryByTestId("user-code")).not.toBeInTheDocument();
  });

  it("copies the ID and says 'Đã sao chép ID'", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const onCopied = vi.fn();
    render(<CopyUserCodeButton code="47th5" onCopied={onCopied} />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sao chép ID 47TH5" }));
    });

    expect(writeText).toHaveBeenCalledWith("47TH5");
    expect(onCopied).toHaveBeenCalledWith("Đã sao chép ID");
  });
});

describe("CandidatePicker: the organizer adds a participant or a judge", () => {
  const onPick = vi.fn();
  beforeEach(() => onPick.mockClear());

  const renderPicker = (error?: string) =>
    render(<CandidatePicker competitionId={5} purpose="judge" submitLabel="Thêm giám khảo" onPick={onPick} error={error} />);

  it("is labelled 'ID người dùng hoặc email'", () => {
    renderPicker();
    expect(screen.getByLabelText("ID người dùng hoặc email")).toBeInTheDocument();
  });

  it("a 5-character ID adds by { userCode }", () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText("ID người dùng hoặc email"), { target: { value: "47TH5" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm giám khảo theo ID 47TH5" }));
    expect(onPick).toHaveBeenCalledWith({ userCode: "47th5", label: "47TH5" });
  });

  it("text with '@' adds by { email }", () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText("ID người dùng hoặc email"), { target: { value: "an@x.vn" } });
    fireEvent.click(screen.getByRole("button", { name: "Thêm giám khảo theo email an@x.vn" }));
    expect(onPick).toHaveBeenCalledWith({ email: "an@x.vn", label: "an@x.vn" });
  });

  it("a name offers no direct add (it searches instead)", () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText("ID người dùng hoặc email"), { target: { value: "Nguyễn" } });
    expect(screen.queryByTestId("candidate-add-typed")).not.toBeInTheDocument();
  });

  it("'Không tìm thấy người dùng có ID này.' is shown inline, right under the input", () => {
    renderPicker(USER_CODE_NOT_FOUND);
    const input = screen.getByLabelText("ID người dùng hoặc email");
    const error = screen.getByTestId("candidate-error");
    expect(error).toHaveTextContent(USER_CODE_NOT_FOUND);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(USER_CODE_NOT_FOUND);
    // Right after the input, before any button
    expect(input.closest("div.relative")?.nextElementSibling).toBe(error);
  });
});
