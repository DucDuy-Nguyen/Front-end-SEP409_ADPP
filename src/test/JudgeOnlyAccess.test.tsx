import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { isJudgeOnly } from "../utils/judgeOnly";
import { NotJudgeOnly, OrganizerHome } from "../routes/JudgeOnlyGuard";
import Sidebar from "../components/layout/Sidebar";

const auth = vi.hoisted(() => ({
  user: { userId: 1, fullName: "GK", email: "gk@x.vn", role: "Organizer", roles: ["Organizer"], organizerVerificationStatus: "JudgeOnly" } as Record<
    string,
    unknown
  >,
}));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: auth.user, role: "Organizer", isAuthenticated: true, loading: false }),
}));
vi.mock("../api/organizerApi", () => ({
  default: { getMyCompetitions: vi.fn().mockResolvedValue({ success: true, message: "", data: [] }) },
}));

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;

const renderRoutes = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/organizer">
          <Route index element={<OrganizerHome />} />
          <Route element={<NotJudgeOnly />}>
            <Route path="dashboard" element={<p>dashboard</p>} />
            <Route path="payments" element={<p>payments</p>} />
          </Route>
          <Route path="judging" element={<Where />} />
          <Route path="competitions" element={<Where />} />
        </Route>
      </Routes>
    </MemoryRouter>
  );

describe("judge-only accounts", () => {
  beforeEach(() => {
    auth.user = { ...auth.user, organizerVerificationStatus: "JudgeOnly" };
    localStorage.clear();
  });

  it("isJudgeOnly reads organizerVerificationStatus", () => {
    expect(isJudgeOnly({ organizerVerificationStatus: "JudgeOnly" })).toBe(true);
    expect(isJudgeOnly({ organizerVerificationStatus: "judgeonly" })).toBe(true);
    expect(isJudgeOnly({ organizerVerificationStatus: "Verified" })).toBe(false);
    expect(isJudgeOnly(null)).toBe(false);
  });

  it("organizing pages and the workspace home lead to the assigned matches", () => {
    renderRoutes("/organizer/dashboard");
    expect(screen.getByTestId("where")).toHaveTextContent("/organizer/judging");
  });

  it("payments are closed too; the home page is the assigned matches", () => {
    const { unmount } = renderRoutes("/organizer/payments");
    expect(screen.getByTestId("where")).toHaveTextContent("/organizer/judging");
    unmount();
    renderRoutes("/organizer");
    expect(screen.getByTestId("where")).toHaveTextContent("/organizer/judging");
  });

  it("a regular organizer keeps them", () => {
    auth.user = { ...auth.user, organizerVerificationStatus: "Verified" };
    const { unmount } = renderRoutes("/organizer/dashboard");
    expect(screen.getByText("dashboard")).toBeInTheDocument();
    unmount();
    renderRoutes("/organizer");
    expect(screen.getByTestId("where")).toHaveTextContent("/organizer/competitions");
  });

  it("the menu only has 'Trận được phân công' and the profile", () => {
    render(
      <MemoryRouter initialEntries={["/organizer/judging"]}>
        <Sidebar isCollapsed={false} onToggleCollapse={() => {}} />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: "Trận được phân công" })).toHaveAttribute("href", "/organizer/judging");
    expect(screen.getAllByRole("link", { name: "Hồ sơ cá nhân" })[0]).toHaveAttribute("href", "/organizer/profile");
    for (const hidden of ["Tổng quan", "Xác minh hồ sơ", "Quản lý giải đấu", "Kho tri thức & Dẫn chứng", "Gói tổ chức & Thanh toán"]) {
      expect(screen.queryByRole("link", { name: hidden })).not.toBeInTheDocument();
    }
  });
});
