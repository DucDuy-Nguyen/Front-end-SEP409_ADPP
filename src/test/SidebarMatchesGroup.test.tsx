import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 1, fullName: "U", email: "u@x.vn", role: "Debater", roles: ["Debater"] },
    role: "Debater",
    isAuthenticated: true,
    loading: false,
  }),
}));
vi.mock("../api/organizerApi", () => ({
  default: { getMyCompetitions: vi.fn().mockResolvedValue({ success: true, message: "", data: [] }) },
}));

const renderAt = (url: string, isCollapsed = false) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Sidebar isCollapsed={isCollapsed} onToggleCollapse={() => {}} />
    </MemoryRouter>
  );

const header = () => screen.getByRole("button", { name: "Thi đấu trực tuyến" });

describe("Sidebar: 'Thi đấu trực tuyến' with its three links", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("the section titles are shown", () => {
    renderAt("/debater/dashboard");
    expect(screen.getByText("LUYỆN TẬP & THI ĐẤU")).toBeInTheDocument();
    expect(screen.getByText("TÀI CHÍNH & CÁ NHÂN")).toBeInTheDocument();
  });

  it("open on one of its pages: the three titles, each to its tab, the open one marked", () => {
    renderAt("/debater/matches?tab=1v1");
    expect(header()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Danh sách các trận đấu" })).toHaveAttribute("href", "/debater/matches?tab=rooms");
    expect(screen.getByRole("link", { name: "Tranh biện 2 vs 2" })).toHaveAttribute("href", "/debater/matches?tab=2v2");
    const oneVsOne = screen.getByRole("link", { name: "Tranh biện 1 vs 1" });
    expect(oneVsOne).toHaveAttribute("href", "/debater/matches?tab=1v1");
    expect(oneVsOne).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tranh biện 2 vs 2" })).not.toHaveAttribute("aria-current");
  });

  it("closed by default elsewhere; the header opens and closes it, and the choice is remembered", () => {
    const { unmount } = renderAt("/debater/dashboard");
    expect(header()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Tranh biện 1 vs 1" })).not.toBeInTheDocument();

    fireEvent.click(header());
    expect(header()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Tranh biện 1 vs 1" })).toBeInTheDocument();
    unmount();

    renderAt("/debater/dashboard");
    expect(header()).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(header());
    expect(screen.queryByRole("link", { name: "Tranh biện 1 vs 1" })).not.toBeInTheDocument();
  });

  it("closed while on one of its pages: the header itself is marked", () => {
    renderAt("/debater/matches?tab=2v2");
    fireEvent.click(header());
    expect(header()).toHaveAttribute("aria-expanded", "false");
    expect(header().className).toContain("text-accent");
  });

  it("icon-only sidebar: one link to the page, no sub-links", () => {
    renderAt("/debater/matches?tab=rooms", true);
    const link = screen.getByRole("link", { name: "Thi đấu trực tuyến" });
    expect(link).toHaveAttribute("href", "/debater/matches");
    expect(link).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("link", { name: "Tranh biện 1 vs 1" })).not.toBeInTheDocument();
  });

  it("aria-controls only while the list exists; a broken saved value is ignored", () => {
    localStorage.setItem("adpp_sidebar_open_groups", "[1,2]");
    renderAt("/debater/dashboard");
    expect(header()).not.toHaveAttribute("aria-controls");
    fireEvent.click(header());
    const id = header().getAttribute("aria-controls");
    expect(id && document.getElementById(id)).toBeTruthy();
  });

  it("the collapse/expand button of the whole sidebar is still there", () => {
    renderAt("/debater/dashboard");
    expect(screen.getByRole("button", { name: "Thu gọn thanh bên" })).toBeInTheDocument();
  });
});
