import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminCompetitionManagement from "../pages/admin/CompetitionManagement/CompetitionManagement";
import AdminCompetitionDetail from "../pages/admin/CompetitionManagement/AdminCompetitionDetail";
import ModerationBanner from "../components/competition/moderation/ModerationBanner";
import adminApi from "../api/adminApi";
import competitionApi from "../api/competitionApi";

vi.mock("../api/adminApi", () => ({
  default: {
    getCompetitions: vi.fn(),
    getCompetition: vi.fn(),
    blockCompetition: vi.fn(),
    unblockCompetition: vi.fn(),
    hideCompetition: vi.fn(),
    unhideCompetition: vi.fn(),
  },
}));
vi.mock("../api/competitionApi", () => ({
  default: {
    createCompetition: vi.fn(),
    updateCompetition: vi.fn(),
    deleteCompetition: vi.fn(),
    openRegistration: vi.fn(),
    startCompetition: vi.fn(),
    completeCompetition: vi.fn(),
    cancelCompetition: vi.fn(),
    downloadDocument: vi.fn(),
  },
}));

const admin = vi.mocked(adminApi);
const ok = (data: unknown) => ({ success: true, message: "", data }) as never;

const item = (over: Record<string, unknown> = {}) => ({
  competitionId: 5,
  title: "Giải A",
  competitionType: "INDIVIDUAL",
  status: "OpenRegistration",
  approvalStatus: "Approved",
  expectedReviewBy: null,
  isPublic: true,
  isHidden: false,
  isBlocked: false,
  organizerId: 2,
  organizerName: "An Organizer",
  organizerEmail: "an@x.vn",
  registrationStart: "2030-01-01T00:00:00Z",
  registrationEnd: "2030-01-10T00:00:00Z",
  startDate: "2030-01-20T00:00:00Z",
  createdAt: "2029-12-01T00:00:00Z",
  participants: 3,
  maxParticipants: 16,
  ...over,
});
const list = (items = [item()], over: Record<string, unknown> = {}) =>
  ok({ items, totalCount: items.length, page: 1, pageSize: 20, hiddenCount: 1, blockedCount: 2, pendingReviewCount: 4, ...over });
const moderation = (over: Record<string, unknown> = {}) => ({
  isHidden: false,
  hiddenAt: null,
  hiddenByName: null,
  hiddenReason: null,
  isBlocked: false,
  blockedAt: null,
  blockedByName: null,
  blockReason: null,
  ...over,
});

const renderList = (url = "/admin/competitions") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/admin/competitions" element={<AdminCompetitionManagement />} />
        <Route path="/admin/competition-reviews" element={<p>queue</p>} />
      </Routes>
    </MemoryRouter>
  );

describe("Admin: Quản lý cuộc thi (list)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("only looks, hides, blocks and reviews: no edit/delete/open/start/finish/cancel, and no organizer API is called", async () => {
    admin.getCompetitions.mockResolvedValue(list([item({ approvalStatus: "Pending", expectedReviewBy: "2030-01-02T00:00:00Z" })]));
    renderList();
    const row = await screen.findByTestId("competition-row");
    expect(within(row).getByRole("link", { name: "Xem" })).toHaveAttribute("href", "/admin/competitions/5");
    expect(within(row).getByRole("link", { name: "Duyệt" })).toHaveAttribute("href", "/admin/competition-reviews/5");
    expect(within(row).getByText(/hạn/)).toBeInTheDocument();
    fireEvent.click(within(row).getByRole("button", { name: /Thêm thao tác/ }));
    const items = screen.getAllByRole("menuitem").map((e) => e.textContent);
    expect(items).toEqual(["Ẩn khỏi trang chính", "Khóa giải"]);
    for (const name of [/^Sửa/, /Xóa/, /Mở đăng ký/, /Bắt đầu/, /Kết thúc/, /^Hủy/]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
      expect(screen.queryByRole("menuitem", { name })).not.toBeInTheDocument();
    }
    for (const fn of Object.values(competitionApi)) expect(fn).not.toHaveBeenCalled();
  });

  it("no Duyệt link unless it is pending", async () => {
    admin.getCompetitions.mockResolvedValue(list([item()]));
    renderList();
    const row = await screen.findByTestId("competition-row");
    expect(within(row).queryByRole("link", { name: "Duyệt" })).not.toBeInTheDocument();
  });

  it("the three cards: pending goes to the queue, hidden and blocked filter", async () => {
    admin.getCompetitions.mockResolvedValue(list());
    renderList();
    await screen.findByTestId("competition-row");
    expect(screen.getByTestId("stat-pending")).toHaveTextContent("4");
    expect(screen.getByTestId("stat-hidden")).toHaveTextContent("1");
    expect(screen.getByTestId("stat-blocked")).toHaveTextContent("2");
    fireEvent.click(screen.getByTestId("stat-blocked"));
    await waitFor(() => expect(admin.getCompetitions).toHaveBeenLastCalledWith(expect.objectContaining({ visibility: "blocked" })));
    fireEvent.click(screen.getByTestId("stat-pending"));
    expect(await screen.findByText("queue")).toBeInTheDocument();
  });

  it("the filters go to the API and come back from the query string", async () => {
    admin.getCompetitions.mockResolvedValue(list());
    renderList("/admin/competitions?visibility=blocked&status=Ongoing&type=TEAM&approval=Pending&page=2");
    await screen.findByTestId("competition-row");
    expect(admin.getCompetitions).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: "blocked", status: "Ongoing", competitionType: "TEAM", approvalStatus: "Pending", page: 2, pageSize: 20 })
    );
  });

  it("blocking needs a reason, calls blockCompetition(id, reason) and the badge turns into Đang khóa", async () => {
    admin.getCompetitions.mockResolvedValueOnce(list()).mockResolvedValue(list([item({ isBlocked: true, isHidden: true })]));
    admin.blockCompetition.mockResolvedValue(ok(moderation({ isBlocked: true, isHidden: true, blockReason: "Vi phạm" })));
    renderList();
    const row = await screen.findByTestId("competition-row");
    expect(within(row).getByTestId("visibility-badge")).toHaveTextContent("Công khai");
    fireEvent.click(within(row).getByRole("button", { name: /Thêm thao tác/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Khóa giải" }));
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: "Khóa giải" });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "  Vi phạm  " } });
    expect(within(dialog).getByTestId("reason-count")).toHaveTextContent("/1000");
    expect(confirm).toBeEnabled();
    await act(async () => {
      fireEvent.click(confirm);
    });
    expect(admin.blockCompetition).toHaveBeenCalledWith(5, "Vi phạm");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(within(screen.getByTestId("competition-row")).getByTestId("visibility-badge")).toHaveTextContent("Đang khóa");
  });

  it("hiding works without a reason and the badge turns into Đã ẩn", async () => {
    admin.getCompetitions.mockResolvedValueOnce(list()).mockResolvedValue(list([item({ isHidden: true })]));
    admin.hideCompetition.mockResolvedValue(ok(moderation({ isHidden: true })));
    renderList();
    const row = await screen.findByTestId("competition-row");
    fireEvent.click(within(row).getByRole("button", { name: /Thêm thao tác/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Ẩn khỏi trang chính" }));
    const dialog = await screen.findByRole("dialog");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Ẩn giải" }));
    });
    expect(admin.hideCompetition).toHaveBeenCalledWith(5, undefined);
    await waitFor(() => expect(within(screen.getByTestId("competition-row")).getByTestId("visibility-badge")).toHaveTextContent("Đã ẩn"));
  });

  it("a 409 shows the message and reloads", async () => {
    admin.getCompetitions.mockResolvedValue(list([item({ isBlocked: true, isHidden: true })]));
    admin.unblockCompetition.mockRejectedValue({ status: 409, message: "Giải chưa bị khóa." });
    renderList();
    const row = await screen.findByTestId("competition-row");
    fireEvent.click(within(row).getByRole("button", { name: /Thêm thao tác/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Mở khóa" }));
    const dialog = await screen.findByRole("dialog");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Mở khóa" }));
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Giải chưa bị khóa.");
    await waitFor(() => expect(admin.getCompetitions).toHaveBeenCalledTimes(2));
  });

  it("an error has a retry", async () => {
    admin.getCompetitions.mockRejectedValueOnce({ status: 500, message: "Lỗi máy chủ" }).mockResolvedValue(list());
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
    expect(await screen.findByTestId("competition-row")).toBeInTheDocument();
  });
});

const detailData = (over: Record<string, unknown> = {}) => ({
  competition: {
    competition: {
      competitionId: 5,
      title: "Giải A",
      competitionType: "INDIVIDUAL",
      status: "OpenRegistration",
      isPublic: true,
      maxParticipants: 16,
      registrationStart: "2030-01-01T00:00:00Z",
      registrationEnd: "2030-01-10T00:00:00Z",
      startDate: "2030-01-20T00:00:00Z",
      endDate: "2030-01-25T00:00:00Z",
    },
    organizer: { fullName: "An Organizer", email: "an@x.vn", phoneNumber: "0900" },
    review: { approvalStatus: "Approved", documents: [], missingDocumentTypes: [], canEdit: false },
  },
  moderation: moderation(),
  registrations: [{ userId: 1, fullName: "Bình", email: "b@x.vn", status: "Approved", registeredAt: "2030-01-02T00:00:00Z" }],
  teams: [],
  judges: [{ userId: 9, fullName: "Cường", email: null }],
  roundCount: 3,
  matchesByStatus: { Completed: 3, Ongoing: 1 },
  ...over,
});

const renderDetail = () =>
  render(
    <MemoryRouter initialEntries={["/admin/competitions/5"]}>
      <Routes>
        <Route path="/admin/competitions/:id" element={<AdminCompetitionDetail />} />
      </Routes>
    </MemoryRouter>
  );

describe("Admin: competition detail (read only)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the competition, registrants, judges and matches, with no edit controls", async () => {
    admin.getCompetition.mockResolvedValue(ok(detailData()));
    renderDetail();
    expect(await screen.findByRole("heading", { name: "Giải A" })).toBeInTheDocument();
    expect(screen.getByText("Bình")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Giám khảo/ }));
    expect(screen.getByText("Cường")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Trận đấu" }));
    expect(screen.getByText(/Số vòng/)).toHaveTextContent("3");
    expect(screen.getByText(/Đã kết thúc:/)).toHaveTextContent("3");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sửa|Xóa|Hủy giải/ })).not.toBeInTheDocument();
  });

  it("a TEAM competition lists teams with captain and members", async () => {
    const d = detailData();
    (d.competition.competition as Record<string, unknown>).competitionType = "TEAM";
    admin.getCompetition.mockResolvedValue(
      ok({ ...d, teams: [{ teamId: 1, teamName: "Đội Sao", status: "Approved", captainName: "Dũng", memberNames: ["Dũng", "Em"] }] })
    );
    renderDetail();
    expect(await screen.findByText("Đội Sao")).toBeInTheDocument();
    expect(screen.getByText(/Đội trưởng: Dũng/)).toBeInTheDocument();
    expect(screen.getByText(/Thành viên: Dũng, Em/)).toBeInTheDocument();
  });

  it("blocked: red banner with reason and Mở khóa, which calls unblockCompetition", async () => {
    admin.getCompetition.mockResolvedValue(
      ok(detailData({ moderation: moderation({ isBlocked: true, isHidden: true, blockReason: "Giả mạo", blockedByName: "Quản trị", blockedAt: "2030-01-03T00:00:00Z" }) }))
    );
    admin.unblockCompetition.mockResolvedValue(ok(moderation()));
    renderDetail();
    const banner = await screen.findByTestId("blocked-banner");
    expect(banner).toHaveTextContent("Giải đang bị khóa");
    expect(banner).toHaveTextContent("Giả mạo");
    expect(banner).toHaveTextContent("Quản trị");
    fireEvent.click(within(banner).getByRole("button", { name: "Mở khóa" }));
    const dialog = await screen.findByRole("dialog");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Mở khóa" }));
    });
    expect(admin.unblockCompetition).toHaveBeenCalledWith("5");
    await waitFor(() => expect(screen.queryByTestId("blocked-banner")).not.toBeInTheDocument());
  });

  it("hidden: grey banner with the reason and Hiện lại", async () => {
    admin.getCompetition.mockResolvedValue(ok(detailData({ moderation: moderation({ isHidden: true, hiddenReason: "Chờ kiểm tra" }) })));
    admin.unhideCompetition.mockResolvedValue(ok(moderation()));
    renderDetail();
    const banner = await screen.findByTestId("hidden-banner");
    expect(banner).toHaveTextContent("Chờ kiểm tra");
    fireEvent.click(within(banner).getByRole("button", { name: "Hiện lại" }));
    const dialog = await screen.findByRole("dialog");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Hiện lại" }));
    });
    expect(admin.unhideCompetition).toHaveBeenCalledWith("5");
  });

  it("pending: a link to the review page", async () => {
    const d = detailData();
    d.competition.review.approvalStatus = "Pending";
    admin.getCompetition.mockResolvedValue(ok(d));
    renderDetail();
    expect(await screen.findByRole("link", { name: /Đi tới xét duyệt/ })).toHaveAttribute("href", "/admin/competition-reviews/5");
  });

  it("renders safely when the backend returns a flat competition object instead of nested competition.competition", async () => {
    const nested = detailData();
    admin.getCompetition.mockResolvedValue(
      ok({
        competition: nested.competition.competition,
        organizer: nested.competition.organizer,
        review: nested.competition.review,
        moderation: nested.moderation,
        registrations: nested.registrations,
        teams: nested.teams,
        judges: nested.judges,
        roundCount: nested.roundCount,
        matchesByStatus: nested.matchesByStatus,
      }) as never
    );
    renderDetail();
    expect(await screen.findByRole("heading", { name: nested.competition.competition.title })).toBeInTheDocument();
  });
});

describe("ModerationBanner", () => {
  it("organizer sees the reason of a block", () => {
    render(<ModerationBanner isBlocked blockReason="Vi phạm" audience="organizer" />);
    expect(screen.getByTestId("blocked-banner")).toHaveTextContent("Giải đang bị quản trị viên tạm khóa");
    expect(screen.getByTestId("blocked-banner")).toHaveTextContent("Vi phạm");
  });
  it("organizer sees a hidden competition, a learner does not", () => {
    const { rerender } = render(<ModerationBanner isHidden audience="organizer" />);
    expect(screen.getByTestId("hidden-banner")).toHaveTextContent("Giải đang bị ẩn khỏi trang chính");
    rerender(<ModerationBanner isHidden audience="learner" />);
    expect(screen.queryByTestId("hidden-banner")).not.toBeInTheDocument();
  });
  it("a learner sees the pause, without the reason", () => {
    render(<ModerationBanner isBlocked blockReason="Bí mật" audience="learner" />);
    expect(screen.getByTestId("blocked-banner")).toHaveTextContent("Giải đang tạm khóa");
    expect(screen.getByTestId("blocked-banner")).not.toHaveTextContent("Bí mật");
  });
});
