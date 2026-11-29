import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import OverviewTab from "../pages/organizer/Competitions/tabs/OverviewTab";
import CompetitionStartedToast from "../components/competition/common/CompetitionStartedToast";
import CompetitionDetailPage from "../pages/debater/Competitions/CompetitionDetailPage";
import { competitionTimeLine, formatLocalDateTime } from "../utils/competitionTime";
import { closeRegistrationConfirm, openRegistrationConfirm, startConfirm } from "../pages/organizer/shared/competitionActions";
import { creditHub } from "../services/creditHub";
import competitionApi from "../api/competitionApi";

const auth = vi.hoisted(() => ({ role: "Organizer" }));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, fullName: "An", role: auth.role }, role: auth.role, isAuthenticated: true }),
}));
vi.mock("../components/competition/bracket/CompetitionBracketView", () => ({ default: () => <p>bracket view</p> }));
vi.mock("../api/competitionApi", () => ({
  default: {
    getBracket: vi.fn(),
    getCompetitionById: vi.fn(),
    getMyRegistration: vi.fn(),
    getJudges: vi.fn(),
    startCompetition: vi.fn(),
    openRegistration: vi.fn(),
    closeRegistration: vi.fn(),
    generateBracket: vi.fn(),
    completeCompetition: vi.fn(),
    cancelCompetition: vi.fn(),
  },
}));

const api = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const FUTURE = "2099-03-01T02:00:00Z";
const PAST = "2020-03-01T02:00:00Z";

const competition = (over: Record<string, unknown> = {}) => ({
  competitionId: 5,
  title: "Giải mùa đông",
  createdBy: 7,
  competitionType: "INDIVIDUAL" as const,
  registrationStart: PAST,
  registrationEnd: PAST,
  startDate: FUTURE,
  status: "RegistrationClosed",
  isPublic: true,
  createdAt: PAST,
  ...over,
});

const drawn = ok({ isPreview: false, rounds: [{ roundNumber: 1, matches: [] }] });

describe("planned and real times", () => {
  it("not started, started (with the planned time when off by more than a minute), finished", () => {
    expect(competitionTimeLine({ startDate: FUTURE })?.primary).toBe(`Dự kiến bắt đầu: ${formatLocalDateTime(FUTURE)}`);

    const early = competitionTimeLine({ startDate: "2026-12-10T02:00:00Z", startedAt: "2026-12-10T01:30:00Z" });
    expect(early?.primary).toBe(`Bắt đầu lúc ${formatLocalDateTime("2026-12-10T01:30:00Z")}`);
    expect(early?.planned).toBe(`(dự kiến ${formatLocalDateTime("2026-12-10T02:00:00Z")})`);

    const onTime = competitionTimeLine({ startDate: "2026-12-10T02:00:00Z", startedAt: "2026-12-10T02:00:40Z" });
    expect(onTime?.planned).toBeUndefined();

    expect(competitionTimeLine({ startDate: PAST, startedAt: PAST, completedAt: "2026-12-11T05:00:00Z" })?.primary).toBe(
      `Kết thúc lúc ${formatLocalDateTime("2026-12-11T05:00:00Z")}`
    );
    expect(formatLocalDateTime("2026-12-10T02:05:00Z")).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  });

  it("asks before opening/closing early, and always before starting", () => {
    expect(openRegistrationConfirm({ registrationStart: FUTURE })).toBe(`Mở đăng ký sớm hơn dự kiến (${formatLocalDateTime(FUTURE)})?`);
    expect(openRegistrationConfirm({ registrationStart: PAST })).toBeNull();
    expect(closeRegistrationConfirm({ registrationEnd: FUTURE })).toBe("Đóng đăng ký sớm? Người dùng sẽ không đăng ký thêm được");
    expect(closeRegistrationConfirm({ registrationEnd: PAST })).toBeNull();
    expect(startConfirm({ startDate: FUTURE })).toBe(`Giải dự kiến bắt đầu lúc ${formatLocalDateTime(FUTURE)}. Bắt đầu ngay bây giờ?`);
    expect(startConfirm({ startDate: PAST })).toBe("Bắt đầu giải?");
  });
});

describe("OverviewTab start button", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.role = "Organizer";
  });

  const renderTab = (over: Record<string, unknown> = {}, onChanged = vi.fn()) =>
    render(
      <MemoryRouter>
        <OverviewTab competition={competition(over)} isOwner onChanged={onChanged} />
      </MemoryRouter>
    );

  it("is enabled before the planned start, confirms the early start, then toasts and reloads", async () => {
    api.getBracket.mockResolvedValue(drawn);
    api.startCompetition.mockResolvedValue(ok({}));
    const onChanged = vi.fn();
    renderTab({}, onChanged);

    const start = await screen.findByRole("button", { name: "Bắt đầu giải" });
    expect(start).toBeEnabled();
    fireEvent.click(start);
    const sheet = screen.getByRole("alertdialog");
    expect(sheet).toHaveTextContent(`Giải dự kiến bắt đầu lúc ${formatLocalDateTime(FUTURE)}. Bắt đầu ngay bây giờ?`);
    fireEvent.click(within(sheet).getByRole("button", { name: "Bắt đầu" }));

    await waitFor(() => expect(api.startCompetition).toHaveBeenCalledWith(5));
    expect(await screen.findByText("Đã bắt đầu giải")).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("on time: plain confirm text", async () => {
    api.getBracket.mockResolvedValue(drawn);
    renderTab({ startDate: PAST });
    fireEvent.click(await screen.findByRole("button", { name: "Bắt đầu giải" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Bắt đầu giải?");
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent("Bắt đầu ngay bây giờ");
  });

  it("opening early asks first; a 409 offers to edit the registration window", async () => {
    api.getBracket.mockResolvedValue(ok({ isPreview: true, rounds: [] }));
    api.openRegistration.mockRejectedValue({ status: 409, message: "Đã quá hạn đăng ký." });
    renderTab({ status: "Draft", registrationStart: FUTURE, registrationEnd: FUTURE });
    fireEvent.click(await screen.findByRole("button", { name: "Mở đăng ký" }));
    const sheet = screen.getByRole("alertdialog");
    expect(sheet).toHaveTextContent("Mở đăng ký sớm hơn dự kiến");
    fireEvent.click(within(sheet).getByRole("button", { name: "Mở đăng ký" }));
    expect(await within(sheet).findByText("Đã quá hạn đăng ký.")).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Sửa hạn đăng ký" })).toBeInTheDocument();
  });

  it("opening on time skips the confirm", async () => {
    api.getBracket.mockResolvedValue(ok({ isPreview: true, rounds: [] }));
    api.openRegistration.mockResolvedValue(ok({}));
    renderTab({ status: "Draft", registrationStart: PAST, registrationEnd: FUTURE });
    fireEvent.click(await screen.findByRole("button", { name: "Mở đăng ký" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await waitFor(() => expect(api.openRegistration).toHaveBeenCalledWith(5));
  });
});

describe("CompetitionStarted from the hub", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.role = "Debater";
  });

  it("shows a toast with a link to the bracket", async () => {
    render(
      <MemoryRouter>
        <CompetitionStartedToast />
      </MemoryRouter>
    );
    act(() =>
      creditHub.emitCompetitionStarted({ competitionId: 5, title: "Giải mùa đông", startedAt: PAST, plannedStartDate: FUTURE, startedEarly: true })
    );
    expect(await screen.findByText("🏁 Giải mùa đông đã bắt đầu sớm hơn dự kiến")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Xem sơ đồ" })).toHaveAttribute("href", "/debater/competitions/5?tab=bracket");
  });

  it("reloads the competition page it is about, not others; the handler goes away on unmount", async () => {
    api.getCompetitionById.mockResolvedValue(ok(competition({ status: "Ongoing", createdBy: 99 })));
    api.getMyRegistration.mockResolvedValue(ok(null));
    api.getJudges.mockResolvedValue(ok([]));
    const { unmount } = render(
      <MemoryRouter initialEntries={["/debater/competitions/5"]}>
        <Routes>
          <Route path="/debater/competitions/:id" element={<CompetitionDetailPage />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByRole("heading", { name: "Giải mùa đông" });
    expect(api.getCompetitionById).toHaveBeenCalledTimes(1);

    act(() => creditHub.emitCompetitionStarted({ competitionId: 6, title: "Khác", startedAt: PAST, startedEarly: false }));
    expect(api.getCompetitionById).toHaveBeenCalledTimes(1);

    act(() => creditHub.emitCompetitionStarted({ competitionId: 5, title: "Giải mùa đông", startedAt: PAST, startedEarly: false }));
    await waitFor(() => expect(api.getCompetitionById).toHaveBeenCalledTimes(2));

    unmount();
    act(() => creditHub.emitCompetitionStarted({ competitionId: 5, title: "Giải mùa đông", startedAt: PAST, startedEarly: false }));
    expect(api.getCompetitionById).toHaveBeenCalledTimes(2);
  });
});
