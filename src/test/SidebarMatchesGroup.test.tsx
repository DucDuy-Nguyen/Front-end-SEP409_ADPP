import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Sidebar from "../components/layout/Sidebar";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 1, userCode: "47th5", fullName: "U", email: "u@x.vn", role: "Debater", roles: ["Debater"] },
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

  it("labelled by default: each icon has its name beside it", () => {
    renderAt("/debater/dashboard");
    for (const name of ["Bảng điều khiển", "Chủ đề tranh biện", "Ngân hàng dẫn chứng", "Tranh biện với AI", "Giải đấu & Cuộc thi"]) {
      expect(screen.getByRole("link", { name })).toHaveTextContent(name);
    }
  });

  it("icon-only: the expand button is always there (not only on hover) and expands", () => {
    const onToggle = vi.fn();
    render(
      <MemoryRouter initialEntries={["/debater/dashboard"]}>
        <Sidebar isCollapsed onToggleCollapse={onToggle} />
      </MemoryRouter>
    );
    const expand = screen.getByRole("button", { name: "Mở rộng thanh bên" });
    expect(expand.querySelector("svg")).not.toHaveClass("hidden");
    fireEvent.click(expand);
    expect(onToggle).toHaveBeenCalled();
  });

  it("phone (below lg): the drawer is labelled and closable even if icon-only was chosen on a desktop", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      render(
        <MemoryRouter initialEntries={["/debater/dashboard"]}>
          <Sidebar isOpen isCollapsed onClose={() => {}} onToggleCollapse={() => {}} />
        </MemoryRouter>
      );
      expect(screen.getByRole("button", { name: "Đóng menu" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Chủ đề tranh biện" })).toHaveTextContent("Chủ đề tranh biện");
      expect(screen.queryByRole("button", { name: "Mở rộng thanh bên" })).not.toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });

  it("the user card shows the public ID (upper case), not the numeric userId", () => {
    renderAt("/debater/dashboard");
    expect(screen.getByTestId("user-code")).toHaveTextContent("ID: 47TH5");
  });

  it("icon-only: the ID is in the card's tooltip too", () => {
    render(
      <MemoryRouter initialEntries={["/debater/dashboard"]}>
        <Sidebar isCollapsed onToggleCollapse={() => {}} />
      </MemoryRouter>
    );
    expect(screen.getAllByTestId("user-code")).toHaveLength(1);
    expect(screen.getByTestId("user-code")).toHaveTextContent("ID: 47TH5");
  });

  it("the collapse/expand button of the whole sidebar is still there", () => {
    renderAt("/debater/dashboard");
    expect(screen.getByRole("button", { name: "Thu gọn thanh bên" })).toBeInTheDocument();
  });
});
