import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PublicLayout from "../components/layout/PublicLayout";
import TermsPage from "../pages/public/Terms/TermsPage";
import UserAvatarDropdown from "../components/layout/UserAvatarDropdown";
import { AuthContext } from "../context/AuthContext";
import { ROLES } from "../utils/constants";
import { clearActiveWorkspace, persistActiveWorkspace } from "../utils/roleRedirect";
import termsApi from "../api/termsApi";
import type { AuthContextType, User } from "../types";

vi.mock("../hooks/useTheme", () => ({
  useTheme: () => ({ resolvedTheme: "light", toggleTheme: vi.fn() }),
}));

vi.mock("../api/termsApi", () => ({
  default: {
    getTerms: vi.fn(),
    getMine: vi.fn(),
    acceptOrganizer: vi.fn(),
    acceptParticipant: vi.fn(),
  },
}));

const createMockAuth = (overrides?: Partial<AuthContextType>): AuthContextType => ({
  user: null,
  token: null,
  role: null,
  isAuthenticated: false,
  loading: false,
  login: vi.fn(),
  googleLogin: vi.fn(),
  upgradeToOrganizer: vi.fn(),
  logout: vi.fn(),
  setUser: vi.fn(),
  ...overrides,
});

const renderTermsWithAuth = (
  authValue: AuthContextType,
  initialEntry: string | { pathname: string; state?: unknown } = "/terms/participant"
) => {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthContext.Provider value={authValue}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<h1>Landing Page</h1>} />
            <Route path="/terms/:type" element={<TermsPage />} />
          </Route>
          <Route path="/debater/dashboard" element={<h1>Debater Dashboard</h1>} />
          <Route path="/organizer/dashboard" element={<h1>Organizer Dashboard</h1>} />
          <Route path="/admin/dashboard" element={<h1>Admin Dashboard</h1>} />
          <Route path="/debater/competitions/42" element={<h1>Competition Detail 42</h1>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );
};

describe("Authenticated Navigation from Terms & UserAvatarDropdown", () => {
  beforeEach(() => {
    clearActiveWorkspace();
    vi.clearAllMocks();
    vi.mocked(termsApi.getTerms).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        type: "PARTICIPANT",
        version: "2026-12-02",
        effectiveDate: "2026-12-02T00:00:00Z",
        title: "Quy định dành cho thí sinh",
        content: "# Quy định dành cho thí sinh\n\n## 1. Đăng ký\nNội dung quy định.",
      },
    });
  });

  it("TC01: Guest on /terms/participant clicks Trang chủ -> Landing Page /", async () => {
    renderTermsWithAuth(createMockAuth());
    await screen.findByTestId("terms-back-button");
    fireEvent.click(screen.getByRole("link", { name: "Trang chủ" }));
    expect(screen.getByRole("heading", { name: "Landing Page" })).toBeInTheDocument();
  });

  it("TC02: Debater on /terms/participant clicks Bảng điều khiển -> /debater/dashboard", async () => {
    const member: User = { email: "m@adpp.vn", fullName: "Member", role: ROLES.DEBATER, roles: ["Debater"] };
    renderTermsWithAuth(createMockAuth({ isAuthenticated: true, user: member, role: ROLES.DEBATER }));
    await screen.findByTestId("terms-back-button");
    fireEvent.click(screen.getByRole("link", { name: "Bảng điều khiển" }));
    expect(screen.getByRole("heading", { name: "Debater Dashboard" })).toBeInTheDocument();
  });

  it("TC03: Organizer on /terms/organizer clicks Bảng điều khiển -> /organizer/dashboard", async () => {
    const org: User = { email: "o@adpp.vn", fullName: "Org", role: ROLES.ORGANIZER, roles: ["Organizer"] };
    renderTermsWithAuth(
      createMockAuth({ isAuthenticated: true, user: org, role: ROLES.ORGANIZER }),
      "/terms/organizer"
    );
    expect(await screen.findByTestId("terms-back-button")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Bảng điều khiển" }));
    expect(screen.getByRole("heading", { name: "Organizer Dashboard" })).toBeInTheDocument();
  });

  it("TC04: Admin on /terms/participant clicks Bảng điều khiển -> /admin/dashboard", async () => {
    const admin: User = { email: "a@adpp.vn", fullName: "Admin", role: ROLES.ADMIN, roles: ["Admin"] };
    renderTermsWithAuth(createMockAuth({ isAuthenticated: true, user: admin, role: ROLES.ADMIN }));
    expect(await screen.findByTestId("terms-back-button")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Bảng điều khiển" }));
    expect(screen.getByRole("heading", { name: "Admin Dashboard" })).toBeInTheDocument();
  });

  it("TC05: Debater on /terms/participant clicks ADPP Logo -> /debater/dashboard", async () => {
    const member: User = { email: "m@adpp.vn", fullName: "Member", role: ROLES.DEBATER, roles: ["Debater"] };
    renderTermsWithAuth(createMockAuth({ isAuthenticated: true, user: member, role: ROLES.DEBATER }));
    await screen.findByTestId("terms-back-button");
    fireEvent.click(screen.getByTestId("public-logo-link"));
    expect(screen.getByRole("heading", { name: "Debater Dashboard" })).toBeInTheDocument();
  });

  it("TC06: Opening /terms/participant from competition detail clicks Quay lại -> returns to competition detail", async () => {
    const member: User = { email: "m@adpp.vn", fullName: "Member", role: ROLES.DEBATER, roles: ["Debater"] };
    renderTermsWithAuth(
      createMockAuth({ isAuthenticated: true, user: member, role: ROLES.DEBATER }),
      { pathname: "/terms/participant", state: { from: "/debater/competitions/42" } }
    );
    await screen.findByTestId("terms-back-button");
    fireEvent.click(screen.getByTestId("terms-back-button"));
    expect(screen.getByRole("heading", { name: "Competition Detail 42" })).toBeInTheDocument();
  });

  it("TC07: Direct URL visit to /terms/participant as authenticated Debater -> Quay lại goes to /debater/dashboard", async () => {
    const member: User = { email: "m@adpp.vn", fullName: "Member", role: ROLES.DEBATER, roles: ["Debater"] };
    renderTermsWithAuth(createMockAuth({ isAuthenticated: true, user: member, role: ROLES.DEBATER }));
    await screen.findByTestId("terms-back-button");
    fireEvent.click(screen.getByTestId("terms-back-button"));
    expect(screen.getByRole("heading", { name: "Debater Dashboard" })).toBeInTheDocument();
  });

  it("TC08: While AuthContext is restoring session (loading=true), does not navigate to Guest Landing Page", async () => {
    renderTermsWithAuth(createMockAuth({ loading: true, isAuthenticated: false }));
    await screen.findByTestId("terms-back-button");
    fireEvent.click(screen.getByRole("link", { name: "Trang chủ" }));
    expect(screen.queryByRole("heading", { name: "Landing Page" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("terms-back-button"));
    expect(screen.queryByRole("heading", { name: "Landing Page" })).not.toBeInTheDocument();
  });

  it("TC09: Dual-role account with active Organizer workspace returns to /organizer/dashboard", async () => {
    const dualUser: User = {
      email: "dual@adpp.vn",
      fullName: "Dual",
      role: ROLES.DEBATER,
      roles: ["Debater", "Organizer"],
    };
    persistActiveWorkspace("Organizer");
    renderTermsWithAuth(createMockAuth({ isAuthenticated: true, user: dualUser, role: ROLES.DEBATER }));
    await screen.findByTestId("terms-back-button");
    fireEvent.click(screen.getByRole("link", { name: "Bảng điều khiển" }));
    expect(screen.getByRole("heading", { name: "Organizer Dashboard" })).toBeInTheDocument();
  });

  it("TC10: UserAvatarDropdown falls back cleanly on broken avatar and removes legacy credit wording", () => {
    const member: User = {
      email: "m@adpp.vn",
      fullName: "Long Nguyen",
      role: ROLES.DEBATER,
      roles: ["Debater"],
      avatarUrl: "https://broken.example.com/avatar.jpg",
    };
    render(
      <MemoryRouter initialEntries={["/debater/dashboard"]}>
        <AuthContext.Provider value={createMockAuth({ isAuthenticated: true, user: member, role: ROLES.DEBATER })}>
          <UserAvatarDropdown />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    const img = screen.getByAltText("Long Nguyen");
    fireEvent.error(img);
    expect(screen.queryByAltText("Long Nguyen")).not.toBeInTheDocument();
    expect(screen.getByText("L")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByText("Gói lượt & Điểm thưởng")).toBeInTheDocument();
    expect(screen.queryByText(/Nạp điểm tín chỉ/i)).not.toBeInTheDocument();
  });
});
