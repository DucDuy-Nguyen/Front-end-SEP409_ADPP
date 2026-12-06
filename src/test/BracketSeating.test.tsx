import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import BracketTab from "../pages/organizer/Competitions/tabs/BracketTab";
import BracketSeatingBoard from "../pages/organizer/Competitions/tabs/BracketSeatingBoard";
import {
  canSave,
  emptyMatches,
  loadDraft,
  randomSeats,
  saveDraft,
  seatsFromBracket,
  seatsToBody,
  type Seats,
} from "../components/competition/bracket/seating";
import competitionApi from "../api/competitionApi";
import organizerApi from "../api/organizerApi";
import type { Bracket, BracketEntrant } from "../types";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 99, id: 99, fullName: "Organizer Test", role: "Organizer", canJudgeMatches: true },
    role: "Organizer",
    isAuthenticated: true,
  }),
}));
vi.mock("../api/competitionApi", () => ({
  default: {
    getBracket: vi.fn(),
    getMatchDetail: vi.fn(),
    generateBracket: vi.fn(),
    deleteBracket: vi.fn(),
    startCompetition: vi.fn(),
    prepareDebate: vi.fn(),
    openRegistration: vi.fn(),
    closeRegistration: vi.fn(),
  },
}));
vi.mock("../api/organizerApi", () => ({ default: { assignMatchJudge: vi.fn() } }));
vi.mock("../api/topicApi", () => ({ default: { getAll: vi.fn() } }));
// The component reads the signed-in user (an admin sees more); an organizer here
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, id: 7, fullName: "Organizer", role: "Organizer" }, isAuthenticated: true }),
}));

const api = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const person = (id: number, name = `Người ${id}`): BracketEntrant => ({ userId: id, displayName: name, members: [] });
const team = (id: number): BracketEntrant => ({ teamId: id, displayName: `Đội ${id}`, members: [{ userId: 100 + id, displayName: "Đội trưởng" }] });
const people = (n: number) => Array.from({ length: n }, (_, i) => person(i + 1));

const preview = (entrants: BracketEntrant[], size: number, over: Partial<Bracket> = {}): Bracket => ({
  competitionId: 5,
  isPreview: true,
  competitionType: "INDIVIDUAL",
  competitionStatus: "RegistrationClosed",
  bracketSize: size,
  entrantCount: entrants.length,
  entrants,
  rounds: [],
  ...over,
});

const saveButton = () => screen.getByRole("button", { name: /Lưu & tạo trận/ });

describe("seating rules", () => {
  it("sends seats in order, with null for an empty seat and teamId for teams", () => {
    const seats: Seats = [person(1), null, team(7), person(2)];
    expect(seatsToBody(seats)).toEqual({ seats: [{ userId: 1 }, null, { teamId: 7 }, { userId: 2 }] });
  });

  it("random seating never leaves a match with both seats empty", () => {
    let seed = 42;
    const rng = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (const size of [2, 4, 8, 16, 32]) {
      for (let n = size / 2; n <= size; n++) {
        for (let run = 0; run < 20; run++) {
          const seats = randomSeats(people(n), size, rng);
          expect(emptyMatches(seats)).toEqual([]);
          expect(seats.filter(Boolean)).toHaveLength(n);
          expect(canSave(people(n), seats)).toBe(n >= 2);
        }
      }
    }
  });

  it("can save only when everyone is seated and no match is empty", () => {
    const e = people(3);
    expect(canSave(e, [e[0], e[1], null, null])).toBe(false); // one left, match 2 empty
    expect(canSave(e, [e[0], e[1], e[2], null])).toBe(true);
    expect(canSave(people(4), [people(4)[0], people(4)[1], people(4)[2], people(4)[3], null, null, null, null])).toBe(false);
  });

  it("restores a draft only for the same entrant list", () => {
    const e = people(3);
    saveDraft(5, e, [e[2], null, e[0], e[1]]);
    expect(loadDraft(5, [...e].reverse(), 4)?.map((s) => s?.userId ?? null)).toEqual([3, null, 1, 2]);

    saveDraft(5, e, [e[2], null, e[0], e[1]]);
    expect(loadDraft(5, [...e, person(9)], 4)).toBeNull();
    // A stale draft is dropped
    expect(localStorage.getItem("adpp_bracket_draft_5")).toBeNull();

    saveDraft(5, e, [e[2], null, e[0], e[1]]);
    expect(loadDraft(5, e, 8)).toBeNull();
  });

  it("seats of a drawn bracket follow round 1 positions; byes are empty", () => {
    const e = people(3);
    const drawn: Bracket = {
      ...preview(e, 4, { isPreview: false }),
      rounds: [
        {
          roundNumber: 1,
          roundName: "Round 1",
          status: "Scheduled",
          matches: [
            { matchId: 2, bracketPosition: 2, status: "Bye", pro: { kind: "Entrant", entrant: e[2], isWinner: false }, con: { kind: "Bye", isWinner: false } },
            { matchId: 1, bracketPosition: 1, status: "Ready", pro: { kind: "Entrant", entrant: e[1], isWinner: false }, con: { kind: "Entrant", entrant: e[0], isWinner: false } },
          ],
        },
      ],
    };
    expect(seatsFromBracket(drawn).map((s) => s?.userId ?? null)).toEqual([2, 1, 3, null]);
  });
});

describe("BracketSeatingBoard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const renderBoard = (b: Bracket, initialSeats?: Seats, onSaved = vi.fn()) =>
    render(<BracketSeatingBoard competitionId={5} bracket={b} initialSeats={initialSeats} onSaved={onSaved} />);

  it("save is off while someone is unseated, and off when a match has two empty seats", () => {
    const e = people(4);
    const { unmount } = renderBoard(preview(e, 8), [e[0], e[1], e[2], null, null, null, null, null]);
    expect(screen.getByTestId("pool-count")).toHaveTextContent("Còn 1 người chưa xếp");
    expect(saveButton()).toBeDisabled();
    unmount();

    // Everyone seated, but matches 3 and 4 are empty
    renderBoard(preview(e, 8), [e[0], e[1], e[2], e[3], null, null, null, null]);
    expect(saveButton()).toBeDisabled();
    expect(screen.getAllByText("Mỗi trận cần ít nhất 1 người")).toHaveLength(2);
  });

  it("sends the seats in order after confirming, then reports success", async () => {
    const e = people(3);
    api.generateBracket.mockResolvedValue(ok({}));
    const onSaved = vi.fn();
    renderBoard(preview(e, 4), [e[1], null, e[0], e[2]], onSaved);
    expect(screen.getByText("Đi thẳng vào vòng 2")).toBeInTheDocument();

    fireEvent.click(saveButton());
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("Sau khi tạo, các trận sẽ được lập theo sơ đồ này");
    fireEvent.click(within(dialog).getByRole("button", { name: "Tạo trận" }));

    await waitFor(() =>
      expect(api.generateBracket).toHaveBeenCalledWith(5, { seats: [{ userId: 2 }, null, { userId: 1 }, { userId: 3 }] })
    );
    expect(onSaved).toHaveBeenCalledWith("Đã tạo sơ đồ thi đấu");
    expect(localStorage.getItem("adpp_bracket_draft_5")).toBeNull();
  });

  it("shows the API message on the action bar when saving fails", async () => {
    const e = people(2);
    api.generateBracket.mockRejectedValue({ status: 400, message: "Sơ đồ không hợp lệ." });
    renderBoard(preview(e, 2), [e[0], e[1]]);
    fireEvent.click(saveButton());
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Tạo trận" }));
    expect(await screen.findByText("Sơ đồ không hợp lệ.")).toBeInTheDocument();
  });

  it("random fill seats everyone with no empty match; clear all returns them", () => {
    const e = people(5);
    renderBoard(preview(e, 8));
    fireEvent.click(screen.getByRole("button", { name: /Xếp ngẫu nhiên/ }));
    expect(screen.getByTestId("pool-count")).toHaveTextContent("Còn 0 người chưa xếp");
    expect(screen.queryByText("Mỗi trận cần ít nhất 1 người")).not.toBeInTheDocument();
    expect(saveButton()).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: /Xóa hết/ }));
    expect(screen.getByTestId("pool-count")).toHaveTextContent("Còn 5 người chưa xếp");
  });

  it("the × on a seat sends the person back to the list", () => {
    const e = people(2);
    renderBoard(preview(e, 2), [e[0], e[1]]);
    fireEvent.click(screen.getByRole("button", { name: "Bỏ Người 1 khỏi Trận 1 – PRO" }));
    expect(screen.getByTestId("pool-count")).toHaveTextContent("Còn 1 người chưa xếp");
    // Announced for screen readers
    expect(screen.getByText("Đã trả Người 1 về danh sách")).toHaveAttribute("aria-live", "polite");
  });

  it("restores a matching draft and ignores one made for other entrants", () => {
    const e = people(2);
    saveDraft(5, e, [e[1], e[0]]);
    const { unmount } = renderBoard(preview(e, 2));
    expect(within(screen.getByTestId("seat-0")).getByText("Người 2")).toBeInTheDocument();
    unmount();

    saveDraft(5, e, [e[1], e[0]]);
    renderBoard(preview([e[0], person(3)], 2));
    expect(within(screen.getByTestId("seat-0")).getByText("BYE · Miễn đấu")).toBeInTheDocument();
  });
});

describe("organizer BracketTab", () => {
  const competition = {
    competitionId: 5,
    title: "Giải",
    createdBy: 1,
    competitionType: "INDIVIDUAL" as const,
    registrationStart: "",
    // Deadline still ahead: closing now is "early" and asks first
    registrationEnd: "2099-01-01T00:00:00Z",
    startDate: "2026-12-10T02:00:00Z",
    status: "RegistrationClosed",
    isPublic: true,
    createdAt: "",
  };
  const judges = [{ competitionJudgeId: 1, competitionId: 5, userId: 3, fullName: "Thầy Minh", email: "", assignedAt: "" }];
  const e = people(2);
  const drawn: Bracket = {
    ...preview(e, 2, { isPreview: false }),
    rounds: [
      {
        roundNumber: 1,
        roundName: "Final",
        status: "Scheduled",
        matches: [
          {
            matchId: 101,
            bracketPosition: 1,
            status: "Ready",
            pro: { kind: "Entrant", entrant: e[1], isWinner: false },
            con: { kind: "Entrant", entrant: e[0], isWinner: false },
          },
        ],
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const renderTab = (isOwner = true, onChanged = vi.fn()) =>
    render(
      <MemoryRouter>
        <BracketTab competition={competition} judges={judges} isOwner={isOwner} onChanged={onChanged} />
      </MemoryRouter>
    );

  it("Draft: tells the owner to open registration, opens it and reloads", async () => {
    api.getBracket.mockResolvedValue(ok(preview(e, 2, { competitionStatus: "Draft" })));
    api.openRegistration.mockResolvedValue(ok({}));
    const onChanged = vi.fn();
    renderTab(true, onChanged);
    expect(await screen.findByText("Mở đăng ký rồi đóng đăng ký để bắt đầu xếp sơ đồ")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Mở đăng ký/ }));
    await waitFor(() => expect(api.openRegistration).toHaveBeenCalledWith(5));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    // Bracket reloaded: once for the tab and once for the view, then again for each after the reload
    await waitFor(() => expect(api.getBracket.mock.calls.length).toBeGreaterThanOrEqual(3));
  });

  it("OpenRegistration: closes after confirming; an API error shows its message", async () => {
    api.getBracket.mockResolvedValue(ok(preview(e, 2, { competitionStatus: "OpenRegistration" })));
    api.closeRegistration.mockRejectedValue({ status: 409, message: "Chưa hết thời gian đăng ký." });
    renderTab();
    expect(await screen.findByText("Đóng đăng ký để xếp người vào sơ đồ (2 người đã duyệt)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Đóng đăng ký/ }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Đóng đăng ký sớm? Người dùng sẽ không đăng ký thêm được");
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Đóng đăng ký" }));
    await waitFor(() => expect(api.closeRegistration).toHaveBeenCalledWith(5));
    // The error shows inside the open sheet, which stays open
    expect(await within(screen.getByRole("alertdialog")).findByRole("alert")).toHaveTextContent("Chưa hết thời gian đăng ký.");
  });

  it("no hint for a judge, nor once registration is closed", async () => {
    api.getBracket.mockResolvedValue(ok(preview(e, 2, { competitionStatus: "Draft" })));
    const { unmount } = renderTab(false);
    expect(await screen.findByText(/Sơ đồ dự kiến/)).toBeInTheDocument();
    expect(screen.queryByText(/Mở đăng ký rồi đóng đăng ký/)).not.toBeInTheDocument();
    unmount();

    api.getBracket.mockResolvedValue(ok(preview(e, 2)));
    renderTab();
    expect(await screen.findByRole("heading", { name: "Người tham gia chưa xếp" })).toBeInTheDocument();
    expect(screen.queryByText(/Đóng đăng ký để xếp người/)).not.toBeInTheDocument();
  });

  it("owner sees the seating board for a preview; a judge sees the read-only preview", async () => {
    api.getBracket.mockResolvedValue(ok(preview(e, 2)));
    const { unmount } = renderTab();
    expect(await screen.findByRole("heading", { name: "Người tham gia chưa xếp" })).toBeInTheDocument();
    unmount();

    renderTab(false);
    expect(await screen.findByText(/Sơ đồ dự kiến/)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Người tham gia chưa xếp" })).not.toBeInTheDocument();
  });

  it("re-seat deletes the bracket and returns to seating with the old seats", async () => {
    api.getBracket.mockResolvedValueOnce(ok(drawn)).mockResolvedValueOnce(ok(drawn)).mockResolvedValue(ok(preview(e, 2)));
    api.deleteBracket.mockResolvedValue(ok({}));
    renderTab();
    fireEvent.click(await screen.findByRole("button", { name: /Xếp lại sơ đồ/ }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Xếp lại" }));
    await waitFor(() => expect(api.deleteBracket).toHaveBeenCalledWith(5));
    expect(within(await screen.findByTestId("seat-0")).getByText("Người 2")).toBeInTheDocument();
    expect(within(screen.getByTestId("seat-1")).getByText("Người 1")).toBeInTheDocument();
  });

  it("re-seat refused with 409 shows the message; start calls the API", async () => {
    api.getBracket.mockResolvedValue(ok(drawn));
    api.deleteBracket.mockRejectedValue({ status: 409, message: "Đã có trận bắt đầu." });
    api.startCompetition.mockResolvedValue(ok({}));
    renderTab();
    fireEvent.click(await screen.findByRole("button", { name: /Xếp lại sơ đồ/ }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Xếp lại" }));
    const sheet = screen.getByRole("alertdialog");
    expect(await within(sheet).findByRole("alert")).toHaveTextContent("Đã có trận bắt đầu.");
    fireEvent.click(within(sheet).getByRole("button", { name: "Hủy" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Bắt đầu giải/ }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Bắt đầu" }));
    await waitFor(() => expect(api.startCompetition).toHaveBeenCalledWith(5));
  });

  it("judge menu on a drawn match assigns the judge", async () => {
    api.getBracket.mockResolvedValue(ok(drawn));
    vi.mocked(organizerApi.assignMatchJudge).mockResolvedValue(ok({}));
    renderTab();
    const [select] = await screen.findAllByLabelText("Giám khảo trận 1");
    fireEvent.change(select, { target: { value: "3" } });
    await waitFor(() => expect(organizerApi.assignMatchJudge).toHaveBeenCalledWith(5, 101, 3));
    expect(screen.getAllByRole("button", { name: /Chuẩn bị phiên/ }).length).toBeGreaterThan(0);
  });
});

