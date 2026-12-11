import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import JudgeSetup, { competitionDateRange } from "../pages/public/JudgeSetup/JudgeSetup";
import { judgeAccountApi } from "../api/organizerApi";

vi.mock("../api/organizerApi", () => ({
  default: {},
  judgeAccountApi: { getSetup: vi.fn(), completeSetup: vi.fn() },
}));
// The shell's showcase is not under test
vi.mock("../components/auth/AppleAuthShell", () => ({
  default: ({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {subtitle && <p>{subtitle}</p>}
      {children}
    </div>
  ),
}));

const api = vi.mocked(judgeAccountApi);

const LoginProbe = () => {
  const location = useLocation();
  return <p data-testid="login-state">{JSON.stringify(location.state)}</p>;
};

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/judge-setup" element={<JudgeSetup />} />
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>
  );

describe("/judge-setup", () => {
  beforeEach(() => vi.clearAllMocks());

  it("greets the judge, checks the passwords, then sets it and goes to sign-in with the email filled in", async () => {
    api.getSetup.mockResolvedValue({ success: true, message: "", data: { fullName: "Thầy Minh", email: "minh@x.vn" } } as never);
    api.completeSetup.mockResolvedValue({ success: true, message: "", data: {} } as never);
    renderAt("/judge-setup?token=abc");

    expect(await screen.findByRole("heading", { name: "Xin chào Thầy Minh" })).toBeInTheDocument();
    expect(screen.getByTestId("judge-setup-email")).toHaveTextContent("minh@x.vn");
    expect(api.getSetup).toHaveBeenCalledWith("abc");

    const submit = screen.getByRole("button", { name: "Đặt mật khẩu" });
    fireEvent.change(screen.getByLabelText(/Mật khẩu mới/), { target: { value: "short" } });
    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu/), { target: { value: "short" } });
    fireEvent.click(submit);
    expect(screen.getByRole("alert")).toHaveTextContent("Mật khẩu cần tối thiểu 8 ký tự.");

    fireEvent.change(screen.getByLabelText(/Mật khẩu mới/), { target: { value: "matkhau123" } });
    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu/), { target: { value: "matkhau124" } });
    fireEvent.click(submit);
    expect(screen.getByRole("alert")).toHaveTextContent("Mật khẩu nhập lại không khớp.");
    expect(api.completeSetup).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu/), { target: { value: "matkhau123" } });
    fireEvent.click(submit);
    await waitFor(() => expect(api.completeSetup).toHaveBeenCalledWith({ token: "abc", newPassword: "matkhau123" }));
    expect(await screen.findByTestId("login-state", undefined, { timeout: 3000 })).toHaveTextContent('"email":"minh@x.vn"');
  });

  it("an expired or used link shows the BE message and asks for a new invitation", async () => {
    api.getSetup.mockRejectedValue({ status: 400, message: "Link đã hết hạn hoặc đã được sử dụng." });
    renderAt("/judge-setup?token=old");
    expect(await screen.findByRole("alert")).toHaveTextContent("Link đã hết hạn hoặc đã được sử dụng.");
    expect(screen.getByTestId("judge-setup-error")).toHaveTextContent("nhờ ban tổ chức giải gửi lại lời mời");
    expect(screen.queryByRole("button", { name: "Đặt mật khẩu" })).not.toBeInTheDocument();
  });

  it("no token: invalid link, nothing is asked", () => {
    renderAt("/judge-setup");
    expect(screen.getByRole("alert")).toHaveTextContent("Link đặt mật khẩu không hợp lệ.");
    expect(api.getSetup).not.toHaveBeenCalled();
  });

  it("a refused password shows the BE message and stays on the page", async () => {
    api.getSetup.mockResolvedValue({ success: true, message: "", data: { fullName: "An", email: "an@x.vn" } } as never);
    api.completeSetup.mockResolvedValue({ success: false, message: "Link đã được sử dụng." } as never);
    renderAt("/judge-setup?token=t");
    await screen.findByRole("heading", { name: "Xin chào An" });
    fireEvent.change(screen.getByLabelText(/Mật khẩu mới/), { target: { value: "matkhau123" } });
    fireEvent.change(screen.getByLabelText(/Nhập lại mật khẩu/), { target: { value: "matkhau123" } });
    fireEvent.click(screen.getByRole("button", { name: "Đặt mật khẩu" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Link đã được sử dụng.");
    expect(screen.queryByTestId("login-state")).not.toBeInTheDocument();
  });

  it("lists the competitions the judge is invited to (name, organizer, dates, status in Vietnamese), with no link", async () => {
    api.getSetup.mockResolvedValue({
      success: true,
      message: "",
      data: {
        fullName: "Thầy Minh",
        email: "minh@x.vn",
        competitions: [
          { competitionId: 1, title: "Giải Mùa Xuân", status: "OpenRegistration", startDate: "2027-03-01T00:00:00", endDate: "2027-03-05T00:00:00", organizerName: "CLB Tranh biện FPT" },
          { competitionId: 2, title: "Giải Mùa Hạ", status: "Ongoing", startDate: "2027-06-10T00:00:00", endDate: null, organizerName: "ĐH A" },
          { competitionId: 3, title: "Giải Thu", status: "Completed", startDate: "2027-09-01T00:00:00", endDate: "2027-09-02T00:00:00", organizerName: "ĐH B" },
          { competitionId: 4, title: "Giải Nháp", status: "Draft", startDate: "2027-12-01T00:00:00", endDate: null, organizerName: "ĐH C" },
        ],
      },
    } as never);
    renderAt("/judge-setup?token=abc");

    const list = await screen.findByTestId("judge-setup-competitions");
    expect(screen.getByRole("heading", { name: "Các giải bạn được mời chấm" })).toBeInTheDocument();
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent("Giải Mùa Xuân");
    expect(items[0]).toHaveTextContent("Tổ chức bởi CLB Tranh biện FPT");
    expect(items[0]).toHaveTextContent("01/03/2027 – 05/03/2027");
    expect(items[0]).toHaveTextContent("Đang mở đăng ký");
    expect(items[1]).toHaveTextContent("10/06/2027");
    expect(items[1]).not.toHaveTextContent("–");
    expect(items[1]).toHaveTextContent("Đang diễn ra");
    expect(items[2]).toHaveTextContent("Đã kết thúc");
    expect(items[3]).toHaveTextContent("Draft");
    expect(within(list).queryByRole("link")).not.toBeInTheDocument();
    // The password form stays below
    expect(screen.getByRole("button", { name: "Đặt mật khẩu" })).toBeInTheDocument();
  });

  it("an empty list hides the section", async () => {
    api.getSetup.mockResolvedValue({ success: true, message: "", data: { fullName: "Thầy Minh", email: "minh@x.vn", competitions: [] } } as never);
    renderAt("/judge-setup?token=abc");
    expect(await screen.findByRole("heading", { name: "Xin chào Thầy Minh" })).toBeInTheDocument();
    expect(screen.queryByTestId("judge-setup-competitions")).not.toBeInTheDocument();
    expect(screen.queryByText("Các giải bạn được mời chấm")).not.toBeInTheDocument();
  });

  it("formats the date range", () => {
    expect(competitionDateRange({ startDate: "2027-03-01T00:00:00", endDate: "2027-03-05T00:00:00" })).toBe("01/03/2027 – 05/03/2027");
    expect(competitionDateRange({ startDate: "2027-03-01T00:00:00", endDate: null })).toBe("01/03/2027");
    // No start date: the end alone, or nothing
    expect(competitionDateRange({ startDate: null, endDate: "2027-03-05T00:00:00" })).toBe("05/03/2027");
    expect(competitionDateRange({ startDate: null, endDate: null })).toBe("");
  });
});
