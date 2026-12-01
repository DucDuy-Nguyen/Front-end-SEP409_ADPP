import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import TeamInviteSearch from "../components/competition/team/TeamInviteSearch";
import competitionApi from "../api/competitionApi";

vi.mock("../api/competitionApi", () => ({
  default: {
    getInvitationCandidates: vi.fn(),
    getPendingInvitation: vi.fn(),
    sendTeamInvitation: vi.fn(),
    cancelTeamInvitation: vi.fn(),
  },
}));

const api = vi.mocked(competitionApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

/** What the Backend answers for "a": nobody invited yet, every "Mời" open. */
const open = () => [
  { userId: 2, userCode: "47th5", fullName: "Bình Trần", avatarUrl: null, hasPendingRequest: false, canInvite: true },
  { userId: 3, userCode: "k9x2a", fullName: "an Lê", avatarUrl: "https://cdn.example/a.png", hasPendingRequest: false, canInvite: true },
];
/** After Bình was invited: Bình "Đã mời", the others locked. */
const afterInvitingBinh = () => [
  { userId: 2, userCode: "47th5", fullName: "Bình Trần", avatarUrl: null, hasPendingRequest: true, canInvite: false },
  { userId: 3, userCode: "k9x2a", fullName: "an Lê", avatarUrl: null, hasPendingRequest: false, canInvite: false },
];
const pendingBinh = { requestId: 41, userId: 2, userCode: "47th5", userName: "Bình Trần", avatarUrl: null, createdAt: "2026-12-01T03:15:00Z" };

const flush = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

const type = async (text: string, waitMs = 300) => {
  fireEvent.change(screen.getByPlaceholderText("Nhập tên hoặc ID"), { target: { value: text } });
  await act(async () => {
    vi.advanceTimersByTime(waitMs);
  });
  await flush();
};

describe("TeamInviteSearch: the captain invites the teammate", () => {
  const onToast = vi.fn();
  const onChanged = vi.fn();

  const mount = async () => {
    render(<TeamInviteSearch competitionId={5} teamId={9} onToast={onToast} onChanged={onChanged} />);
    await flush();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    api.getPendingInvitation.mockResolvedValue(ok(null));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("the pending invitation", () => {
    it("loaded when the screen opens; none: no card", async () => {
      await mount();
      expect(api.getPendingInvitation).toHaveBeenCalledWith(5, 9);
      expect(screen.queryByTestId("pending-invitation")).not.toBeInTheDocument();
    });

    it("one: the card on top with the avatar letter, the name, 'ID: …' and when it was sent", async () => {
      api.getPendingInvitation.mockResolvedValue(ok(pendingBinh));
      await mount();
      const card = screen.getByRole("region", { name: "Lời mời đang chờ" });
      expect(card).toHaveTextContent("Bình Trần");
      expect(card).toHaveTextContent("ID: 47TH5"); // the public ID, upper case
      expect(card).not.toHaveTextContent("ID: 2");
      expect(card).toHaveTextContent(/Gửi lúc \d{2}\/12\/2026/);
      expect(card).toHaveTextContent("B");
    });

    it("a sent time that is missing or invalid: no 'Gửi lúc'", async () => {
      api.getPendingInvitation.mockResolvedValue(ok({ ...pendingBinh, createdAt: "not a date" }));
      await mount();
      expect(screen.getByTestId("pending-invitation")).toHaveTextContent("ID: 47TH5");
      expect(screen.getByTestId("pending-invitation")).not.toHaveTextContent("Gửi lúc");
    });

    it("a failed reload (success: false) keeps the card: the invitation is still there", async () => {
      api.getPendingInvitation
        .mockResolvedValueOnce(ok(pendingBinh))
        .mockResolvedValue({ success: false, message: "Lỗi tạm thời", data: null } as never);
      api.getInvitationCandidates.mockResolvedValue(ok(afterInvitingBinh()));
      api.cancelTeamInvitation.mockRejectedValue({ success: false, message: "Lỗi mạng", status: 500 });
      await mount();
      fireEvent.click(screen.getByTestId("pending-invitation-cancel"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("pending-invitation-confirm-cancel"));
      });
      await flush();
      expect(onToast).toHaveBeenCalledWith("Lỗi mạng");
      expect(screen.getByTestId("pending-invitation")).toHaveTextContent("Bình Trần");
    });

    it("'Hủy lời mời' asks first; 'Giữ lại' keeps it", async () => {
      api.getPendingInvitation.mockResolvedValue(ok(pendingBinh));
      await mount();
      fireEvent.click(screen.getByTestId("pending-invitation-cancel"));
      expect(screen.getByText("Hủy lời mời gửi tới Bình Trần?")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Giữ lại" }));
      expect(screen.queryByText("Hủy lời mời gửi tới Bình Trần?")).not.toBeInTheDocument();
      expect(api.cancelTeamInvitation).not.toHaveBeenCalled();
    });

    it("confirmed: POST …/invitations/{requestId}/cancel, 'Đã hủy lời mời', the card goes and 'Mời' opens again", async () => {
      api.getPendingInvitation.mockResolvedValueOnce(ok(pendingBinh)).mockResolvedValue(ok(null));
      api.getInvitationCandidates.mockResolvedValueOnce(ok(afterInvitingBinh())).mockResolvedValue(ok(open()));
      api.cancelTeamInvitation.mockResolvedValue(ok({}));
      await mount();
      await type("a");
      expect(screen.getByRole("button", { name: "Mời an Lê" })).toBeDisabled();

      fireEvent.click(screen.getByTestId("pending-invitation-cancel"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("pending-invitation-confirm-cancel"));
      });
      await flush();

      expect(api.cancelTeamInvitation).toHaveBeenCalledWith(5, 9, 41);
      expect(onToast).toHaveBeenCalledWith("Đã hủy lời mời");
      expect(onChanged).toHaveBeenCalled();
      expect(screen.queryByTestId("pending-invitation")).not.toBeInTheDocument();
      expect(api.getInvitationCandidates).toHaveBeenLastCalledWith(5, 9, "a"); // the list again
      expect(screen.getByRole("button", { name: "Mời an Lê" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Mời Bình Trần" })).toBeEnabled();
    });
  });

  describe("search", () => {
    it("nothing typed: the hint, and no search", async () => {
      await mount();
      expect(screen.getByTestId("invite-search-idle")).toHaveTextContent("Tìm đồng đội theo tên hoặc ID");
      await type("   ");
      expect(api.getInvitationCandidates).not.toHaveBeenCalled();
    });

    it("searches 300 ms after the last keystroke, once, with the trimmed text", async () => {
      api.getInvitationCandidates.mockResolvedValue(ok(open()));
      await mount();
      fireEvent.change(screen.getByPlaceholderText("Nhập tên hoặc ID"), { target: { value: "b" } });
      await act(async () => {
        vi.advanceTimersByTime(200);
      });
      fireEvent.change(screen.getByPlaceholderText("Nhập tên hoặc ID"), { target: { value: " bình " } });
      await act(async () => {
        vi.advanceTimersByTime(299);
      });
      expect(api.getInvitationCandidates).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      await flush();
      expect(api.getInvitationCandidates).toHaveBeenCalledTimes(1);
      expect(api.getInvitationCandidates).toHaveBeenCalledWith(5, 9, "bình");
    });

    it("while searching: a 3-row skeleton; no match; an error with the Backend's message", async () => {
      api.getInvitationCandidates.mockReturnValueOnce(new Promise(() => {}) as never);
      await mount();
      await type("bình");
      expect(screen.getByTestId("invite-search-loading").querySelectorAll("li")).toHaveLength(3);

      api.getInvitationCandidates.mockResolvedValueOnce(ok([]));
      await type("zzz");
      expect(screen.getByTestId("invite-search-empty")).toHaveTextContent("Không tìm thấy người phù hợp");

      api.getInvitationCandidates.mockRejectedValueOnce({ success: false, message: "Bạn không phải đội trưởng.", status: 403 });
      await type("x");
      expect(screen.getByTestId("invite-search-error")).toHaveTextContent("Bạn không phải đội trưởng.");
    });

    it("canInvite false: 'Mời' disabled with 'Hủy lời mời hiện tại để mời người khác'; the invited one shows 'Đã mời'", async () => {
      api.getPendingInvitation.mockResolvedValue(ok(pendingBinh));
      api.getInvitationCandidates.mockResolvedValue(ok(afterInvitingBinh()));
      await mount();
      await type("a");

      const an = screen.getByRole("button", { name: "Mời an Lê" });
      expect(an).toBeDisabled();
      expect(an).toHaveAttribute("title", "Hủy lời mời hiện tại để mời người khác");
      expect(an).toHaveAccessibleDescription("Hủy lời mời hiện tại để mời người khác");
      expect(screen.getByTestId("invite-locked-hint")).toHaveTextContent("Hủy lời mời hiện tại để mời người khác");
      const binh = screen.getByRole("button", { name: "Đã mời Bình Trần" });
      expect(binh).toBeDisabled();
      expect(binh).toHaveTextContent("Đã mời");
    });

    it("an older answer arriving after a newer search is ignored", async () => {
      let answerFirst: (v: unknown) => void = () => {};
      api.getInvitationCandidates
        .mockReturnValueOnce(new Promise((resolve) => (answerFirst = resolve)) as never)
        .mockResolvedValueOnce(ok([open()[1]]));
      await mount();
      await type("b");
      await type("an");
      await act(async () => {
        answerFirst(ok(open()));
      });
      expect(screen.queryByTestId("invite-candidate-2")).not.toBeInTheDocument();
      expect(screen.getByTestId("invite-candidate-3")).toBeInTheDocument();
    });
  });

  describe("inviting", () => {
    it("'Mời' is off at once (a double click sends one invitation); then 'Đã gửi lời mời tới …', pending and list reloaded, others locked", async () => {
      let finish: (v: unknown) => void = () => {};
      api.sendTeamInvitation.mockReturnValue(new Promise((resolve) => (finish = resolve)) as never);
      api.getInvitationCandidates.mockResolvedValueOnce(ok(open())).mockResolvedValue(ok(afterInvitingBinh()));
      api.getPendingInvitation.mockResolvedValueOnce(ok(null)).mockResolvedValue(ok(pendingBinh));
      await mount();
      await type("a");

      const binh = screen.getByRole("button", { name: "Mời Bình Trần" });
      fireEvent.click(binh);
      fireEvent.click(binh);
      expect(binh).toBeDisabled();
      expect(screen.getByRole("button", { name: "Mời an Lê" })).toBeDisabled();
      expect(api.sendTeamInvitation).toHaveBeenCalledTimes(1);
      // Sent by the public ID, never the numeric userId
      expect(api.sendTeamInvitation).toHaveBeenCalledWith(5, 9, { userCode: "47th5" });

      await act(async () => {
        finish(ok({}));
      });
      await flush();

      expect(onToast).toHaveBeenCalledWith("Đã gửi lời mời tới Bình Trần");
      expect(onChanged).toHaveBeenCalled();
      expect(screen.getByTestId("pending-invitation")).toHaveTextContent("Bình Trần");
      expect(screen.getByRole("button", { name: "Đã mời Bình Trần" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Mời an Lê" })).toBeDisabled();
    });

    it("409: the Backend's message in a toast, and the pending invitation reloaded", async () => {
      api.getInvitationCandidates.mockResolvedValue(ok(open()));
      api.sendTeamInvitation.mockRejectedValue({ success: false, message: "Đội đã có lời mời đang chờ.", status: 409 });
      api.getPendingInvitation.mockResolvedValueOnce(ok(null)).mockResolvedValue(ok({ ...pendingBinh, userId: 7, userName: "Dũng" }));
      await mount();
      await type("a");

      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Mời an Lê" }));
      });
      await flush();

      expect(onToast).toHaveBeenCalledWith("Đội đã có lời mời đang chờ.");
      expect(api.getPendingInvitation).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("pending-invitation")).toHaveTextContent("Dũng");
      // A pending invitation locks every "Mời", whatever the list said before
      expect(screen.getByRole("button", { name: "Mời an Lê" })).toBeDisabled();
    });
  });
});
