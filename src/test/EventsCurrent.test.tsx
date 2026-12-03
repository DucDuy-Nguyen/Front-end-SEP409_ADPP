import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Events from "../pages/debater/Events/Events";
import competitionApi from "../api/competitionApi";

vi.mock("../api/competitionApi", () => ({ default: { getCompetitions: vi.fn() } }));

const api = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;
const item = (id: number, title: string, status: string) => ({
  competitionId: id,
  title,
  competitionType: "INDIVIDUAL",
  status,
  registrationStart: "",
  registrationEnd: "",
  startDate: "",
  isPublic: true,
});

const renderEvents = () =>
  render(
    <MemoryRouter>
      <Events />
    </MemoryRouter>
  );

describe("Events: current competitions only", () => {
  beforeEach(() => vi.clearAllMocks());

  it("the status filter has no 'ended': only 'Tất cả / Sắp diễn ra / Đang diễn ra'", async () => {
    api.getCompetitions.mockResolvedValue(ok([item(1, "Giải sắp mở", "OpenRegistration"), item(2, "Giải đang đấu", "Ongoing")]));
    renderEvents();
    await screen.findByText("Giải sắp mở");
    const group = screen.getByRole("group", { name: "Lọc theo trạng thái" });
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual(["Tất cả", "Sắp diễn ra", "Đang diễn ra"]);
    expect(screen.queryByText("Đã kết thúc")).not.toBeInTheDocument();
  });

  it("one that ended slipping through is not shown", async () => {
    api.getCompetitions.mockResolvedValue(ok([item(1, "Giải sắp mở", "OpenRegistration"), item(3, "Giải đã xong", "Completed")]));
    renderEvents();
    await screen.findByText("Giải sắp mở");
    expect(screen.queryByText("Giải đã xong")).not.toBeInTheDocument();
  });

  it("empty: 'Chưa có giải nào sắp diễn ra.'", async () => {
    api.getCompetitions.mockResolvedValue(ok([]));
    renderEvents();
    expect(await screen.findByText("Chưa có giải nào sắp diễn ra.")).toBeInTheDocument();
  });
});
