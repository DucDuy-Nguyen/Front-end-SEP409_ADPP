import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Debate2v2Lobby from "../pages/debater/Debate2v2/Debate2v2Lobby";
import { SystemDebateSide } from "../types";

const mockNavigate = vi.fn();
const mockCreate2v2Session = vi.fn();
const mockJoin2v2SessionByCode = vi.fn();

const mockUser: {
  id: string;
  fullName: string;
  email: string;
  role: string;
  avatarUrl?: string;
} = {
  id: "42",
  fullName: "Nguyễn Phi Long",
  email: "long@example.com",
  role: "Debater",
  avatarUrl: "https://example.com/avatar.png",
};

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser }),
}));

vi.mock("../api", () => ({
  debateApi: {
    create2v2Session: (...args: unknown[]) => mockCreate2v2Session(...args),
    join2v2SessionByCode: (...args: unknown[]) => mockJoin2v2SessionByCode(...args),
  },
}));

vi.mock("../components/topic/TopicSelectCombobox", () => ({
  default: ({
    onSelect,
  }: {
    selectedTopicId: number | null;
    onSelect: (val: { topicId: number; title: string; motion?: string } | null) => void;
  }) => (
    <button
      type="button"
      data-testid="mock-pick-topic"
      onClick={() =>
        onSelect({
          topicId: 101,
          title: "AI nên thay thế bài kiểm tra truyền thống",
          motion: "THW replace standardized tests with AI assessment",
        })
      }
    >
      Chọn chủ đề mẫu
    </button>
  ),
}));

const renderLobby = () =>
  render(
    <MemoryRouter>
      <Debate2v2Lobby />
    </MemoryRouter>
  );

describe("Debate2v2Lobby — 2v2 Role Selection & Slot Synchronization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser.avatarUrl = "https://example.com/avatar.png";
    mockCreate2v2Session.mockResolvedValue({
      success: true,
      data: { sessionId: 888 },
    });
  });

  it("defaults to PRO 1 with user card in PRO 1 and placeholder P2 in PRO 2", () => {
    renderLobby();

    const pro1Card = screen.getByTestId("slot-card-PRO1");
    const pro2Card = screen.getByTestId("slot-card-PRO2");

    expect(pro1Card).toHaveAttribute("data-occupied", "true");
    expect(within(pro1Card).getByText("Nguyễn Phi Long")).toBeInTheDocument();
    expect(within(pro1Card).getByText("Bạn")).toBeInTheDocument();
    expect(within(pro1Card).getByRole("button", { name: /Đã sẵn sàng/i })).toBeInTheDocument();

    expect(pro2Card).toHaveAttribute("data-occupied", "false");
    expect(within(pro2Card).getByText("P2")).toBeInTheDocument();
    expect(within(pro2Card).getByText("Thành viên PRO 2")).toBeInTheDocument();
    expect(within(pro2Card).getByText("Chờ ghép đội")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "PRO 1" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "PRO 2" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByText("Bạn")).toHaveLength(1);
  });

  it("moves user card to PRO 2 and resets PRO 1 to P1 placeholder when clicking PRO 2", () => {
    renderLobby();

    fireEvent.click(screen.getByRole("button", { name: "PRO 2" }));

    const pro1Card = screen.getByTestId("slot-card-PRO1");
    const pro2Card = screen.getByTestId("slot-card-PRO2");

    expect(pro1Card).toHaveAttribute("data-occupied", "false");
    expect(within(pro1Card).getByText("P1")).toBeInTheDocument();
    expect(within(pro1Card).getByText("Thành viên PRO 1")).toBeInTheDocument();
    expect(within(pro1Card).getByText("Chờ ghép đội")).toBeInTheDocument();

    expect(pro2Card).toHaveAttribute("data-occupied", "true");
    expect(within(pro2Card).getByText("Nguyễn Phi Long")).toBeInTheDocument();
    expect(within(pro2Card).getByText("Bạn")).toBeInTheDocument();
    expect(within(pro2Card).getByText(/PRO 2 · Người phản biện & Củng cố/i)).toBeInTheDocument();
    expect(within(pro2Card).getByRole("button", { name: /Đã sẵn sàng/i })).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "PRO 2" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "PRO 1" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByText("Bạn")).toHaveLength(1);
  });

  it("moves user card back to PRO 1 when clicking PRO 1 again", () => {
    renderLobby();

    fireEvent.click(screen.getByRole("button", { name: "PRO 2" }));
    expect(screen.getByTestId("slot-card-PRO2")).toHaveAttribute("data-occupied", "true");

    fireEvent.click(screen.getByRole("button", { name: "PRO 1" }));

    expect(screen.getByTestId("slot-card-PRO1")).toHaveAttribute("data-occupied", "true");
    expect(screen.getByTestId("slot-card-PRO2")).toHaveAttribute("data-occupied", "false");
    expect(within(screen.getByTestId("slot-card-PRO2")).getByText("P2")).toBeInTheDocument();
    expect(screen.getAllByText("Bạn")).toHaveLength(1);
  });

  it("allows clicking empty slot cards directly across PRO and CON and syncs the side dropdown", () => {
    renderLobby();

    fireEvent.click(screen.getByTestId("slot-card-CON2"));

    const con2Card = screen.getByTestId("slot-card-CON2");
    expect(con2Card).toHaveAttribute("data-occupied", "true");
    expect(within(con2Card).getByText("Nguyễn Phi Long")).toBeInTheDocument();
    expect(screen.getByTestId("slot-card-PRO1")).toHaveAttribute("data-occupied", "false");
    expect(screen.getByRole("button", { name: "CON 2" })).toHaveAttribute("aria-pressed", "true");
    expect((screen.getByLabelText("Phe của bạn") as HTMLSelectElement).value).toBe("CON");
    expect(screen.getAllByText("Bạn")).toHaveLength(1);
  });

  it("syncs dropdown side changes while keeping speaker slot number and toggles ready state cleanly", () => {
    renderLobby();

    fireEvent.click(screen.getByRole("button", { name: "PRO 2" }));
    fireEvent.click(within(screen.getByTestId("slot-card-PRO2")).getByRole("button", { name: /Đã sẵn sàng/i }));
    expect(within(screen.getByTestId("slot-card-PRO2")).getByRole("button", { name: /Chưa sẵn sàng/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Phe của bạn"), { target: { value: "CON" } });

    const con2Card = screen.getByTestId("slot-card-CON2");
    expect(con2Card).toHaveAttribute("data-occupied", "true");
    expect(within(con2Card).getByRole("button", { name: /Chưa sẵn sàng/i })).toBeInTheDocument();
    expect(screen.getByTestId("slot-card-PRO2")).toHaveAttribute("data-occupied", "false");
  });

  it("falls back to user initials when avatar image fails to load", () => {
    renderLobby();

    const img = within(screen.getByTestId("slot-card-PRO1")).getByAltText("Nguyễn Phi Long");
    fireEvent.error(img);

    expect(within(screen.getByTestId("slot-card-PRO1")).queryByAltText("Nguyễn Phi Long")).not.toBeInTheDocument();
    expect(within(screen.getByTestId("slot-card-PRO1")).getByText("NG")).toBeInTheDocument();
  });

  it("submits create2v2Session with correct userSide for PRO 2 and CON 1", async () => {
    renderLobby();

    fireEvent.click(screen.getByTestId("mock-pick-topic"));
    fireEvent.click(screen.getByRole("button", { name: /^Công khai/i }));
    fireEvent.click(screen.getByRole("button", { name: "PRO 2" }));
    fireEvent.click(screen.getByTestId("create-2v2-submit-btn"));

    await waitFor(() => {
      expect(mockCreate2v2Session).toHaveBeenCalledWith(
        expect.objectContaining({
          topicId: 101,
          userSide: SystemDebateSide.PRO,
          turnTimeLimitSeconds: 180,
          isPublic: true,
        })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "CON 1" }));
    fireEvent.click(screen.getByTestId("create-2v2-submit-btn"));

    await waitFor(() => {
      expect(mockCreate2v2Session).toHaveBeenLastCalledWith(
        expect.objectContaining({
          topicId: 101,
          userSide: SystemDebateSide.CON,
          turnTimeLimitSeconds: 180,
          isPublic: true,
        })
      );
    });
  });
});
