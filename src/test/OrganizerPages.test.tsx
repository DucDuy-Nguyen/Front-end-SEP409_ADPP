import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import OrganizerCompetitions from "../pages/organizer/Competitions/OrganizerCompetitions";
import OrganizerCompetitionDetail from "../pages/organizer/Competitions/OrganizerCompetitionDetail";
import organizerApi from "../api/organizerApi";
import competitionApi from "../api/competitionApi";
import { errorMessage } from "../pages/organizer/shared/organizerUi";
import { backLabel, competitionPath } from "../pages/organizer/shared/organizerNav";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, id: 7, fullName: "Owner", role: "Debater" }, isAuthenticated: true }),
}));

vi.mock("../api/organizerApi", () => ({
  default: {
    getMyCompetitions: vi.fn(),
    getMatches: vi.fn(),
    getCandidates: vi.fn(),
    addParticipant: vi.fn(),
    addJudge: vi.fn(),
    removeJudge: vi.fn(),
    assignMatchJudge: vi.fn(),
    getMatchReview: vi.fn(),
    finalizeMatch: vi.fn(),
  },
}));

vi.mock("../api/competitionApi", () => ({
  default: {
    getCompetitionById: vi.fn(),
    getJudges: vi.fn(),
    openRegistration: vi.fn(),
    closeRegistration: vi.fn(),
    generateBracket: vi.fn(),
    startCompetition: vi.fn(),
    completeCompetition: vi.fn(),
    cancelCompetition: vi.fn(),
    getBracket: vi.fn(),
    getCriteriaWeights: vi.fn(),
    updateCriteriaWeights: vi.fn(),
    resetCriteriaWeights: vi.fn(),
  },
}));

vi.mock("../api/debateApi", () => ({ default: { getTranscript: vi.fn() } }));

const org = vi.mocked(organizerApi);
const comp = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data });

const item = (over: Record<string, unknown> = {}) => ({
  competitionId: 5,
  title: "Giải mùa thu",
  type: "INDIVIDUAL",
  status: "Draft",
  myRole: "Owner",
  pendingRegistrations: 2,
  participants: 6,
  maxParticipants: 8,
  judgeCount: 1,
  matchesAwaitingReview: 3,
  ...over,
});

const detail = (over: Record<string, unknown> = {}) => ({
  competitionId: 5,
  title: "Giải mùa thu",
  createdBy: 99,
  competitionType: "INDIVIDUAL",
  registrationStart: "2026-12-01T00:00:00Z",
  registrationEnd: "2026-12-05T00:00:00Z",
  startDate: "2026-12-10T00:00:00Z",
  status: "Draft",
  isPublic: true,
  createdAt: "2026-11-01T00:00:00Z",
  ...over,
});

const renderDetail = (entry = "/organizer/competitions/5") =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/organizer/competitions/:id" element={<OrganizerCompetitionDetail />} />
        <Route path="/organizer/competitions/:id/:tab" element={<OrganizerCompetitionDetail />} />
      </Routes>
    </MemoryRouter>
  );

describe("Organizer pages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    comp.getJudges.mockResolvedValue(ok([]) as never);
  });

  it("lists my competitions with role badge, counts and a red badge for matches awaiting review", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item(), item({ competitionId: 6, title: "Giải B", myRole: "Judge", matchesAwaitingReview: 0 })]) as never);
    render(
      <MemoryRouter>
        <OrganizerCompetitions />
      </MemoryRouter>
    );
    expect(await screen.findByText("Giải mùa thu")).toBeInTheDocument();
    expect(screen.getByText("Chủ giải")).toBeInTheDocument();
    expect(screen.getByText("Giám khảo", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByLabelText("3 trận chờ chấm")).toHaveTextContent("3 chờ chấm");
    expect(screen.queryByLabelText("0 trận chờ chấm")).not.toBeInTheDocument();
    expect(screen.getAllByText("6/8")).toHaveLength(2);
  });

  describe("status tabs", () => {
    const LocationProbe = () => <p data-testid="location">{useLocation().search}</p>;
    const renderList = (entry = "/organizer/competitions") =>
      render(
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/organizer/competitions" element={<><OrganizerCompetitions /><LocationProbe /></>} />
          </Routes>
        </MemoryRouter>
      );
    const mixed = () =>
      ok([
        item({ competitionId: 1, title: "Giải nháp", status: "Draft" }),
        item({ competitionId: 2, title: "Giải mở đăng ký", status: "OpenRegistration" }),
        item({ competitionId: 3, title: "Giải đang đấu", status: "Ongoing" }),
        item({ competitionId: 4, title: "Giải đã xong", status: "Completed" }),
        item({ competitionId: 5, title: "Giải bị hủy", status: "Cancelled" }),
        item({ competitionId: 6, title: "Giải bị hủy 2", status: "Cancelled" }),
      ]) as never;

    it("'Tất cả' by default: every competition, cancelled and finished ones too, each tab with its count", async () => {
      org.getMyCompetitions.mockResolvedValue(mixed());
      renderList();

      expect(await screen.findByText("Giải bị hủy")).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "Tất cả, 6 giải" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("tab", { name: "Nháp, 1 giải" })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "Đã đóng đăng ký, 0 giải" })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "Đã hủy, 2 giải" })).toBeInTheDocument();
      expect(screen.getAllByRole("listitem")).toHaveLength(6);
    });

    it("tabs go: Tất cả, Đang diễn ra, Đã đóng đăng ký, Đang mở đăng ký, Nháp, Đã kết thúc, Đã hủy", async () => {
      org.getMyCompetitions.mockResolvedValue(mixed());
      renderList();
      await screen.findByText("Giải bị hủy");
      expect(screen.getAllByRole("tab").map((t) => t.textContent?.replace(/\d+$/, ""))).toEqual([
        "Tất cả",
        "Đang diễn ra",
        "Đã đóng đăng ký",
        "Đang mở đăng ký",
        "Nháp",
        "Đã kết thúc",
        "Đã hủy",
      ]);
    });

    it("'Tất cả' is split into sections in the same order, empty ones left out, each card under its section", async () => {
      org.getMyCompetitions.mockResolvedValue(mixed());
      renderList();
      await screen.findByText("Giải bị hủy");

      // No competition is "Đã đóng đăng ký": no such section
      expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
        "Đang diễn ra1 giải",
        "Đang mở đăng ký1 giải",
        "Nháp1 giải",
        "Đã kết thúc1 giải",
        "Đã hủy2 giải",
      ]);
      const cancelled = screen.getByRole("region", { name: /^Đã hủy\s*2\s*giải$/ });
      expect(within(cancelled).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Giải bị hủy", "Giải bị hủy 2"]);
      expect(within(screen.getByTestId("competition-section-ongoing")).getByText("Giải đang đấu")).toBeInTheDocument();
    });

    it("a competition with a status no tab knows still shows in 'Tất cả', under 'Khác'", async () => {
      org.getMyCompetitions.mockResolvedValue(ok([item({ competitionId: 9, title: "Giải lạ", status: "Paused" })]) as never);
      renderList();
      expect(within(await screen.findByTestId("competition-section-other")).getByText("Giải lạ")).toBeInTheDocument();
    });

    it("a status tab has no sections, the card titles are headings of the page", async () => {
      org.getMyCompetitions.mockResolvedValue(mixed());
      renderList("/organizer/competitions?status=cancelled");
      await screen.findByText("Giải bị hủy");
      expect(screen.queryByTestId("competition-section-cancelled")).not.toBeInTheDocument();
      expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Giải bị hủy", "Giải bị hủy 2"]);
    });

    it("a tab shows only its status and goes into the URL; 'Tất cả' takes it out", async () => {
      org.getMyCompetitions.mockResolvedValue(mixed());
      renderList();

      fireEvent.click(await screen.findByRole("tab", { name: "Đã hủy, 2 giải" }));
      expect(screen.getByTestId("location")).toHaveTextContent("?status=cancelled");
      expect(screen.getAllByRole("listitem")).toHaveLength(2);
      expect(screen.queryByText("Giải nháp")).not.toBeInTheDocument();
      expect(screen.getAllByTestId("competition-status-badge").map((b) => b.textContent)).toEqual(["Đã hủy", "Đã hủy"]);

      fireEvent.click(screen.getByRole("tab", { name: "Nháp, 1 giải" }));
      expect(screen.getByText("Giải nháp")).toBeInTheDocument();
      expect(screen.getAllByRole("listitem")).toHaveLength(1);

      fireEvent.click(screen.getByRole("tab", { name: "Tất cả, 6 giải" }));
      expect(screen.getByTestId("location")).toHaveTextContent(/^$/);
      expect(screen.getAllByRole("listitem")).toHaveLength(6);
    });

    it("opening ?status=completed shows that tab", async () => {
      org.getMyCompetitions.mockResolvedValue(mixed());
      renderList("/organizer/competitions?status=completed");
      expect(await screen.findByText("Giải đã xong")).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "Đã kết thúc, 1 giải" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getAllByRole("listitem")).toHaveLength(1);
    });

    it("an unknown ?status falls back to 'Tất cả'", async () => {
      org.getMyCompetitions.mockResolvedValue(mixed());
      renderList("/organizer/competitions?status=archived");
      expect(await screen.findByRole("tab", { name: "Tất cả, 6 giải" })).toHaveAttribute("aria-selected", "true");
    });

    it("an empty tab says so and offers the whole list", async () => {
      org.getMyCompetitions.mockResolvedValue(mixed());
      renderList("/organizer/competitions?status=closed");
      expect(await screen.findByTestId("competition-status-empty")).toHaveTextContent("Không có giải nào đã đóng đăng ký");
      fireEvent.click(screen.getByRole("button", { name: "Xem tất cả giải" }));
      expect(screen.getAllByRole("listitem")).toHaveLength(6);
    });

    it("arrow keys move between the tabs", async () => {
      org.getMyCompetitions.mockResolvedValue(mixed());
      renderList();
      const all = await screen.findByRole("tab", { name: "Tất cả, 6 giải" });
      fireEvent.keyDown(all, { key: "ArrowRight" });
      const ongoing = screen.getByRole("tab", { name: "Đang diễn ra, 1 giải" });
      expect(ongoing).toHaveAttribute("aria-selected", "true");
      expect(ongoing).toHaveFocus();
      fireEvent.keyDown(ongoing, { key: "ArrowLeft" });
      fireEvent.keyDown(screen.getByRole("tab", { name: "Tất cả, 6 giải" }), { key: "ArrowLeft" });
      expect(screen.getByRole("tab", { name: "Đã hủy, 2 giải" })).toHaveAttribute("aria-selected", "true");
      fireEvent.keyDown(screen.getByRole("tab", { name: "Đã hủy, 2 giải" }), { key: "Home" });
      expect(screen.getByRole("tab", { name: "Tất cả, 6 giải" })).toHaveFocus();
      fireEvent.keyDown(screen.getByRole("tab", { name: "Tất cả, 6 giải" }), { key: "End" });
      expect(screen.getByRole("tab", { name: "Đã hủy, 2 giải" })).toHaveAttribute("aria-selected", "true");
    });

    it("no competition at all: no tabs, just the empty state", async () => {
      org.getMyCompetitions.mockResolvedValue(ok([]) as never);
      renderList();
      expect(await screen.findByText("Bạn chưa làm chủ giải hay giám khảo giải nào.")).toBeInTheDocument();
      expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    });
  });

  it("hides management tabs for a judge", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item({ myRole: "Judge" })]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail()) as never);
    renderDetail();
    expect(await screen.findByRole("tab", { name: "Tổng quan" })).toBeInTheDocument();
    // An INDIVIDUAL competition: a judge has nothing under "Người tham gia" (registrations and judges are the owner's)
    expect(screen.queryByRole("tab", { name: /Người tham gia/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Thi đấu" }));
    expect(await screen.findByRole("tab", { name: "Sơ đồ thi đấu", selected: true })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Người đăng ký" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Giám khảo" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mở đăng ký" })).not.toBeInTheDocument();
  });

  it("a TEAM competition: 'Quản lý đội' (with the pending count) instead of 'Người đăng ký'; a judge sees it too", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item()]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail({ competitionType: "TEAM" })) as never);
    const { unmount } = renderDetail();
    // The pending count shows on the group, then on the tab once the group is open
    fireEvent.click(await screen.findByRole("tab", { name: /^Người tham gia\s*2 chờ duyệt$/ }));
    expect(await screen.findByRole("tab", { name: /^Quản lý đội\s*2 chờ duyệt$/, selected: true })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Người đăng ký/ })).not.toBeInTheDocument();
    unmount();

    // A judge has only "Quản lý đội" in the group: the group opens it, with no row of tabs underneath
    org.getMyCompetitions.mockResolvedValue(ok([item({ myRole: "Judge", pendingRegistrations: 0 })]) as never);
    renderDetail();
    fireEvent.click(await screen.findByRole("tab", { name: "Người tham gia" }));
    expect(await screen.findByRole("tab", { name: "Người tham gia", selected: true })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Quản lý đội/ })).not.toBeInTheDocument();
  });

  it("the owner adds the cover from the banner (dialog with the 'Ảnh bìa' block); a judge has no such button", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item()]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail({ imageUrl: null })) as never);
    const { unmount } = renderDetail();
    fireEvent.click(await screen.findByRole("button", { name: "Thêm ảnh bìa" }));
    const dialog = screen.getByRole("dialog", { name: "Ảnh bìa giải đấu" });
    expect(within(dialog).getByTestId("cover-editor")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /Kéo thả ảnh vào đây/ })).toBeInTheDocument();
    unmount();

    // A blocked competition: the button is there but cannot be used
    comp.getCompetitionById.mockResolvedValue(ok(detail({ imageUrl: null, isBlocked: true })) as never);
    const blocked = renderDetail();
    expect(await screen.findByRole("button", { name: "Thêm ảnh bìa" })).toBeDisabled();
    blocked.unmount();

    org.getMyCompetitions.mockResolvedValue(ok([item({ myRole: "Judge" })]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail({ imageUrl: "/api/competitions/5/image?v=1" })) as never);
    renderDetail();
    expect(await screen.findByRole("tab", { name: "Tổng quan" })).toBeInTheDocument();
    expect(screen.queryByTestId("open-cover-editor")).not.toBeInTheDocument();
  });

  it("owner of a Draft competition opens registration; a 409 shows the server message", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item()]) as never);
    // Registration planned for later, whatever today is (a fixed date stops being "later" once it is reached)
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
    comp.getCompetitionById.mockResolvedValue(
      ok(detail({ registrationStart: inDays(10), registrationEnd: inDays(14), startDate: inDays(20) })) as never
    );
    comp.openRegistration.mockRejectedValueOnce({ status: 409, message: "Giải không ở trạng thái Nháp." });
    renderDetail();

    // The "Người tham gia" group carries the dashboard's "chờ duyệt" count (pendingRegistrations: 2)
    expect(await screen.findByRole("tab", { name: /^Người tham gia\s*2 chờ duyệt$/ })).toBeInTheDocument();
    expect(screen.getByTestId("group-pending-count")).toHaveTextContent("2");
    expect(screen.getByRole("button", { name: "Sửa" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hủy giải" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mở đăng ký" }));
    // Registration is planned for later: asks first, and the error stays in the sheet
    const sheet = screen.getByRole("alertdialog");
    fireEvent.click(within(sheet).getByRole("button", { name: "Mở đăng ký" }));
    expect(await within(sheet).findByText("Giải không ở trạng thái Nháp.")).toBeInTheDocument();
    expect(comp.openRegistration).toHaveBeenCalledWith(5);
  });

  it("a tab has its URL: opening …/judges shows that tab, a click changes the URL (replace), a hidden tab falls back to Tổng quan", async () => {
    const LocationProbe = () => <p data-testid="location">{useLocation().pathname}</p>;
    org.getMyCompetitions.mockResolvedValue(ok([item()]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail()) as never);
    render(
      <MemoryRouter initialEntries={["/organizer/competitions/5/judges"]}>
        <Routes>
          <Route path="/organizer/competitions/:id" element={<><OrganizerCompetitionDetail /><LocationProbe /></>} />
          <Route path="/organizer/competitions/:id/:tab" element={<><OrganizerCompetitionDetail /><LocationProbe /></>} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole("tab", { name: "Giám khảo", selected: true })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Người tham gia", selected: true })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Tổng quan" }));
    expect(await screen.findByRole("tab", { name: "Tổng quan", selected: true })).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/organizer\/competitions\/5$/);
    // Four groups in the order a competition is run; the open group lists its own tabs
    const bars = screen.getAllByRole("tablist");
    const names = (bar: HTMLElement) => within(bar).getAllByRole("tab").map((t) => t.textContent?.replace(/\d+$/, ""));
    expect(names(bars[0])).toEqual(["Tổng quan", "Thiết lập", "Người tham gia", "Thi đấu"]);
    expect(names(bars[1])).toEqual(["Thông tin chung", "Duyệt giải"]);

    fireEvent.click(screen.getByRole("tab", { name: "Thiết lập" }));
    expect(names((await screen.findAllByRole("tablist"))[1])).toEqual(["Đề thi", "Tiêu chí chấm", "Giấy chứng nhận"]);
    fireEvent.click(screen.getByRole("tab", { name: "Thi đấu" }));
    expect(names((await screen.findAllByRole("tablist"))[1])).toEqual(["Sơ đồ thi đấu", "Lịch thi đấu", "Phiên thi đấu"]);
    // Back to a group: the tab last used there
    fireEvent.click(screen.getByRole("tab", { name: /Người tham gia/ }));
    expect(await screen.findByRole("tab", { name: "Giám khảo", selected: true })).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(/\/judges$/);
  });

  it("Tiêu chí chấm with unsaved weights asks before switching tab; Ở lại keeps it, Rời đi switches", async () => {
    const LocationProbe = () => <p data-testid="location">{useLocation().pathname}</p>;
    org.getMyCompetitions.mockResolvedValue(ok([item()]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail()) as never);
    comp.getCriteriaWeights.mockResolvedValue(
      ok({
        competitionId: 5,
        isCustom: false,
        canEdit: true,
        criteria: [1, 2, 3].map((n) => ({ criteriaId: n, criterionCode: `C${n}`, criteriaName: `Tiêu chí ${n}`, maxScore: 10, weightPercent: n === 1 ? 33.34 : 33.33 })),
      }) as never
    );
    render(
      <MemoryRouter initialEntries={["/organizer/competitions/5/scoring"]}>
        <Routes>
          <Route path="/organizer/competitions/:id" element={<><OrganizerCompetitionDetail /><LocationProbe /></>} />
          <Route path="/organizer/competitions/:id/:tab" element={<><OrganizerCompetitionDetail /><LocationProbe /></>} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.change(await screen.findByTestId("weight-slider-1"), { target: { value: "5000" } });

    // Another tab of the same group asks too
    fireEvent.click(screen.getByRole("tab", { name: "Đề thi" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Bỏ thay đổi chưa lưu?");
    expect(screen.getByTestId("location")).toHaveTextContent(/\/scoring$/);
    fireEvent.click(screen.getByRole("button", { name: "Ở lại" }));
    expect(screen.getByTestId("weight-slider-1")).toHaveValue("5000");

    // A group asks the same way
    fireEvent.click(screen.getByRole("tab", { name: "Tổng quan" }));
    fireEvent.click(await screen.findByRole("button", { name: "Rời đi" }));
    expect(await screen.findByRole("tab", { name: "Tổng quan", selected: true })).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(/^\/organizer\/competitions\/5$/);
  });

  it("a judge opening an owner-only tab by URL gets Tổng quan", async () => {
    org.getMyCompetitions.mockResolvedValue(ok([item({ myRole: "Judge" })]) as never);
    comp.getCompetitionById.mockResolvedValue(ok(detail()) as never);
    const LocationProbe = () => <p data-testid="location">{useLocation().pathname}</p>;
    render(
      <MemoryRouter initialEntries={["/organizer/competitions/5/registrations"]}>
        <Routes>
          <Route path="/organizer/competitions/:id" element={<><OrganizerCompetitionDetail /><LocationProbe /></>} />
          <Route path="/organizer/competitions/:id/:tab" element={<><OrganizerCompetitionDetail /><LocationProbe /></>} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByRole("tab", { name: "Tổng quan", selected: true })).toBeInTheDocument();
    // The URL follows: no "registrations" left in it
    expect(await screen.findByText("/organizer/competitions/5")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Người đăng ký" })).not.toBeInTheDocument();
  });

  it("back links name the place they return to", () => {
    expect(competitionPath(5, "sessions")).toBe("/organizer/competitions/5/sessions");
    expect(competitionPath(5)).toBe("/organizer/competitions/5");
    expect(backLabel("/organizer/competitions/5/sessions")).toBe("Phiên thi đấu");
    expect(backLabel("/organizer/competitions/5/bracket")).toBe("Sơ đồ thi đấu");
    expect(backLabel("/organizer/competitions/5")).toBe("Trang giải");
    expect(backLabel("/organizer/judging?competitionId=5")).toBe("Chấm điểm");
    expect(backLabel("/organizer/competitions")).toBe("Quản lý giải đấu");
  });

  it("maps 403 to a no-permission message", () => {
    expect(errorMessage({ status: 403, message: "Forbidden" })).toBe("Bạn không có quyền thực hiện thao tác này.");
    expect(errorMessage({ status: 409, message: "Sai trạng thái" })).toBe("Sai trạng thái");
  });
});
