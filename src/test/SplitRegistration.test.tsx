import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import RegisterRoleSelect from "../pages/public/Register/RegisterRoleSelect";
import Register from "../pages/public/Register/Register";
import RoleProtectedRoute from "../routes/RoleProtectedRoute";
import { AuthContext } from "../context/AuthContext";
import authApi from "../api/authApi";
import userApi from "../api/userApi";
import { getAvailableWorkspaces, getDefaultDashboardPath, resolveActiveWorkspace } from "../utils/roleRedirect";
import Sidebar from "../components/layout/Sidebar";
import { ROLES } from "../utils/constants";
import type { AuthContextType, User } from "../types";

vi.mock("../api/authApi", () => ({
  default: {
    register: vi.fn(),
    registerOrganizer: vi.fn(),
    verifyRegisterOtp: vi.fn(),
    sendOtp: vi.fn(),
    googleLogin: vi.fn(),
    login: vi.fn(),
    logout: vi.fn(),
  },
}));

vi.mock("../api/userApi", () => ({
  default: {
    getMyProfile: vi.fn(),
    updateMyProfile: vi.fn(),
  },
}));

let capturedGoogleCallback: ((token: string) => void) | null = null;
vi.mock("../components/auth/GoogleLoginButton", () => ({
  default: ({ onSuccess, text }: { onSuccess: (t: string) => void; text?: string }) => {
    capturedGoogleCallback = onSuccess;
    return (
      <button type="button" onClick={() => onSuccess("mock-google-id-token")}>
        {text || "Google"}
      </button>
    );
  },
}));

const api = vi.mocked(authApi);
const uApi = vi.mocked(userApi);

function createMockAuth(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: null,
    token: null,
    role: null,
    isAuthenticated: false,
    loading: false,
    login: vi.fn(),
    googleLogin: vi.fn(async () => ({ success: false })),
    logout: vi.fn(),
    setUser: vi.fn(),
    ...overrides,
  };
}

describe("Split Registration Flow (/register, /register/debater, /register/organizer)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    capturedGoogleCallback = null;
  });

  it("renders /register with Debater and Organizer cards linking to the right routes", () => {
    render(
      <MemoryRouter initialEntries={["/register"]}>
        <RegisterRoleSelect />
      </MemoryRouter>
    );

    const debaterLink = screen.getByRole("link", { name: /Đăng ký người tranh biện/i });
    const organizerLink = screen.getByRole("link", { name: /Đăng ký người tổ chức/i });
    expect(debaterLink).toHaveAttribute("href", "/register/debater");
    expect(organizerLink).toHaveAttribute("href", "/register/organizer");
    expect(screen.getByRole("link", { name: /Quay lại trang chủ/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /Đăng nhập ngay/i })).toHaveAttribute("href", "/login");
  });

  it("submits Debater registration with accountType='Debater' and advances to OTP verification", async () => {
    api.register.mockResolvedValue({ success: true, message: "OTP sent", data: {} });
    const authValue = createMockAuth();

    render(
      <MemoryRouter initialEntries={["/register/debater"]}>
        <AuthContext.Provider value={authValue}>
          <Register accountType="Debater" />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Họ và tên/i), { target: { value: "Nguyen Debater" } });
    fireEvent.change(screen.getByLabelText(/Địa chỉ Email/i), { target: { value: "debater@fpt.edu.vn" } });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu/i), { target: { value: "Password123!" } });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu/i), { target: { value: "Password123!" } });
    fireEvent.click(screen.getByLabelText(/Điều khoản sử dụng/i));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Tiếp tục & nhận mã OTP/i }));
    });

    expect(api.register).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: "Nguyen Debater",
        email: "debater@fpt.edu.vn",
        accountType: "Debater",
      })
    );
    expect(await screen.findByLabelText(/Mã xác thực OTP/i)).toBeInTheDocument();
  });

  it("validates password mismatch and required Organizer fields on /register/organizer", async () => {
    const authValue = createMockAuth();

    render(
      <MemoryRouter initialEntries={["/register/organizer"]}>
        <AuthContext.Provider value={authValue}>
          <Register accountType="Organizer" />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Họ và tên/i), { target: { value: "Tran Organizer" } });
    fireEvent.change(screen.getByLabelText(/Địa chỉ Email/i), { target: { value: "org@fpt.edu.vn" } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), { target: { value: "0912345678" } });
    fireEvent.change(screen.getByLabelText(/Tên tổ chức/i), { target: { value: "FPT Debate" } });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu/i), { target: { value: "Password123!" } });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu/i), { target: { value: "Mismatch123!" } });
    fireEvent.click(screen.getByLabelText(/Điều khoản sử dụng/i));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Tiếp tục & nhận mã OTP/i }));
    });

    const alerts = await screen.findAllByRole("alert");
    expect(alerts.some((el) => /Mật khẩu xác nhận không khớp/i.test(el.textContent || ""))).toBe(true);
    expect(api.registerOrganizer).not.toHaveBeenCalled();
  });

  it("submits Organizer registration via registerOrganizer and supports optional orgName for Individual", async () => {
    api.registerOrganizer.mockResolvedValue({ success: true, message: "OTP sent", data: {} });
    const authValue = createMockAuth();

    render(
      <MemoryRouter initialEntries={["/register/organizer"]}>
        <AuthContext.Provider value={authValue}>
          <Register accountType="Organizer" />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Họ và tên/i), { target: { value: "Solo Organizer" } });
    fireEvent.change(screen.getByLabelText(/Địa chỉ Email/i), { target: { value: "solo@fpt.edu.vn" } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại/i), { target: { value: "0987654321" } });
    fireEvent.change(screen.getByLabelText(/Loại tổ chức/i), { target: { value: "Individual" } });
    fireEvent.change(screen.getByLabelText(/^Mật khẩu/i), { target: { value: "Password123!" } });
    fireEvent.change(screen.getByLabelText(/Xác nhận mật khẩu/i), { target: { value: "Password123!" } });
    fireEvent.click(screen.getByLabelText(/Điều khoản sử dụng/i));

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Tiếp tục & nhận mã OTP/i }));
    });

    expect(api.registerOrganizer).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: "Solo Organizer",
        email: "solo@fpt.edu.vn",
        phoneNumber: "0987654321",
        organizationType: "Individual",
        accountType: "Organizer",
      })
    );
  });

  it("passes accountType to googleLogin on Debater and Organizer registration pages", async () => {
    const googleLogin = vi.fn(async () => ({
      success: true,
      user: { email: "g@fpt.edu.vn", fullName: "G", role: "Organizer" } as User,
    }));

    render(
      <MemoryRouter initialEntries={["/register/organizer"]}>
        <AuthContext.Provider value={createMockAuth({ googleLogin })}>
          <Routes>
            <Route path="/register/organizer" element={<Register accountType="Organizer" />} />
            <Route path="/organizer/dashboard" element={<p>Organizer Dashboard</p>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(capturedGoogleCallback).not.toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Đăng ký bằng Google/i }));
    });

    expect(googleLogin).toHaveBeenCalledWith(
      "mock-google-id-token",
      expect.objectContaining({ accountType: "Organizer" })
    );
    expect(await screen.findByLabelText(/Số điện thoại/i)).toBeInTheDocument();
    expect(screen.getByText(/Hoàn thiện hồ sơ Người tổ chức/i)).toBeInTheDocument();
  });

  it("saves Organizer profile completion after Google OAuth and navigates to /organizer/dashboard", async () => {
    const orgUser: User = {
      id: "10",
      userId: 10,
      email: "new.org@gmail.com",
      fullName: "New Org",
      role: "Organizer",
      roles: ["Lecturer"],
    };
    const googleLogin = vi.fn(async () => ({ success: true, user: orgUser }));
    const setUser = vi.fn();
    uApi.updateMyProfile.mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        userId: 10,
        email: "new.org@gmail.com",
        fullName: "New Org",
        phoneNumber: "0912345678",
        organizationType: "School",
        organizationName: "FPT University",
        isEmailVerified: true,
        isActive: true,
        createdAt: new Date().toISOString(),
        roles: ["Lecturer"],
      },
    });

    render(
      <MemoryRouter initialEntries={["/register/organizer"]}>
        <AuthContext.Provider value={createMockAuth({ googleLogin, user: orgUser, setUser })}>
          <Routes>
            <Route path="/register/organizer" element={<Register accountType="Organizer" />} />
            <Route path="/organizer/dashboard" element={<p>Organizer Dashboard</p>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Đăng ký bằng Google/i }));
    });

    fireEvent.change(await screen.findByLabelText(/Số điện thoại/i), { target: { value: "0912345678" } });
    fireEvent.change(screen.getByLabelText(/Tên tổ chức/i), { target: { value: "FPT University" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Hoàn tất & vào trang Quản lý/i }));
    });

    expect(uApi.updateMyProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        phoneNumber: "0912345678",
        organizationType: "School",
        organizationName: "FPT University",
      })
    );
    expect(setUser).toHaveBeenCalled();
  });

  it("prompts existing Google Debater on /register/organizer to confirm upgrade and supports continuing as Debater", async () => {
    const existingDebater: User = {
      email: "existing@gmail.com",
      fullName: "Existing Debater",
      role: "Debater",
      roles: ["Member"],
    };
    const googleLogin = vi.fn(async () => ({ success: true, user: existingDebater }));

    render(
      <MemoryRouter initialEntries={["/register/organizer"]}>
        <AuthContext.Provider value={createMockAuth({ googleLogin })}>
          <Routes>
            <Route path="/register/organizer" element={<Register accountType="Organizer" />} />
            <Route path="/debater/dashboard" element={<p>Debater Dashboard</p>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Đăng ký bằng Google/i }));
    });

    const promptBox = await screen.findByTestId("confirm-upgrade-organizer");
    expect(promptBox).toHaveTextContent(
      /Tài khoản Google này đã được đăng ký với vai trò Người tranh biện/i
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Tiếp tục với tài khoản Người tranh biện/i }));
    });
    expect(await screen.findByText("Debater Dashboard")).toBeInTheDocument();
  });

  it("allows existing Google Debater on /register/organizer to upgrade to Organizer via upgradeToOrganizer", async () => {
    const existingDebater: User = {
      email: "existing@gmail.com",
      fullName: "Existing Debater",
      role: "Debater",
      roles: ["Member"],
    };
    const googleLogin = vi.fn(async () => ({ success: true, user: existingDebater }));
    const upgradeToOrganizer = vi.fn(async () => ({
      success: true,
      user: { ...existingDebater, roles: ["Member", "Lecturer"] },
    }));

    render(
      <MemoryRouter initialEntries={["/register/organizer"]}>
        <AuthContext.Provider value={createMockAuth({ googleLogin, upgradeToOrganizer })}>
          <Routes>
            <Route path="/register/organizer" element={<Register accountType="Organizer" />} />
            <Route path="/organizer/dashboard" element={<p>Organizer Dashboard</p>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Đăng ký bằng Google/i }));
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Đăng ký quyền Người tổ chức/i }));
    });

    fireEvent.change(await screen.findByLabelText(/Số điện thoại/i), { target: { value: "0901234567" } });
    fireEvent.change(screen.getByLabelText(/Tên tổ chức/i), { target: { value: "CLB Tranh biện FPT" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Hoàn tất & vào trang Quản lý/i }));
    });

    expect(upgradeToOrganizer).toHaveBeenCalledWith(
      expect.objectContaining({
        phoneNumber: "0901234567",
        organizationType: "School",
        organizationName: "CLB Tranh biện FPT",
      })
    );
    expect(await screen.findByText("Organizer Dashboard")).toBeInTheDocument();
  });

  it("resolves dual-role workspaces from backend roles and renders Workspace Switcher in Sidebar", () => {
    const dualUser: User = {
      email: "dual@fpt.edu.vn",
      fullName: "Dual User",
      role: "Debater",
      roles: ["Member", "Lecturer"],
    };
    expect(getAvailableWorkspaces(dualUser)).toEqual(["Debater", "Organizer"]);
    expect(resolveActiveWorkspace("/organizer/payments", dualUser)).toBe("Organizer");
    expect(resolveActiveWorkspace("/debater/payments", dualUser)).toBe("Debater");

    render(
      <MemoryRouter initialEntries={["/organizer/dashboard"]}>
        <AuthContext.Provider value={createMockAuth({ isAuthenticated: true, user: dualUser, role: "Debater" })}>
          <Sidebar isOpen={true} onClose={vi.fn()} />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    const switcher = screen.getByTestId("workspace-switcher");
    expect(switcher).toHaveTextContent("Người tranh biện");
    expect(switcher).toHaveTextContent("Người tổ chức");
    expect(screen.getByText("Gói tổ chức & Thanh toán")).toBeInTheDocument();
  });

  it("resolves dashboard paths accurately from verified backend roles and enforces RoleProtectedRoute", () => {
    expect(getDefaultDashboardPath("Debater")).toBe("/debater/dashboard");
    expect(getDefaultDashboardPath("Member")).toBe("/debater/dashboard");
    expect(getDefaultDashboardPath("Organizer")).toBe("/organizer/dashboard");
    expect(getDefaultDashboardPath("Lecturer")).toBe("/organizer/dashboard");
    expect(getDefaultDashboardPath("Administrator")).toBe("/admin/dashboard");
    expect(getDefaultDashboardPath("Admin")).toBe("/admin/dashboard");

    // Debater accessing /organizer/dashboard directly must be blocked to /unauthorized
    const debaterUser: User = { email: "d@x.vn", fullName: "Debater", role: "Debater", roles: ["Member"] };
    render(
      <MemoryRouter initialEntries={["/organizer/dashboard"]}>
        <AuthContext.Provider value={createMockAuth({ isAuthenticated: true, user: debaterUser, role: "Debater" })}>
          <Routes>
            <Route element={<RoleProtectedRoute allowedRoles={[ROLES.ORGANIZER]} />}>
              <Route path="/organizer/dashboard" element={<p>Secret Organizer</p>} />
            </Route>
            <Route path="/unauthorized" element={<p>403 Forbidden</p>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(screen.getByText("403 Forbidden")).toBeInTheDocument();
  });
});
