import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import JudgesTab from "../pages/organizer/Competitions/tabs/JudgesTab";
import {
  MAX_INVITE_ROWS,
  mergeRows,
  newRow,
  parsePastedJudges,
  toInviteBody,
  validateRows,
} from "../pages/organizer/Competitions/tabs/judgeInvite";
import organizerApi from "../api/organizerApi";

vi.mock("../api/organizerApi", () => ({ default: { inviteJudges: vi.fn(), removeJudge: vi.fn() } }));

const org = vi.mocked(organizerApi);

describe("judge invitation helpers", () => {
  it("reads pasted lines: email, 'Name, email', 'Name <email>', tab pairs and several emails on one line", () => {
    expect(
      parsePastedJudges("a@x.vn\nNguyễn Văn A, an@x.vn\nTrần B <b@x.vn>\nLê C\tc@x.vn\nd@x.vn; e@x.vn\nkhông có email")
    ).toEqual([
      { fullName: "", email: "a@x.vn" },
      { fullName: "Nguyễn Văn A", email: "an@x.vn" },
      { fullName: "Trần B", email: "b@x.vn" },
      { fullName: "Lê C", email: "c@x.vn" },
      { fullName: "", email: "d@x.vn" },
      { fullName: "", email: "e@x.vn" },
    ]);
  });

  it("merges into the rows: empty rows replaced, duplicates skipped, never past 50", () => {
    const rows = [newRow("", ""), newRow("An", "an@x.vn")];
    const merged = mergeRows(rows, [{ fullName: "", email: "AN@x.vn" }, { fullName: "B", email: "b@x.vn" }]);
    expect(merged.rows.map((r) => r.email)).toEqual(["an@x.vn", "b@x.vn"]);
    expect(merged.skipped).toBe(0);

    const many = Array.from({ length: 60 }, (_, i) => ({ fullName: "", email: `u${i}@x.vn` }));
    const capped = mergeRows([newRow()], many);
    expect(capped.rows).toHaveLength(MAX_INVITE_ROWS);
    expect(capped.skipped).toBe(10);
  });

  it("validates rows (empty rows ignored) and builds the body without empty names", () => {
    const rows = [newRow("An", "an@x.vn"), newRow("", ""), newRow("B", "sai-email"), newRow("C", ""), newRow("", "AN@x.vn")];
    const errors = validateRows(rows);
    expect(errors[rows[0].key]).toBe("Email bị trùng.");
    expect(errors[rows[1].key]).toBeUndefined();
    expect(errors[rows[2].key]).toBe("Email không hợp lệ.");
    expect(errors[rows[3].key]).toBe("Nhập email.");
    expect(toInviteBody([newRow(" An ", " an@x.vn "), newRow("", "b@x.vn"), newRow("", "")])).toEqual([
      { email: "an@x.vn", fullName: "An" },
      { email: "b@x.vn" },
    ]);
  });
});

describe("JudgesTab: Mời giám khảo", () => {
  beforeEach(() => vi.clearAllMocks());

  const open = () => {
    const onChanged = vi.fn();
    render(<JudgesTab competitionId={5} judges={[]} onChanged={onChanged} />);
    fireEvent.click(screen.getByRole("button", { name: "Mời giám khảo" }));
    return onChanged;
  };

  it("sends the rows with frontendOrigin, shows each outcome, keeps the failed row and reloads the judges", async () => {
    org.inviteJudges.mockResolvedValue({
      success: true,
      message: "",
      data: {
        results: [
          { email: "new@x.vn", outcome: "AccountCreated", fullName: "Người Mới", setupLinkSent: true },
          { email: "old@x.vn", outcome: "Added", fullName: "Người Cũ" },
          { email: "j@x.vn", outcome: "AlreadyJudge" },
          { email: "bad@x.vn", outcome: "Failed", message: "Thiếu họ tên cho email chưa có tài khoản." },
        ],
      },
    } as never);
    const onChanged = open();

    fireEvent.click(screen.getByRole("button", { name: "Dán nhiều email" }));
    fireEvent.change(screen.getByLabelText("Dán danh sách"), {
      target: { value: "Người Mới, new@x.vn\nold@x.vn\nj@x.vn\nbad@x.vn" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Thêm vào danh sách" }));
    expect(screen.getByLabelText("Họ tên dòng 1")).toHaveValue("Người Mới");
    expect(screen.getByLabelText("Email dòng 4")).toHaveValue("bad@x.vn");

    fireEvent.click(screen.getByRole("button", { name: "Gửi 4 lời mời" }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(org.inviteJudges).toHaveBeenCalledWith(5, {
      judges: [{ email: "new@x.vn", fullName: "Người Mới" }, { email: "old@x.vn" }, { email: "j@x.vn" }, { email: "bad@x.vn" }],
      frontendOrigin: window.location.origin,
    });

    expect(screen.getByTestId("invite-result-new@x.vn")).toHaveTextContent("Đã tạo tài khoản và gửi link đặt mật khẩu");
    expect(screen.getByTestId("invite-result-old@x.vn")).toHaveTextContent("Đã thêm");
    expect(screen.getByTestId("invite-result-j@x.vn")).toHaveTextContent("Đã là giám khảo");
    const failed = within(screen.getByTestId("invite-result-bad@x.vn")).getByRole("alert");
    expect(failed).toHaveTextContent("Thiếu họ tên cho email chưa có tài khoản.");
    expect(failed.className).toContain("text-ap-danger");

    // Only the failed row stays in the form, to be fixed
    expect(screen.getByLabelText("Email dòng 1")).toHaveValue("bad@x.vn");
    expect(screen.queryByLabelText("Email dòng 2")).not.toBeInTheDocument();
  });

  it("checks the rows before sending: a bad email is flagged and nothing is sent", () => {
    open();
    fireEvent.change(screen.getByLabelText("Email dòng 1"), { target: { value: "sai-email" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(screen.getByText("Email không hợp lệ.")).toBeInTheDocument();
    expect(org.inviteJudges).not.toHaveBeenCalled();
  });

  it("adds and removes rows, up to 50", () => {
    open();
    const add = screen.getByRole("button", { name: "Thêm dòng" });
    fireEvent.click(add);
    expect(screen.getByLabelText("Email dòng 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Xóa dòng 2" }));
    expect(screen.queryByLabelText("Email dòng 2")).not.toBeInTheDocument();
    for (let i = 0; i < 60; i++) fireEvent.click(add);
    expect(screen.getByText(`${MAX_INVITE_ROWS}/${MAX_INVITE_ROWS} dòng`)).toBeInTheDocument();
    expect(add).toBeDisabled();
  });

  it("a request that fails as a whole shows its message in the form", async () => {
    org.inviteJudges.mockRejectedValue({ status: 400, message: "Tối đa 50 giám khảo mỗi lần mời." });
    open();
    fireEvent.change(screen.getByLabelText("Email dòng 1"), { target: { value: "a@x.vn" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi lời mời" }));
    expect(await screen.findByText("Tối đa 50 giám khảo mỗi lần mời.")).toBeInTheDocument();
  });
});
