import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useParams } from "react-router-dom";
import CompetitionBracketView from "../components/competition/bracket/CompetitionBracketView";
import { buildConnectors, matchTop, roundLabel, sortRounds, unitHeight } from "../components/competition/bracket/bracketUtils";
import competitionApi from "../api/competitionApi";
import type { Bracket, BracketMatch, BracketSlot } from "../types";

vi.mock("../api/competitionApi", () => ({
  default: { getBracket: vi.fn(), getMatchDetail: vi.fn(), generateBracket: vi.fn(), startCompetition: vi.fn(), prepareDebate: vi.fn() },
}));

const api = vi.mocked(competitionApi);
const ResultProbe = () => <p data-testid="result-probe">{useParams().matchId}</p>;
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const person = (id: number, name: string, seed?: number) => ({ userId: id, displayName: name, seed, members: [] });
const entrant = (id: number, name: string, extra: Partial<BracketSlot> = {}): BracketSlot => ({
  kind: "Entrant",
  entrant: person(id, name),
  isWinner: false,
  ...extra,
});
const slot = (kind: string, extra: Partial<BracketSlot> = {}): BracketSlot => ({ kind, isWinner: false, ...extra });
const match = (pos: number, pro: BracketSlot, con: BracketSlot, extra: Partial<BracketMatch> = {}): BracketMatch => ({
  matchId: 100 + pos,
  bracketPosition: pos,
  status: "Scheduled",
  pro,
  con,
  ...extra,
});

const bracket = (over: Partial<Bracket> = {}): Bracket => ({
  competitionId: 5,
  isPreview: false,
  competitionType: "INDIVIDUAL",
  competitionStatus: "Ongoing",
  bracketSize: 4,
  entrantCount: 3,
  entrants: [],
  rounds: [
    {
      roundNumber: 1,
      roundName: "Round 1",
      status: "Completed",
      matches: [
        match(1, entrant(1, "An", { isWinner: true, score: 8 }), entrant(2, "Bình", { score: 6 }), { status: "Completed", debateSessionId: 900 }),
        match(2, entrant(3, "Chi"), slot("Bye"), { status: "Bye" }),
      ],
    },
    { roundNumber: 2, roundName: "Final", status: "Ongoing", matches: [match(1, entrant(1, "An"), entrant(3, "Chi"), { status: "Ongoing" })] },
  ],
  ...over,
});

const renderView = (props: Partial<React.ComponentProps<typeof CompetitionBracketView>> = {}) =>
  render(
    <MemoryRouter>
      <CompetitionBracketView competitionId={5} {...props} />
    </MemoryRouter>
  );

describe("bracket layout helpers", () => {
  it("names rounds by their match count", () => {
    const r = (n: number, roundNumber = 1) => ({ roundNumber, matches: Array.from({ length: n }) as BracketMatch[] });
    expect(roundLabel(r(1))).toBe("Chung kết");
    expect(roundLabel(r(2))).toBe("Bán kết");
    expect(roundLabel(r(4))).toBe("Tứ kết");
    expect(roundLabel(r(8, 1))).toBe("Vòng 1");
  });

  it("centres a match between its two sources and connects 2p-1, 2p to p", () => {
    const unit = unitHeight(false);
    const top0 = matchTop(0, 0, unit);
    const top1 = matchTop(0, 1, unit);
    expect(matchTop(1, 0, unit)).toBe((top0 + top1) / 2);
    const conns = buildConnectors(sortRounds(bracket().rounds), unit);
    expect(conns).toHaveLength(2);
    expect(conns.map((c) => c.fromMatch.bracketPosition)).toEqual([1, 2]);
    expect(conns.every((c) => c.toMatch.bracketPosition === 1)).toBe(true);
  });
});

describe("CompetitionBracketView", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows a tree-shaped skeleton while loading", () => {
    api.getBracket.mockReturnValue(new Promise(() => {}) as never);
    renderView();
    expect(screen.getByTestId("bracket-skeleton")).toBeInTheDocument();
    expect(api.getBracket).toHaveBeenCalledWith(5, true);
  });

  it("renders Vietnamese round names, winners, byes and status badges", async () => {
    api.getBracket.mockResolvedValue(ok(bracket()));
    renderView();
    expect((await screen.findAllByRole("heading", { name: "Bán kết" })).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("heading", { name: "Chung kết" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "PRO: An, thắng, 8 điểm" }).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Miễn đấu").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Đi tiếp").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Đang đấu").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Kết thúc").length).toBeGreaterThan(0);
  });

  it("highlights a person's path on hover", async () => {
    api.getBracket.mockResolvedValue(ok(bracket()));
    const { container } = renderView();
    const [an] = await screen.findAllByRole("button", { name: "PRO: An, thắng, 8 điểm" });
    fireEvent.mouseEnter(an);
    const lit = [...container.querySelectorAll("svg path")].filter((p) => p.getAttribute("stroke") === "var(--accent)");
    expect(lit).toHaveLength(1);
    fireEvent.mouseLeave(an);
    expect([...container.querySelectorAll("svg path")].some((p) => p.getAttribute("stroke") === "var(--accent)")).toBe(false);
  });

  it("with resultLink: a Completed match shows both scores and opens its result page; others still open the sheet", async () => {
    api.getBracket.mockResolvedValue(ok(bracket()));
    render(
      <MemoryRouter initialEntries={["/debater/competitions/5"]}>
        <Routes>
          <Route
            path="/debater/competitions/5"
            element={<CompetitionBracketView competitionId={5} resultLink={(m) => `/debater/competitions/5/matches/${m.matchId}/result`} />}
          />
          <Route path="/debater/competitions/5/matches/:matchId/result" element={<ResultProbe />} />
        </Routes>
      </MemoryRouter>
    );
    expect((await screen.findAllByRole("button", { name: "CON: Bình, 6 điểm" })).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole("button", { name: "PRO: An, thắng, 8 điểm" })[0]);
    expect(await screen.findByTestId("result-probe")).toHaveTextContent("101");
    expect(api.getMatchDetail).not.toHaveBeenCalled();
  });

  it("opens a match sheet; a finished match has no AI result link, only its status", async () => {
    api.getBracket.mockResolvedValue(ok(bracket()));
    api.getMatchDetail.mockResolvedValue(ok({ matchId: 101, status: "Completed", debateSessionId: 900, assignedJudgeName: "Thầy Minh" }));
    renderView();
    fireEvent.click((await screen.findAllByRole("button", { name: "PRO: An, thắng, 8 điểm" }))[0]);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(api.getMatchDetail).toHaveBeenCalledWith(5, 101));
    expect(await within(dialog).findByText("Thầy Minh")).toBeInTheDocument();
    expect(within(dialog).queryByRole("link", { name: /Xem trận/ })).not.toBeInTheDocument();
    expect(within(dialog).getByTestId("match-status-badge")).toHaveTextContent("Kết thúc");
  });

  it("preview: banner, draw placeholders, entrants and the two-entrant minimum", async () => {
    api.getBracket.mockResolvedValue(
      ok(
        bracket({
          isPreview: true,
          competitionStatus: "OpenRegistration",
          entrantCount: 1,
          entrants: [person(1, "An")],
          rounds: [{ roundNumber: 1, roundName: "Final", status: "Preview", matches: [match(1, slot("Draw", { seed: 1 }), slot("TBD"), { matchId: 0, status: "Preview" })] }],
        })
      )
    );
    renderView();
    expect((await screen.findByText(/Sơ đồ dự kiến/)).closest("p")).toHaveTextContent("1 người tham gia");
    expect(screen.getByText("Cần ít nhất 2 người để tạo sơ đồ")).toBeInTheDocument();
    expect(screen.getAllByText("Chờ bốc thăm").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Chờ người thắng").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: /Người tham gia/ })).toBeInTheDocument();
    // Preview matches do not open a sheet
    fireEvent.click(screen.getAllByRole("button", { name: /PRO: Chờ bốc thăm/ })[0]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("drawn but not started: draw banner with the start date; no bracket: empty state", async () => {
    api.getBracket.mockResolvedValueOnce(ok(bracket({ competitionStatus: "RegistrationClosed" })));
    const { unmount } = renderView({ startDate: "2026-12-10T02:00:00Z" });
    expect((await screen.findByText(/Đã bốc thăm/)).closest("p")).toHaveTextContent("Dự kiến bắt đầu");
    unmount();

    api.getBracket.mockResolvedValueOnce(ok(bracket({ rounds: [], competitionStatus: "Ongoing" })));
    renderView();
    expect(await screen.findByText("Chưa có sơ đồ thi đấu")).toBeInTheDocument();
  });

  it("lights up the signed-in learner: a 'Bạn' badge, their match and their path, without hovering", async () => {
    api.getBracket.mockResolvedValue(ok(bracket()));
    const { container } = renderView({ currentUserId: 3 });
    expect((await screen.findAllByRole("button", { name: /CON: Miễn đấu/ })).length).toBeGreaterThan(0);
    // Chi (userId 3) plays match 2 of round 1 and the final
    expect(screen.getAllByRole("button", { name: /^PRO: Chi \(bạn\)$/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^CON: Chi \(bạn\)$/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Bạn").length).toBeGreaterThan(0);
    expect(screen.getByText("Vị trí và đường đi của bạn được tô sáng.")).toBeInTheDocument();
    const lit = [...container.querySelectorAll("svg path")].filter((p) => p.getAttribute("stroke") === "var(--accent)");
    expect(lit).toHaveLength(1);
    // Hovering someone else shows their path instead
    fireEvent.mouseEnter(screen.getAllByRole("button", { name: /^CON: Bình/ })[0]);
    expect([...container.querySelectorAll("svg path")].filter((p) => p.getAttribute("stroke") === "var(--accent)")).toHaveLength(0);
  });

  it("a team member sees their team lit; someone not in the bracket sees nothing lit", async () => {
    const teamOf = (id: number, name: string, members: number[]) => ({
      teamId: id,
      displayName: name,
      members: members.map((u) => ({ userId: u, displayName: `U${u}` })),
    });
    api.getBracket.mockResolvedValue(
      ok(
        bracket({
          competitionType: "TEAM",
          rounds: [
            {
              roundNumber: 1,
              roundName: "Final",
              status: "Ready",
              matches: [
                match(
                  1,
                  { kind: "Entrant", entrant: teamOf(1, "Sao Mai", [10, 11]), isWinner: false },
                  { kind: "Entrant", entrant: teamOf(2, "Bình Minh", [20, 21]), isWinner: false },
                  { status: "Ready" }
                ),
              ],
            },
          ],
        })
      )
    );
    const { unmount } = renderView({ currentUserId: 11 });
    expect((await screen.findAllByRole("button", { name: "PRO: Sao Mai (bạn)" })).length).toBeGreaterThan(0);
    unmount();

    renderView({ currentUserId: 99 });
    await screen.findAllByRole("button", { name: "PRO: Sao Mai" });
    expect(screen.queryByText("Bạn")).not.toBeInTheDocument();
    expect(screen.queryByText("Vị trí và đường đi của bạn được tô sáng.")).not.toBeInTheDocument();
  });

  it("shows the champion; errors can be retried", async () => {
    api.getBracket.mockRejectedValueOnce({ message: "Lỗi mạng" }).mockResolvedValueOnce(
      ok(bracket({ competitionStatus: "Completed", champion: person(1, "An") }))
    );
    renderView();
    expect(await screen.findByText("Lỗi mạng")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Thử lại/ }));
    expect((await screen.findAllByTestId("bracket-champion"))[0]).toHaveTextContent("An");
  });
});
