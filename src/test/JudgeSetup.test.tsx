import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import JudgeSetup from "../pages/public/JudgeSetup/JudgeSetup";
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
});
