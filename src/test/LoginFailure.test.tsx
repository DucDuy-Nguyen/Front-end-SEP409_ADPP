import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../context/AuthContext";
import GuestRoute from "../routes/GuestRoute";
import Login from "../pages/public/Login/Login";
import authApi from "../api/authApi";

vi.mock("../api/authApi", () => ({
  default: { login: vi.fn(), googleLogin: vi.fn(), logout: vi.fn() },
}));
vi.mock("../components/auth/GoogleLoginButton", () => ({ default: () => null }));

const api = vi.mocked(authApi);

/** The real chain: AuthProvider → GuestRoute (shows a full-screen loader while `loading`) → Login. */
const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <AuthProvider>
        <Routes>
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<Login />} />
          </Route>
          <Route path="/debater/dashboard" element={<p>dashboard</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );

const signIn = async (email: string, password: string) => {
  fireEvent.change(await screen.findByLabelText(/Địa chỉ Email/), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(/^Mật khẩu/), { target: { value: password } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /^Đăng nhập$/ }));
  });
};

describe("Login: a failed sign-in is shown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it("401 wrong password: the error stays on screen, with the email still typed (the page is not remounted)", async () => {
    api.login.mockRejectedValue({ success: false, message: "Invalid email or password.", status: 401, statusCode: 401 });
    renderLogin();
    await signIn("an@x.vn", "sai-mat-khau");

    expect(await screen.findByRole("alert")).toHaveTextContent(/Email hoặc mật khẩu không chính xác|Invalid email or password/);
    expect(screen.getByLabelText(/Địa chỉ Email/)).toHaveValue("an@x.vn");
    expect(screen.queryByText("Đang kiểm tra phiên đăng nhập...")).not.toBeInTheDocument();
  });

  it("an answer with success: false is shown too", async () => {
    api.login.mockResolvedValue({ success: false, message: "Tài khoản đã bị khoá.", data: null } as never);
    renderLogin();
    await signIn("an@x.vn", "123456");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("the server is unreachable: a message, not a silent page", async () => {
    api.login.mockRejectedValue({ success: false, message: "Network Error", status: 0, statusCode: 0 });
    renderLogin();
    await signIn("an@x.vn", "123456");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
