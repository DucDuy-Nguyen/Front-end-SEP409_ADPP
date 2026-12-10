import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import BracketTab from "../pages/organizer/Competitions/tabs/BracketTab";
import ScheduleSheet from "../pages/organizer/shared/ScheduleSheet";
import MatchScheduleList from "../components/competition/bracket/MatchScheduleList";
import MyMatchCard from "../components/competition/common/MyMatchCard";
import CompetitionStartedToast from "../components/competition/common/CompetitionStartedToast";
import { countdownText, formatMatchTime, fromLocalInputValue, toLocalInputValue } from "../utils/competitionTime";
import { creditHub } from "../services/creditHub";
import competitionApi from "../api/competitionApi";
import organizerApi from "../api/organizerApi";
import debateApi from "../api/debateApi";
import type { Bracket, BracketMatch, BracketSlot } from "../types";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 1, fullName: "An", role: "Debater" }, role: "Debater", isAuthenticated: true }),
}));
vi.mock("../api/competitionApi", () => ({
  default: { getBracket: vi.fn(), getMatchDetail: vi.fn(), startCompetition: vi.fn(), prepareDebate: vi.fn(), deleteBracket: vi.fn() },
}));
vi.mock("../api/organizerApi", () => ({
  default: { getMatches: vi.fn(), scheduleMatch: vi.fn(), assignMatchJudge: vi.fn() },
}));
vi.mock("../api/debateApi", () => ({ default: { startDebateSession: vi.fn() } }));
vi.mock("../api/topicApi", () => ({ default: { getAll: vi.fn() } }));

const api = vi.mocked(competitionApi);
const org = vi.mocked(organizerApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const FUTURE = "2099-12-01T13:00:00Z";
const person = (id: number, name: string): BracketSlot => ({ kind: "Entrant", entrant: { userId: id, displayName: name, members: [] }, isWinner: false });
const match = (pos: number, status: string, extra: Partial<BracketMatch> = {}): BracketMatch => ({
  matchId: 100 + pos,
  bracketPosition: pos,
  status,
  pro: person(pos * 10 + 1, `P${pos}`),
  con: person(pos * 10 + 2, `C${pos}`),
  ...extra,
});

const bracket = (matches: BracketMatch[]): Bracket => ({
  competitionId: 5,
  isPreview: false,
  competitionType: "INDIVIDUAL",
  competitionStatus: "Ongoing",
  bracketSize: matches.length * 2,
  entrantCount: matches.length * 2,
  entrants: [],
  rounds: [{ roundNumber: 1, roundName: "Round 1", status: "Ongoing", matches }],
});

const competition = {
  competitionId: 5,
  title: "Giải",
  createdBy: 1,
  competitionType: "INDIVIDUAL" as const,
  registrationStart: "",
  registrationEnd: "",
  startDate: "2020-01-01T00:00:00Z",
  status: "Ongoing",
  isPublic: true,
  createdAt: "",
};

describe("time helpers", () => {
  it("formats match times and converts the local input to UTC and back", () => {
    expect(formatMatchTime(FUTURE)).toMatch(/^(CN|Thứ [2-7]), \d{2}\/\d{2} · \d{2}:\d{2}$/);
    const local = "2026-12-01T20:00";
    const iso = fromLocalInputValue(local)!;
    expect(iso).toBe(new Date(local).toISOString());
    expect(toLocalInputValue(iso)).toBe(local);
    expect(fromLocalInputValue("")).toBeNull();
  });

  it("counts down only inside the next 24 hours", () => {
    const now = Date.parse("2026-12-01T10:00:00Z");
    expect(countdownText("2026-12-01T13:15:00Z", now)).toBe("Còn 3 giờ 15 phút");
    expect(countdownText("2026-12-01T10:20:00Z", now)).toBe("Còn 20 phút");
    expect(countdownText("2026-12-03T10:00:00Z", now)).toBeNull();
    expect(countdownText("2026-12-01T09:00:00Z", now)).toBeNull();
  });
});

describe("BracketTab match footer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const renderTab = () =>
    render(
      <MemoryRouter>
        <BracketTab competition={competition} judges={[]} isOwner onChanged={vi.fn()} />
      </MemoryRouter>
    );

  it("shows the one next step for each state: prepare → wait for the players → watch → grade", async () => {
    api.getBracket.mockResolvedValue(
      ok(
        bracket([
          match(1, "Ready"),
          match(2, "Ready", { debateSessionId: 702, scheduledAt: FUTURE }),
          match(3, "Ongoing", { debateSessionId: 703 }),
          match(4, "Evaluating", { debateSessionId: 704 }),
        ])
      )
    );
    org.getMatches.mockResolvedValue(ok([{ matchId: 102, competitionId: 5, status: "Ready", debateSessionId: 702, debateSessionStatus: "Waiting", canStart: true, scheduledAt: FUTURE }]));
    renderTab();

    const footer = async (n: number) => within((await screen.findAllByTestId(`match-footer-${100 + n}`))[0]);
    expect((await footer(1)).getByRole("button", { name: /Chuẩn bị phiên/ })).toBeInTheDocument();
    expect((await footer(1)).getByText("Chưa xếp lịch")).toBeInTheDocument();

    const f2 = await footer(2);
    await waitFor(() => expect(f2.getByTestId("ready-wait-step")).toHaveTextContent("Đã chuẩn bị — chờ thí sinh sẵn sàng"));
    expect(f2.queryByRole("button", { name: /Bắt đầu/ })).not.toBeInTheDocument();
    expect(f2.getByRole("link", { name: "Quan sát" })).toHaveAttribute("href", "/organizer/sessions/702/watch"); // staff watch, not the players' room
    expect(f2.getByText(formatMatchTime(FUTURE))).toBeInTheDocument();
    expect(f2.getByRole("button", { name: "Đổi lịch trận 2" })).toBeInTheDocument();

    expect((await footer(3)).getByRole("link", { name: "Xem trận" })).toHaveAttribute("href", "/organizer/sessions/703/watch");
    // The owner never grades: no "Chấm điểm"; a match without a judge says it must be assigned first
    const f4 = await footer(4);
    expect(f4.queryByRole("link", { name: "Chấm điểm" })).not.toBeInTheDocument();
    expect(f4.getByTestId("no-judge-104")).toHaveTextContent("Chưa có giám khảo – cần phân công trước khi chốt kết quả");
    // Unassigned: the dropdown sits on the owner's own entry ("Chưa phân công")
    const select = (await screen.findAllByTestId("match-footer-101"))[0].querySelector("select");
    expect(select).toHaveValue("");
    expect(select?.querySelector('option[value=""]')).toHaveTextContent("Chưa phân công (chủ giải)");
  });

  it("picking 'Chưa phân công (chủ giải)' unassigns: the owner's id is sent", async () => {
    api.getBracket.mockResolvedValue(ok(bracket([match(1, "Ready", { assignedJudgeUserId: 7 })])));
    org.getMatches.mockResolvedValue(ok([]));
    org.assignMatchJudge.mockResolvedValue(ok({}));
    render(
      <MemoryRouter>
        <BracketTab
          competition={{ ...competition, createdBy: 1 }}
          judges={[{ competitionJudgeId: 1, competitionId: 5, userId: 7, fullName: "Thầy Minh", email: "m@x.vn", assignedAt: "" }]}
          isOwner
          onChanged={vi.fn()}
        />
      </MemoryRouter>
    );
    const select = (await screen.findAllByTestId("match-footer-101"))[0].querySelector("select")!;
    expect(select).toHaveValue("7");
    fireEvent.change(select, { target: { value: "" } });
    await waitFor(() => expect(org.assignMatchJudge).toHaveBeenCalledWith(5, 101, 1));
  });

  it("the owner sees 'Chờ giám khảo chốt' on an assigned match being graded, without the no-judge label", async () => {
    api.getBracket.mockResolvedValue(ok(bracket([match(4, "Evaluating", { debateSessionId: 704, assignedJudgeUserId: 7 })])));
    org.getMatches.mockResolvedValue(ok([]));
    renderTab();
    const f4 = within((await screen.findAllByTestId("match-footer-104"))[0]);
    expect(f4.getByText("Chờ giám khảo chốt")).toBeInTheDocument();
    expect(f4.queryByTestId("no-judge-104")).not.toBeInTheDocument();
    expect(f4.queryByRole("link", { name: "Chấm điểm" })).not.toBeInTheDocument();
  });

  it("a judge only gets a footer (and 'Chấm điểm') on the matches assigned to them", async () => {
    api.getBracket.mockResolvedValue(
      ok(
        bracket([
          match(1, "Evaluating", { debateSessionId: 701, assignedJudgeUserId: 1 }),
          match(2, "Evaluating", { debateSessionId: 702, assignedJudgeUserId: 7 }),
          match(3, "Ready", { assignedJudgeUserId: 7 }),
        ])
      )
    );
    org.getMatches.mockResolvedValue(ok([]));
    render(
      <MemoryRouter>
        <BracketTab competition={competition} judges={[]} isOwner={false} isJudge onChanged={vi.fn()} />
      </MemoryRouter>
    );
    const mine = within((await screen.findAllByTestId("match-footer-101"))[0]);
    expect(mine.getByRole("link", { name: "Chấm điểm" })).toHaveAttribute("href", "/organizer/competitions/5/matches/101/review");
    expect(mine.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByTestId("match-footer-102")).not.toBeInTheDocument();
    expect(screen.queryByTestId("match-footer-103")).not.toBeInTheDocument();
  });

  it("'Công bố đề' (retry while still Waiting) asks first, then calls the session start and reloads", async () => {
    api.getBracket.mockResolvedValue(ok(bracket([match(2, "Ready", { debateSessionId: 702, scheduledAt: FUTURE })])));
    org.getMatches.mockResolvedValue(ok([{ matchId: 102, competitionId: 5, status: "Ready", debateSessionId: 702, debateSessionStatus: "Waiting", canStart: true, scheduledAt: FUTURE }]));
    vi.mocked(debateApi.startDebateSession).mockResolvedValue(ok({}));
    renderTab();

    const [footer] = await screen.findAllByTestId("match-footer-102");
    fireEvent.click(await within(footer).findByRole("button", { name: "Công bố đề" }));
    const sheet = screen.getByRole("alertdialog");
    expect(sheet).toHaveTextContent("Tất cả thí sinh trận P2 vs C2 đã sẵn sàng nhưng đề chưa được công bố.");
    fireEvent.click(within(sheet).getByRole("button", { name: "Công bố đề" }));
    await waitFor(() => expect(debateApi.startDebateSession).toHaveBeenCalledWith(702));
    expect(await screen.findByText("Đã công bố đề")).toBeInTheDocument();
    await waitFor(() => expect(api.getBracket.mock.calls.length).toBeGreaterThan(2));
  });

  it("a failed reveal keeps the message in the sheet", async () => {
    api.getBracket.mockResolvedValue(ok(bracket([match(2, "Ready", { debateSessionId: 702 })])));
    org.getMatches.mockResolvedValue(ok([{ matchId: 102, competitionId: 5, status: "Ready", debateSessionId: 702, debateSessionStatus: "Waiting", canStart: true }]));
    vi.mocked(debateApi.startDebateSession).mockRejectedValue({ status: 409, message: "Phiên chưa sẵn sàng." });
    renderTab();
    const [footer] = await screen.findAllByTestId("match-footer-102");
    fireEvent.click(await within(footer).findByRole("button", { name: "Công bố đề" }));
    const sheet = screen.getByRole("alertdialog");
    expect(sheet).toHaveTextContent("Công bố đề?");
    fireEvent.click(within(sheet).getByRole("button", { name: "Công bố đề" }));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Phiên chưa sẵn sàng.");
  });
});

describe("scheduling", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends the picked local time as UTC; clearing sends null", async () => {
    org.scheduleMatch.mockResolvedValue(ok({}));
    const onSaved = vi.fn();
    const { unmount } = render(<ScheduleSheet competitionId={5} matchId={101} label="Trận 1" onSaved={onSaved} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Ngày giờ đấu (giờ của bạn)"), { target: { value: "2026-12-01T20:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu lịch" }));
    await waitFor(() => expect(org.scheduleMatch).toHaveBeenCalledWith(5, 101, new Date("2026-12-01T20:00").toISOString()));
    expect(onSaved).toHaveBeenCalledWith("Đã đặt lịch trận");
    unmount();

    render(<ScheduleSheet competitionId={5} matchId={101} label="Trận 1" scheduledAt={FUTURE} onSaved={onSaved} onClose={vi.fn()} />);
    expect(screen.getByLabelText("Ngày giờ đấu (giờ của bạn)")).toHaveValue(toLocalInputValue(FUTURE));
    fireEvent.click(screen.getByRole("button", { name: "Xóa lịch" }));
    await waitFor(() => expect(org.scheduleMatch).toHaveBeenLastCalledWith(5, 101, null));
  });

  it("a 400 (time in the past) stays in the sheet", async () => {
    org.scheduleMatch.mockRejectedValue({ status: 400, message: "Không thể đặt lịch trong quá khứ." });
    render(<ScheduleSheet competitionId={5} matchId={101} label="Trận 1" inProgress onSaved={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText("Trận đang diễn ra")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Ngày giờ đấu (giờ của bạn)"), { target: { value: "2020-01-01T08:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu lịch" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không thể đặt lịch trong quá khứ.");
  });

  it("schedule tab groups by day, puts unscheduled last and lights my match", async () => {
    api.getBracket.mockResolvedValue(
      ok(
        bracket([
          match(1, "Scheduled", { scheduledAt: "2099-12-02T13:00:00Z" }),
          match(2, "Ready", { scheduledAt: FUTURE, pro: person(1, "An") }),
          match(3, "Scheduled", { con: { kind: "TBD", isWinner: false } }),
        ])
      )
    );
    render(<MatchScheduleList competitionId={5} currentUserId={1} />);
    const headings = await screen.findAllByRole("heading", { level: 3 });
    expect(headings.map((h) => h.textContent)).toHaveLength(3);
    expect(headings[2]).toHaveTextContent("Chưa xếp lịch");
    expect(screen.getByTestId("schedule-row-102")).toHaveAttribute("data-mine", "true");
    expect(screen.getByTestId("schedule-row-103")).toHaveTextContent("Chờ người thắng");
    expect(screen.queryByRole("button", { name: /Đặt lịch/ })).not.toBeInTheDocument();
  });
});

describe("player side", () => {
  it("my match: time, countdown, enter the room, press 'Sẵn sàng' there (no organizer start)", () => {
    const soon = new Date(Date.now() + 2 * 3600_000 + 5 * 60_000).toISOString();
    render(
      <MemoryRouter>
        <MyMatchCard
          match={{ matchId: 1, roundNumber: 1, roundName: "Bán kết", side: "PRO", opponentName: "Bình", status: "Ready", outcome: "Pending", debateSessionId: 77, scheduledAt: soon }}
        />
      </MemoryRouter>
    );
    expect(screen.getByText(/^Còn 2 giờ \d+ phút$/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Vào phòng đấu/ })).toHaveAttribute("href", "/debater/debate/77");
    expect(screen.getByText("Bấm “Sẵn sàng” trong phòng để công bố đề")).toBeInTheDocument();
    expect(screen.queryByText(/Ban tổ chức bắt đầu/)).not.toBeInTheDocument();
  });

  it("CompetitionMatchReady and CompetitionMatchScheduled show no toast (they are notifications now)", async () => {
    render(
      <MemoryRouter>
        <CompetitionStartedToast />
      </MemoryRouter>
    );
    act(() => creditHub.emitMatchReady({ competitionId: 5, matchId: 101, debateSessionId: 88 }));
    expect(screen.queryByText(/Phòng đấu đã sẵn sàng/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Vào phòng" })).not.toBeInTheDocument();

    act(() => creditHub.emitMatchScheduled({ competitionId: 5, competitionTitle: "Giải", matchId: 101, roundName: "Bán kết", scheduledAt: FUTURE }));
    expect(screen.queryByText(/Trận Bán kết của bạn/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Xem lịch" })).not.toBeInTheDocument();
  });
});
