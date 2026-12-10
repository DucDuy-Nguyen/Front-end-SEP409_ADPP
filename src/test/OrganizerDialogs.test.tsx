import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import RegistrationsTab from "../pages/organizer/Competitions/tabs/RegistrationsTab";
import JudgesTab from "../pages/organizer/Competitions/tabs/JudgesTab";
import { BRACKET_HINT, errorMessage } from "../pages/organizer/shared/organizerUi";
import competitionApi from "../api/competitionApi";
import organizerApi from "../api/organizerApi";

vi.mock("../api/competitionApi", () => ({
  default: {
    getRegistrations: vi.fn(),
    getTeams: vi.fn(),
    getBracket: vi.fn(),
    approveRegistration: vi.fn(),
    rejectRegistration: vi.fn(),
    updateRegistrationStatus: vi.fn(),
  },
}));
vi.mock("../api/organizerApi", () => ({
  default: { addParticipant: vi.fn(), getCandidates: vi.fn(), addJudge: vi.fn(), removeJudge: vi.fn() },
}));

const api = vi.mocked(competitionApi);
const org = vi.mocked(organizerApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const competition = {
  competitionId: 5,
  title: "Giải",
  createdBy: 1,
  competitionType: "INDIVIDUAL" as const,
  registrationStart: "",
  registrationEnd: "",
  startDate: "",
  status: "RegistrationClosed",
  isPublic: true,
  createdAt: "",
};

const registration = {
  registrationId: 31,
  competitionId: 5,
  userId: 9,
  userName: "Lan",
  userEmail: "lan@x.vn",
  status: "Approved",
  registeredAt: "2026-11-20T00:00:00Z",
};

describe("errorMessage", () => {
  it("409 uses the server message, and points to the bracket when it is the reason", () => {
    expect(errorMessage({ status: 409, message: "Sai trạng thái." })).toBe("Sai trạng thái.");
    expect(errorMessage({ status: 409, message: "Competition already has a bracket." })).toBe(
      `Competition already has a bracket. ${BRACKET_HINT}`
    );
    expect(errorMessage({ status: 403, message: "x" })).toBe("Bạn không có quyền thực hiện thao tác này.");
  });
});

describe("RegistrationsTab reason dialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getRegistrations.mockResolvedValue(ok([registration]));
    api.getBracket.mockResolvedValue(ok({ isPreview: true, rounds: [] }));
  });

  const openRemove = async () => {
    render(<RegistrationsTab competition={competition} />);
    fireEvent.click(await screen.findByRole("button", { name: "Loại" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Lý do (bắt buộc)"), { target: { value: "Vi phạm quy định" } });
    return dialog;
  };

  it("a 409 keeps the dialog open and shows the server message inside it", async () => {
    api.updateRegistrationStatus.mockRejectedValue({ status: 409, message: "Không thể loại khi đã có bracket." });
    const dialog = await openRemove();
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận" }));

    await waitFor(() => expect(api.updateRegistrationStatus).toHaveBeenCalledWith(5, 31, "Vi phạm quy định"));
    const alert = await within(dialog).findByRole("alert");
    expect(alert).toHaveTextContent("Không thể loại khi đã có bracket.");
    expect(alert).toHaveTextContent(BRACKET_HINT);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    // The reason typed is kept
    expect(within(dialog).getByLabelText("Lý do (bắt buộc)")).toHaveValue("Vi phạm quy định");
  });

  it("the error is cleared when the dialog is closed and opened again", async () => {
    api.updateRegistrationStatus.mockRejectedValue({ status: 409, message: "Sai trạng thái." });
    const dialog = await openRemove();
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Hủy" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Loại" }));
    expect(within(screen.getByRole("dialog")).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("success closes the dialog", async () => {
    api.updateRegistrationStatus.mockResolvedValue(ok({}));
    const dialog = await openRemove();
    fireEvent.click(within(dialog).getByRole("button", { name: "Xác nhận" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Đã loại Lan.")).toBeInTheDocument();
  });
});

describe("JudgesTab remove sheet", () => {
  beforeEach(() => vi.clearAllMocks());

  it("asks first, and a failure stays inside the sheet", async () => {
    org.removeJudge.mockRejectedValue({ status: 409, message: "Giám khảo đang chấm một trận." });
    const judges = [{ competitionJudgeId: 1, competitionId: 5, userId: 3, fullName: "Thầy Minh", email: "minh@x.vn", assignedAt: "" }];
    render(<JudgesTab competitionId={5} judges={judges} onChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Xóa giám khảo Thầy Minh" }));
    const sheet = screen.getByRole("alertdialog");
    expect(sheet).toHaveTextContent("Các trận chưa chấm của người này sẽ trở về trạng thái chưa có giám khảo.");
    fireEvent.click(within(sheet).getByRole("button", { name: "Xóa giám khảo" }));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Giám khảo đang chấm một trận.");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});
