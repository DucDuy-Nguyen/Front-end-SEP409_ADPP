import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DashboardLayout from "../components/layout/DashboardLayout";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 1, fullName: "U", email: "u@x.vn", role: "Debater", roles: ["Debater"] },
    role: "Debater",
    isAuthenticated: true,
    loading: false,
    logout: vi.fn(),
  }),
}));
vi.mock("../api/organizerApi", () => ({
  default: { getMyCompetitions: vi.fn().mockResolvedValue({ success: true, message: "", data: [] }) },
}));
vi.mock("../components/layout/DashboardHeader", () => ({ default: () => null }));
vi.mock("../components/competition/common/CompetitionStartedToast", () => ({ default: () => null }));

const renderLayout = () =>
  render(
    <MemoryRouter initialEntries={["/debater/dashboard"]}>
      <Routes>
        <Route element={<DashboardLayout />}>
          <Route path="/debater/dashboard" element={<p>page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );

describe("DashboardLayout: the sidebar shows its labels", () => {
  beforeEach(() => localStorage.clear());

  it("an old icon-only choice is not carried over: the names are shown", () => {
    localStorage.setItem("adpp_sidebar_collapsed", "true");
    renderLayout();
    expect(screen.getByRole("button", { name: "Thu gọn thanh bên" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Chủ đề tranh biện" })).toHaveTextContent("Chủ đề tranh biện");
  });

  it("collapsing is remembered, and expanding brings the names back", () => {
    renderLayout();
    fireEvent.click(screen.getByRole("button", { name: "Thu gọn thanh bên" }));
    expect(localStorage.getItem("adpp_sidebar_collapsed_v2")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Mở rộng thanh bên" }));
    expect(localStorage.getItem("adpp_sidebar_collapsed_v2")).toBe("false");
    expect(screen.getByRole("button", { name: "Thu gọn thanh bên" })).toBeInTheDocument();
  });
});
