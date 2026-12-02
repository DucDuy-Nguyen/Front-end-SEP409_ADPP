import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminSidebar from "../components/admin/AdminSidebar";
import adminApi from "../api/adminApi";
import { creditHub } from "../services/creditHub";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 1, fullName: "Admin", email: "a@x.vn", role: "Administrator" }, role: "Administrator" }),
}));
vi.mock("../api/adminApi", () => ({ default: { getCompetitionReviews: vi.fn() } }));

const admin = vi.mocked(adminApi);
const queue = (pendingCount: number, overdueCount = 0) =>
  ({ success: true, message: "", data: { items: [], totalCount: pendingCount, page: 1, pageSize: 1, pendingCount, overdueCount } }) as never;

const renderSidebar = () =>
  render(
    <MemoryRouter initialEntries={["/admin/dashboard"]}>
      <AdminSidebar />
    </MemoryRouter>
  );

describe("AdminSidebar: competitions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("has Quản lý cuộc thi and Duyệt giải đấu", async () => {
    admin.getCompetitionReviews.mockResolvedValue(queue(0));
    renderSidebar();
    expect(screen.getByRole("link", { name: /Quản lý cuộc thi/ })).toHaveAttribute("href", "/admin/competitions");
    expect(screen.getByRole("link", { name: /Duyệt giải đấu/ })).toHaveAttribute("href", "/admin/competition-reviews");
    await waitFor(() => expect(admin.getCompetitionReviews).toHaveBeenCalled());
    expect(screen.queryByTestId("nav-badge")).not.toBeInTheDocument();
  });

  it("the badge counts what waits; red when something is overdue", async () => {
    admin.getCompetitionReviews.mockResolvedValue(queue(3, 1));
    renderSidebar();
    const badge = await screen.findByTestId("nav-badge");
    expect(badge).toHaveTextContent("3");
    expect(badge).toHaveAttribute("data-urgent", "true");
  });

  it("a new submission through the hub asks again", async () => {
    admin.getCompetitionReviews.mockResolvedValueOnce(queue(0)).mockResolvedValue(queue(1));
    renderSidebar();
    await waitFor(() => expect(admin.getCompetitionReviews).toHaveBeenCalledTimes(1));
    act(() =>
      creditHub.emitNotificationCreated({
        notificationId: 1,
        type: "COMPETITION_REVIEW_SUBMITTED",
        title: "x",
        message: "y",
        link: "/admin/competition-reviews/5",
        data: { competitionId: 5 },
        isRead: false,
        createdAt: new Date().toISOString(),
        readAt: null,
      })
    );
    expect(await screen.findByTestId("nav-badge")).toHaveTextContent("1");
  });
});
