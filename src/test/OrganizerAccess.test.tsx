import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import RoleProtectedRoute from "../routes/RoleProtectedRoute";
import OrganizerDashboard from "../pages/organizer/Dashboard/Dashboard";
import Sidebar from "../components/layout/Sidebar";
import organizerApi from "../api/organizerApi";
import { ROLES } from "../utils/constants";

const auth = vi.hoisted(() => ({
  current: { user: { userId: 1, fullName: "U", email: "u@x.vn", role: "Organizer", roles: ["Organizer"] }, role: "Organizer" },
}));

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ ...auth.current, isAuthenticated: true, loading: false }),
}));

vi.mock("../api/organizerApi", () => ({ default: { getMyCompetitions: vi.fn() } }));

const getMine = vi.mocked(organizerApi.getMyCompetitions);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const asRole = (role: string, roles: string[]) => {
  auth.current = { user: { userId: 1, fullName: "U", email: "u@x.vn", role, roles }, role };
};

describe("organizer access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getMine.mockResolvedValue(ok([]));
  });

  it("sends an Organizer away from /debater to /organizer/competitions, not to 403", () => {
    asRole("Organizer", ["Organizer"]);
    render(
      <MemoryRouter initialEntries={["/debater/dashboard"]}>
        <Routes>
          <Route
            path="/debater/*"
            element={
              <RoleProtectedRoute allowedRoles={[ROLES.DEBATER, ROLES.ADMIN]} unauthorizedRedirect="/organizer/competitions">
                <p>debater area</p>
              </RoleProtectedRoute>
            }
          />
          <Route path="/organizer/competitions" element={<p>organizer list</p>} />
          <Route path="/unauthorized" element={<p>403</p>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText("organizer list")).toBeInTheDocument();
  });

  it("keeps an Admin out of Organizer-only pages", () => {
    asRole("Administrator", ["Admin"]);
    render(
      <MemoryRouter initialEntries={["/organizer/dashboard"]}>
        <Routes>
          <Route element={<RoleProtectedRoute allowedRoles={[ROLES.ORGANIZER]} />}>
            <Route path="/organizer/dashboard" element={<p>organizer dashboard</p>} />
          </Route>
          <Route path="/unauthorized" element={<p>403</p>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText("403")).toBeInTheDocument();
  });

  it("dashboard sums the organizer list and links awaiting matches to the judging queue", async () => {
    asRole("Organizer", ["Organizer"]);
    getMine.mockResolvedValue(
      ok([
        { competitionId: 1, title: "A", status: "Draft", myRole: "Owner", pendingRegistrations: 2, matchesAwaitingReview: 0 },
        { competitionId: 2, title: "B", status: "Ongoing", myRole: "Owner", pendingRegistrations: 1, matchesAwaitingReview: 3 },
        { competitionId: 3, title: "C", status: "Ongoing", myRole: "Judge", pendingRegistrations: 0, matchesAwaitingReview: 1 },
      ])
    );
    render(
      <MemoryRouter>
        <OrganizerDashboard />
      </MemoryRouter>
    );
    expect(await screen.findByTestId("stat-total")).toHaveTextContent("3");
    expect(screen.getByTestId("stat-pending")).toHaveTextContent("3");
    expect(screen.getByTestId("stat-awaiting")).toHaveTextContent("4");
    expect(screen.getByTestId("stat-awaiting").closest("a")).toHaveAttribute("href", "/organizer/judging");
    expect(screen.getByText(/Đang diễn ra/, { selector: "li" })).toHaveTextContent("2");
    // Most recent first
    const recent = screen.getAllByRole("link").filter((a) => a.getAttribute("href")?.match(/competitions\/\d/));
    expect(recent.map((a) => a.getAttribute("href"))).toEqual([
      "/organizer/competitions/3",
      "/organizer/competitions/2",
      "/organizer/competitions/1",
    ]);
  });

  it("Organizer menu has only the organizer group", () => {
    asRole("Organizer", ["Organizer"]);
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: "Tổng quan" })).toHaveAttribute("href", "/organizer/dashboard");
    expect(screen.getByRole("link", { name: "Quản lý giải đấu" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Chấm điểm" })).toBeInTheDocument();
    expect(screen.queryByText("Quản lý chủ đề")).not.toBeInTheDocument();
    // The organizer has its own knowledge base (RAG sources for its competitions), not the admin one
    expect(screen.getByRole("link", { name: "Kho tri thức & Dẫn chứng" })).toHaveAttribute("href", "/organizer/knowledge-base");
    expect(getMine).not.toHaveBeenCalled();
  });

  it("Admin menu has no organizer group", () => {
    asRole("Administrator", ["Admin"]);
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );
    expect(screen.getByRole("link", { name: "Quản lý chủ đề" })).toHaveAttribute("href", "/admin/topics");
    expect(screen.queryByText("BAN TỔ CHỨC")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Chấm điểm" })).not.toBeInTheDocument();
  });

  it("Debater sees the organizer group only when the organizer list is not empty", async () => {
    asRole("Debater", ["Member"]);
    getMine.mockResolvedValue(ok([{ competitionId: 1, title: "A", status: "Draft", myRole: "Owner" }]));
    const { unmount } = render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );
    expect(await screen.findByRole("link", { name: "Quản lý giải đấu" })).toBeInTheDocument();
    unmount();

    getMine.mockResolvedValue(ok([]));
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    );
    await waitFor(() => expect(getMine).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("link", { name: "Quản lý giải đấu" })).not.toBeInTheDocument();
  });
});
