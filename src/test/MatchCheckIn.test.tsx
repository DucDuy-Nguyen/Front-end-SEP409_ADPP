import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MyMatchCard, { forfeitText } from "../components/competition/common/MyMatchCard";
import BracketTab from "../pages/organizer/Competitions/tabs/BracketTab";
import ForfeitSheet from "../pages/organizer/shared/ForfeitSheet";
import { creditHub } from "../services/creditHub";
import { formatMatchTime } from "../utils/competitionTime";
import competitionApi from "../api/competitionApi";
import organizerApi from "../api/organizerApi";
import type { Bracket, BracketMatch, MyMatch } from "../types";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 1, fullName: "An", role: "Organizer" }, role: "Organizer", isAuthenticated: true }),
}));
vi.mock("../api/competitionApi", () => ({
  default: { getBracket: vi.fn(), getMatchDetail: vi.fn(), checkInMatch: vi.fn(), forfeitMatch: vi.fn() },
}));
vi.mock("../api/organizerApi", () => ({ default: { getMatches: vi.fn(), scheduleMatch: vi.fn(), assignMatchJudge: vi.fn() } }));
vi.mock("../api/debateApi", () => ({ default: { startDebateSession: vi.fn() } }));
vi.mock("../api/topicApi", () => ({ default: { getAll: vi.fn() } }));

const api = vi.mocked(competitionApi);
const org = vi.mocked(organizerApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const inMinutes = (min: number) => new Date(Date.now() + min * 60_000).toISOString();

const myMatch = (checkIn: MyMatch["checkIn"], over: Partial<MyMatch> = {}): MyMatch => ({
  matchId: 101,
  roundNumber: 1,
  roundName: "Tứ kết",
  side: "PRO",
  opponentName: "Bình",
  status: "Ready",
  outcome: "Pending",
  debateSessionId: 900,
  scheduledAt: inMinutes(30),
  checkIn,
  ...over,
});

const renderCard = (m: MyMatch, onChanged = vi.fn()) =>
  render(
    <MemoryRouter>
      <MyMatchCard match={m} competitionId={5} onChanged={onChanged} />
    </MemoryRouter>
  );

describe("player check-in", () => {
  beforeEach(() => vi.clearAllMocks());

  it("before the window opens the button is off and says when it opens", () => {
    const opensAt = inMinutes(20);
    renderCard(myMatch({ proReady: false, conReady: false, opensAt, deadline: inMinutes(45), canCheckIn: false }));
    expect(screen.getByRole("button", { name: "Tôi có mặt" })).toBeDisabled();
    expect(screen.getByText(`Mở check-in lúc ${formatMatchTime(opensAt)}`)).toBeInTheDocument();
  });

  it("inside the window: checks in, then waits for the opponent", async () => {
    api.checkInMatch.mockResolvedValue(ok({}));
    const onChanged = vi.fn();
    renderCard(myMatch({ proReady: false, conReady: false, opensAt: inMinutes(-5), deadline: inMinutes(40), canCheckIn: true }), onChanged);
    const button = screen.getByRole("button", { name: "Tôi có mặt" });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => expect(api.checkInMatch).toHaveBeenCalledWith(5, 101));
    expect(await screen.findByText(/Đã có mặt ✓ · Chờ đối thủ/)).toBeInTheDocument();
    expect(onChanged).toHaveBeenCalled();
  });

  it("both here: the topic comes in the room (no judge start); presence marks for both sides", () => {
    renderCard(myMatch({ proReady: true, conReady: true, myCheckedIn: true, deadline: inMinutes(40) }));
    expect(screen.getByText(/Đã có mặt ✓ · Đề sẽ được công bố trong phòng đấu/)).toBeInTheDocument();
    expect(screen.queryByText(/giám khảo bắt đầu/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Bạn: đã có mặt")).toBeInTheDocument();
    expect(screen.getByLabelText("Bình: đã có mặt")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tôi có mặt" })).not.toBeInTheDocument();
  });

  it("forfeit results read as won or lost by absence", () => {
    expect(forfeitText({ decisionType: "FORFEIT", outcome: "Won" })).toBe("Thắng do đối thủ vắng mặt");
    expect(forfeitText({ decisionType: "FORFEIT", outcome: "Lost" })).toBe("Thua do vắng mặt");
    expect(forfeitText({ decisionType: "AI", outcome: "Won" })).toBeNull();
  });
});

describe("organizer start and forfeit", () => {
  beforeEach(() => vi.clearAllMocks());

  const match: BracketMatch = {
    matchId: 101,
    bracketPosition: 1,
    status: "Ready",
    debateSessionId: 900,
    debateSessionStatus: "Waiting",
    pro: { kind: "Entrant", entrant: { userId: 11, displayName: "An", members: [] }, isWinner: false },
    con: { kind: "Entrant", entrant: { userId: 12, displayName: "Bình", members: [] }, isWinner: false },
  };
  const bracket: Bracket = {
    competitionId: 5,
    isPreview: false,
    competitionType: "INDIVIDUAL",
    competitionStatus: "Ongoing",
    bracketSize: 2,
    entrantCount: 2,
    entrants: [],
    rounds: [{ roundNumber: 1, roundName: "Final", status: "Ongoing", matches: [match] }],
  };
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
  const orgRow = (proReady: boolean, conReady: boolean, extra: Record<string, unknown> = {}) => ({
    matchId: 101,
    competitionId: 5,
    status: "Ready",
    debateSessionId: 900,
    debateSessionStatus: "Waiting",
    canStart: proReady && conReady,
    checkIn: { proReady, conReady, deadline: inMinutes(30) },
    ...extra,
  });

  const renderTab = () =>
    render(
      <MemoryRouter>
        <BracketTab competition={competition} judges={[]} isOwner onChanged={vi.fn()} />
      </MemoryRouter>
    );

  it("no start button: waits for the players (x/y); a check-in event updates the marks and the count at once", async () => {
    api.getBracket.mockResolvedValue(ok(bracket));
    org.getMatches.mockResolvedValueOnce(ok([orgRow(true, false)])).mockResolvedValue(ok([orgRow(true, true)]));
    renderTab();

    const [footer] = await screen.findAllByTestId("match-footer-101");
    const f = within(footer);
    await waitFor(() => expect(f.getByLabelText("Phản đối: chưa có mặt")).toBeInTheDocument());
    expect(f.queryByRole("button", { name: /Bắt đầu/ })).not.toBeInTheDocument();
    expect(f.getByTestId("ready-wait-step")).toHaveTextContent("Đã chuẩn bị — chờ thí sinh sẵn sàng (1/2)");
    expect(f.queryByRole("button", { name: "Công bố đề" })).not.toBeInTheDocument();

    act(() => creditHub.emitMatchCheckIn({ competitionId: 5, matchId: 101, proReady: true, conReady: true, readyUserIds: [11, 12], totalPlayers: 2 }));
    await waitFor(() => expect(f.getByLabelText("Phản đối: đã có mặt")).toBeInTheDocument());
    expect(f.getByTestId("ready-wait-step")).toHaveTextContent("(2/2)");
    // Everyone ready but the session is still Waiting (canStart from the server): the retry appears
    expect(await f.findByRole("button", { name: "Công bố đề" })).toBeInTheDocument();
  });

  it("'Công bố đề' asks first: the topic was not revealed by itself", async () => {
    api.getBracket.mockResolvedValue(ok(bracket));
    org.getMatches.mockResolvedValue(ok([orgRow(true, true)]));
    renderTab();
    const [footer] = await screen.findAllByTestId("match-footer-101");
    fireEvent.click(await within(footer).findByRole("button", { name: "Công bố đề" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("Công bố đề?");
    expect(dialog).toHaveTextContent("đã sẵn sàng nhưng đề chưa được công bố");
  });

  it("both absent past the deadline shows the judge banner and the forfeit menu", async () => {
    api.getBracket.mockResolvedValue(ok(bracket));
    org.getMatches.mockResolvedValue(ok([orgRow(false, false, { canForfeit: true, checkIn: { proReady: false, conReady: false, deadline: inMinutes(-5) } })]));
    renderTab();
    const [footer] = await screen.findAllByTestId("match-footer-101");
    expect(await within(footer).findByText("Cả hai bên vắng mặt – giám khảo quyết định")).toBeInTheDocument();
    expect(within(footer).getByRole("button", { name: "Xử thua…" })).toBeInTheDocument();
  });

  it("forfeit needs a side and a reason, then posts them", async () => {
    api.forfeitMatch.mockResolvedValue(ok({}));
    const onDone = vi.fn();
    render(<ForfeitSheet competitionId={5} matchId={101} proName="An" conName="Bình" onDone={onDone} onClose={vi.fn()} />);
    const submit = screen.getByRole("button", { name: "Xử thua" });
    expect(submit).toBeDisabled();

    fireEvent.click(screen.getByRole("radio", { name: /CON/ }));
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Lý do (bắt buộc)"), { target: { value: "   " } });
    expect(submit).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Lý do (bắt buộc)"), { target: { value: "Không vào phòng sau 10 phút" } });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    await waitFor(() => expect(api.forfeitMatch).toHaveBeenCalledWith(5, 101, { forfeitSide: "CON", reason: "Không vào phòng sau 10 phút" }));
    expect(onDone).toHaveBeenCalledWith("Đã xử thua Bình");
  });
});
