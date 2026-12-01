import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Debate1v1 from "../pages/debater/Debate1v1/Debate1v1";
import { UserCodeTag } from "../components/common/UserCode";
import { debateApi } from "../api";
import topicApi from "../api/topicApi";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 10, fullName: "Long", role: "Debater" } }),
}));

vi.mock("../api/topicApi", () => ({ default: { getAll: vi.fn() } }));

vi.mock("../api", () => ({
  debateApi: {
    getReceivedChallenges: vi.fn(),
    getSentChallenges: vi.fn(),
    getUserHistory: vi.fn(),
    createP2pSession: vi.fn(),
    create2v2Session: vi.fn(),
    joinP2pSession: vi.fn(),
    join2v2Session: vi.fn(),
    createChallenge: vi.fn(),
    acceptChallenge: vi.fn(),
    declineChallenge: vi.fn(),
    cancelChallenge: vi.fn(),
    getEvaluation: vi.fn(),
  },
}));

const ok = <T,>(data: T) => ({ success: true, message: "OK", data }) as never;

const topic = {
  topicId: 101,
  title: "Kiểm soát AI",
  description: "Nhà nước cần khung pháp lý cho AI tạo sinh.",
  category: "Công nghệ",
  difficulty: "Hard",
  isActive: true,
  createdAt: "2026-03-01T00:00:00Z",
};

const challenge = (over: Record<string, unknown> = {}) => ({
  challengeId: 1,
  challenger: { userId: 21, userCode: "ab12c", fullName: "Bình", email: "binh@x.vn" },
  challenged: { userId: 10, userCode: "47th5", fullName: "Long", email: "long@x.vn" },
  topic: "Mạng xã hội",
  challengerPreferredSide: 1,
  turnTimeLimitSeconds: 180,
  status: 1,
  createdAt: "2026-11-30T10:00:00Z",
  ...over,
});

const openCreateTab = async () => {
  render(
    <MemoryRouter>
      <Debate1v1 />
    </MemoryRouter>
  );
  fireEvent.click(await screen.findByRole("tab", { name: /Tạo thách đấu mới/ }));
};

const pickTopic = async () => {
  fireEvent.click(await screen.findByTestId("topic-combobox-trigger"));
  fireEvent.click(await screen.findByTestId("topic-option-101"));
};

const send = async () => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Gửi lời mời thách đấu/ }));
  });
};

describe("Challenges use the public ID (userCode)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(debateApi.getReceivedChallenges).mockResolvedValue(ok([]));
    vi.mocked(debateApi.getSentChallenges).mockResolvedValue(ok([]));
    vi.mocked(debateApi.getUserHistory).mockResolvedValue(ok([]));
    vi.mocked(topicApi.getAll).mockResolvedValue(ok({ items: [topic], totalCount: 1 }));
  });

  it("the input is 'ID người dùng (5 ký tự)'; a wrong format is refused inline, nothing is sent", async () => {
    await openCreateTab();
    const input = screen.getByLabelText(/ID người dùng \(5 ký tự\)/);
    await pickTopic();

    fireEvent.change(input, { target: { value: "47t" } });
    await send();
    expect(screen.getByTestId("challenge-target-error")).toHaveTextContent("ID phải gồm đúng 5 ký tự chữ hoặc số.");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(debateApi.createChallenge).not.toHaveBeenCalled();

    // Typing again clears it
    fireEvent.change(input, { target: { value: "47th" } });
    expect(screen.queryByTestId("challenge-target-error")).not.toBeInTheDocument();
  });

  it("sends { challengedUserCode } (lower case), never challengedUserId", async () => {
    vi.mocked(debateApi.createChallenge).mockResolvedValue(ok({}));
    await openCreateTab();
    await pickTopic();
    fireEvent.change(screen.getByLabelText(/ID người dùng \(5 ký tự\)/), { target: { value: "47TH5" } });
    await send();

    await waitFor(() => expect(debateApi.createChallenge).toHaveBeenCalledTimes(1));
    const body = vi.mocked(debateApi.createChallenge).mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(body.challengedUserCode).toBe("47th5");
    expect(body).not.toHaveProperty("challengedUserId");
    expect(body.topicId).toBe(101);
  });

  it("'Không tìm thấy người dùng có ID này.' from the Backend is shown under the input", async () => {
    vi.mocked(debateApi.createChallenge).mockRejectedValue({ success: false, message: "Không tìm thấy người dùng có ID này.", status: 404 });
    await openCreateTab();
    await pickTopic();
    fireEvent.change(screen.getByLabelText(/ID người dùng \(5 ký tự\)/), { target: { value: "zzzzz" } });
    await send();

    expect(await screen.findByTestId("challenge-target-error")).toHaveTextContent("Không tìm thấy người dùng có ID này.");
  });

  it("a challenge card shows the other person's ID next to the name, not the numeric id", async () => {
    vi.mocked(debateApi.getReceivedChallenges).mockResolvedValue(ok([challenge()]));
    render(
      <MemoryRouter>
        <Debate1v1 />
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole("tab", { name: /nhận/i }));
    expect(await screen.findByText("Bình")).toBeInTheDocument();
    const tag = screen.getAllByTestId("user-code").find((t) => t.textContent?.includes("AB12C"));
    expect(tag).toHaveTextContent("ID: AB12C");
    expect(screen.queryByText(/#21\b/)).not.toBeInTheDocument();
  });
});

describe("UserCodeTag copyable", () => {
  it("a small copy button copies 'ID' upper case, says so, and does not click the row around it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const rowClick = vi.fn();
    render(
      <div onClick={rowClick}>
        <UserCodeTag code="47th5" copyable />
      </div>
    );

    const button = screen.getByRole("button", { name: "Sao chép ID 47TH5" });
    expect(button.className).toContain("opacity-0"); // shown on hover / focus
    await act(async () => {
      fireEvent.click(button);
    });

    expect(writeText).toHaveBeenCalledWith("47TH5");
    expect(rowClick).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Đã sao chép ID");
  });

  it("a custom prefix: 'ID 47TH5'", () => {
    render(<UserCodeTag code="47th5" prefix="ID " />);
    expect(screen.getByTestId("user-code")).toHaveTextContent(/^ID 47TH5$/);
  });
});
