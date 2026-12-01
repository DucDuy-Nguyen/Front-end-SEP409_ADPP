import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import DebaterRoutes from "../routes/DebaterRoutes";

vi.mock("../pages/debater/PublicRooms/PublicDebateRooms", () => ({ default: () => <p>rooms-page</p> }));
vi.mock("../pages/debater/Debate1v1/Debate1v1", () => ({ default: () => <p>1v1-page</p> }));
vi.mock("../pages/debater/Debate2v2/Debate2v2Lobby", () => ({ default: () => <p>2v2-page</p> }));

const Where = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
};

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/debater/*" element={<><DebaterRoutes /><Where /></>} />
      </Routes>
    </MemoryRouter>
  );

describe("Thi đấu trực tuyến: rooms, 1 vs 1 and 2 vs 2 on one page", () => {
  it("opens on 'Danh sách trận' by default, the three tabs in that order", () => {
    renderAt("/debater/matches");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Danh sách trận", "1 vs 1", "2 vs 2"]);
    expect(screen.getByRole("tab", { name: "Danh sách trận" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("rooms-page");
  });

  it("?tab= picks the tab; a click switches it and writes it to the URL; only the open tab is mounted", () => {
    renderAt("/debater/matches?tab=2v2");
    expect(screen.getByText("2v2-page")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "1 vs 1" }));
    expect(screen.getByText("1v1-page")).toBeInTheDocument();
    expect(screen.queryByText("2v2-page")).not.toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/debater/matches?tab=1v1");
  });

  it("an unknown or missing ?tab= falls back to the rooms, and the URL says so", () => {
    renderAt("/debater/matches?tab=abc");
    expect(screen.getByText("rooms-page")).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/debater/matches?tab=rooms");
  });

  it("the tabpanel keeps one id that every tab controls, labelled by the open tab", () => {
    renderAt("/debater/matches?tab=1v1");
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveAttribute("id", "matches-panel");
    expect(panel).toHaveAttribute("aria-labelledby", "matches-tab-1v1");
    screen.getAllByRole("tab").forEach((t) => expect(t).toHaveAttribute("aria-controls", "matches-panel"));
  });

  it("arrow keys move between tabs (wrapping), with roving tabindex", () => {
    renderAt("/debater/matches");
    const rooms = screen.getByRole("tab", { name: "Danh sách trận" });
    fireEvent.keyDown(rooms, { key: "ArrowLeft" });
    const t2v2 = screen.getByRole("tab", { name: "2 vs 2" });
    expect(t2v2).toHaveAttribute("aria-selected", "true");
    expect(t2v2).toHaveFocus();
    expect(t2v2).toHaveAttribute("tabindex", "0");
    expect(rooms).toHaveAttribute("tabindex", "-1");
    fireEvent.keyDown(t2v2, { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Danh sách trận" })).toHaveAttribute("aria-selected", "true");
  });

  it.each([
    ["/debater/debate-1v1", "/debater/matches?tab=1v1", "1v1-page"],
    ["/debater/debate-2v2", "/debater/matches?tab=2v2", "2v2-page"],
    ["/debater/debate-2v2/lobby", "/debater/matches?tab=2v2", "2v2-page"],
    ["/debater/public-rooms", "/debater/matches?tab=rooms", "rooms-page"],
  ])("old link %s goes to %s", (from, to, page) => {
    renderAt(from);
    expect(screen.getByTestId("where")).toHaveTextContent(to);
    expect(screen.getByText(page)).toBeInTheDocument();
  });

  it("an old link keeps its other query params", () => {
    renderAt("/debater/debate-1v1?invite=42");
    expect(screen.getByTestId("where")).toHaveTextContent("/debater/matches?invite=42&tab=1v1");
  });
});
