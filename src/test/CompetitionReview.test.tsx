import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act, within, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import ReviewTab from "../pages/organizer/Competitions/tabs/ReviewTab";
import OverviewTab from "../pages/organizer/Competitions/tabs/OverviewTab";
import AdminCompetitionReviewDetail from "../pages/admin/CompetitionReviews/AdminCompetitionReviewDetail";
import AdminCompetitionReviews from "../pages/admin/CompetitionReviews/AdminCompetitionReviews";
import competitionApi from "../api/competitionApi";
import adminApi from "../api/adminApi";
import termsApi from "../api/termsApi";
import { creditHub } from "../services/creditHub";
import { validateDocumentFile } from "../utils/competitionReview";
import type { CompetitionReviewResponse, NotificationDto } from "../types";

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ user: { userId: 7, role: "Organizer" }, role: "Organizer", isAuthenticated: true }),
}));
vi.mock("../api/competitionApi", () => ({
  default: {
    getReview: vi.fn(),
    uploadDocument: vi.fn(),
    deleteDocument: vi.fn(),
    downloadDocument: vi.fn(),
    submitReview: vi.fn(),
    withdrawReview: vi.fn(),
    openRegistration: vi.fn(),
    getBracket: vi.fn().mockResolvedValue({ success: true, message: "", data: null }),
  },
}));
vi.mock("../api/adminApi", () => ({
  default: {
    getCompetitionReviews: vi.fn(),
    getCompetitionReview: vi.fn(),
    approveCompetition: vi.fn(),
    rejectCompetition: vi.fn(),
    blockCompetition: vi.fn(),
  },
}));

vi.mock("../api/termsApi", () => ({
  default: {
    getTerms: vi.fn().mockResolvedValue({ success: true, message: "", data: { type: "organizer", version: "2.0", effectiveDate: "2026-01-01", title: "Quy định ban tổ chức", content: "## Điều 1" } }),
    acceptOrganizer: vi.fn().mockResolvedValue({ success: true, message: "" }),
  },
}));

const api = vi.mocked(competitionApi);
const admin = vi.mocked(adminApi);
const ok = <T,>(data: T) => ({ success: true, message: "", data }) as never;

const review = (over: Partial<CompetitionReviewResponse> = {}): CompetitionReviewResponse => ({
  competitionId: 5,
  approvalStatus: "NotSubmitted",
  submittedAt: null,
  expectedReviewBy: null,
  isOverdue: false,
  mayDelayRegistration: false,
  expectedWorkingDays: 3,
  requestNote: null,
  reviewedAt: null,
  reviewedByName: null,
  reviewNote: null,
  canEdit: true,
  canSubmit: true,
  missingDocumentTypes: [],
  documents: [],
  documentTypes: [
    { code: "ORG_LICENSE", label: "Giấy phép tổ chức", required: true },
    { code: "OTHER", label: "Khác", required: false },
  ],
  maxDocumentBytes: 10 * 1024 * 1024,
  maxDocuments: 10,
  ...over,
});

const doc = (id: number) => ({
  documentId: id,
  documentType: "ORG_LICENSE",
  documentTypeLabel: "Giấy phép tổ chức",
  fileName: `giay-phep-${id}.pdf`,
  contentType: "application/pdf",
  sizeBytes: 2048,
  note: null,
  uploadedAt: "2026-12-01T03:00:00Z",
  downloadUrl: `/api/competitions/5/documents/${id}/content`,
});

const competition = (over: Record<string, unknown> = {}) =>
  ({
    competitionId: 5,
    title: "Giải mùa đông",
    createdBy: 7,
    competitionType: "INDIVIDUAL",
    registrationStart: "2030-01-01T00:00:00Z",
    registrationEnd: "2030-01-10T00:00:00Z",
    startDate: "2030-01-15T00:00:00Z",
    status: "Draft",
    isPublic: true,
    createdAt: "2026-12-01T00:00:00Z",
    ...over,
  }) as never;

const renderTab = (r: CompetitionReviewResponse, over: Record<string, unknown> = {}) => {
  api.getReview.mockResolvedValue(ok(r));
  return render(
    <MemoryRouter>
      <ReviewTab competition={competition(over)} onChanged={vi.fn()} />
    </MemoryRouter>
  );
};

describe("ReviewTab: what the organizer sees", () => {
  beforeEach(() => vi.clearAllMocks());

  it("canEdit=false: no upload area and no delete buttons", async () => {
    renderTab(review({ canEdit: false, approvalStatus: "Pending", documents: [doc(1)] }));
    await screen.findByText("giay-phep-1.pdf");
    expect(screen.queryByTestId("review-upload")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Xóa / })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Tải về / })).toBeInTheDocument();
  });

  it("canEdit=true: delete and the upload area show", async () => {
    renderTab(review({ documents: [doc(1)] }));
    expect(await screen.findByRole("button", { name: "Xóa giay-phep-1.pdf" })).toBeInTheDocument();
    expect(screen.getByTestId("review-upload")).toBeInTheDocument();
  });

  it("a full set of files locks the upload area", async () => {
    renderTab(review({ maxDocuments: 1, documents: [doc(1)] }));
    expect(await screen.findByText("Tối đa 1 giấy tờ")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Chọn file" })).not.toBeInTheDocument();
  });

  it("canSubmit=false: Gửi duyệt is disabled, and the missing papers are named", async () => {
    renderTab(review({ canSubmit: false, missingDocumentTypes: ["ORG_LICENSE"] }));
    const send = await screen.findByRole("button", { name: "Gửi duyệt" });
    expect(send).toBeDisabled();
    expect(screen.getByTestId("review-missing")).toHaveTextContent("Giấy phép tổ chức");
  });

  it("Pending: the expected date from the Backend, the warnings, and Rút lại yêu cầu", async () => {
    renderTab(
      review({
        approvalStatus: "Pending",
        canEdit: false,
        canSubmit: false,
        submittedAt: "2026-12-01T03:00:00Z",
        expectedReviewBy: "2026-12-04T03:00:00Z",
        isOverdue: true,
        mayDelayRegistration: true,
      })
    );
    expect(await screen.findByTestId("expected-review-by")).toHaveTextContent("04/12/2026");
    expect(screen.getByTestId("review-status")).toHaveTextContent("3 ngày làm việc");
    expect(screen.getByTestId("review-overdue")).toHaveTextContent("Đã quá hạn dự kiến, admin sẽ xử lý sớm");
    expect(screen.getByTestId("review-may-delay")).toHaveTextContent("đăng ký có thể mở muộn hơn");
    expect(screen.getByRole("button", { name: "Rút lại yêu cầu" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Gửi duyệt" })).not.toBeInTheDocument();
  });

  it("Rejected: the reason and Gửi lại", async () => {
    renderTab(review({ approvalStatus: "Rejected", reviewNote: "Thiếu giấy phép", reviewedByName: "Admin A", reviewedAt: "2026-12-02T03:00:00Z" }));
    expect(await screen.findByTestId("review-rejected")).toHaveTextContent("Thiếu giấy phép");
    expect(screen.getByRole("button", { name: "Gửi lại" })).toBeEnabled();
  });

  it("sending asks first (the papers get locked), needs the terms ticked, records the version, then calls submit-review with the note", async () => {
    api.submitReview.mockResolvedValue(ok(review({ approvalStatus: "Pending" })));
    renderTab(review());
    fireEvent.change(await screen.findByLabelText(/Lời nhắn cho admin/), { target: { value: "Nhờ duyệt sớm" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi duyệt" }));
    const sheet = await screen.findByRole("alertdialog");
    expect(sheet).toHaveTextContent("bị khóa đến khi admin xử lý");
    expect(sheet).toHaveTextContent("3 ngày làm việc");
    expect(api.submitReview).not.toHaveBeenCalled();
    // The terms are shown with the question: the button waits for the tick
    expect(within(sheet).getByRole("button", { name: "Quy định dành cho ban tổ chức" })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Gửi duyệt" })).toBeDisabled();
    fireEvent.click(within(sheet).getByRole("checkbox"));
    await act(async () => {
      fireEvent.click(within(sheet).getByRole("button", { name: "Gửi duyệt" }));
    });
    expect(vi.mocked(termsApi).acceptOrganizer).toHaveBeenCalledWith("2.0");
    expect(api.submitReview).toHaveBeenCalledWith(5, "Nhờ duyệt sớm");
  });

  it("the terms link opens the text in a dialog without sending", async () => {
    renderTab(review());
    fireEvent.click(await screen.findByRole("button", { name: "Gửi duyệt" }));
    const sheet = await screen.findByRole("alertdialog");
    fireEvent.click(within(sheet).getByRole("button", { name: "Quy định dành cho ban tổ chức" }));
    expect(await screen.findByRole("dialog", { name: "Quy định" })).toBeInTheDocument();
    expect(api.submitReview).not.toHaveBeenCalled();
  });

  it("Approved on a draft: Mở đăng ký opens registration", async () => {
    api.openRegistration.mockResolvedValue(ok({}));
    renderTab(review({ approvalStatus: "Approved", canEdit: false, canSubmit: false }));
    fireEvent.click(await screen.findByRole("button", { name: "Mở đăng ký" }));
    const sheet = await screen.findByRole("alertdialog");
    await act(async () => {
      fireEvent.click(within(sheet).getByRole("button", { name: "Mở đăng ký" }));
    });
    expect(api.openRegistration).toHaveBeenCalledWith(5);
  });

  it("the notification of the answer reloads the review, only for this competition", async () => {
    renderTab(review({ approvalStatus: "Pending", canEdit: false }));
    await screen.findByTestId("review-status");
    expect(api.getReview).toHaveBeenCalledTimes(1);
    const n = (competitionId: number): NotificationDto => ({
      notificationId: competitionId,
      type: "COMPETITION_APPROVED",
      title: "x",
      message: "y",
      link: null,
      data: { competitionId },
      isRead: false,
      createdAt: new Date().toISOString(),
      readAt: null,
    });
    act(() => creditHub.emitNotificationCreated(n(99)));
    expect(api.getReview).toHaveBeenCalledTimes(1);
    act(() => creditHub.emitNotificationCreated(n(5)));
    await waitFor(() => expect(api.getReview).toHaveBeenCalledTimes(2));
  });
});

describe("Upload: checked here before anything is sent", () => {
  beforeEach(() => vi.clearAllMocks());

  const pick = async (file: File) => {
    const input = (await screen.findByLabelText("Chọn file giấy tờ")) as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
  };

  it("a .exe is refused on the row of that file; the API is not called", async () => {
    renderTab(review());
    await pick(new File(["x"], "virus.exe", { type: "application/x-msdownload" }));
    expect(screen.getByTestId("review-selected-file")).toHaveTextContent("Chỉ nhận file PDF, DOC, DOCX, PNG, JPG");
    expect(screen.getByRole("button", { name: "Tải lên" })).toBeDisabled();
    expect(api.uploadDocument).not.toHaveBeenCalled();
  });

  it("a file over maxDocumentBytes is refused", async () => {
    renderTab(review({ maxDocumentBytes: 1024 }));
    await pick(new File([new Uint8Array(2048)], "to.pdf", { type: "application/pdf" }));
    expect(screen.getByTestId("review-selected-file")).toHaveTextContent("vượt quá 1 KB");
    expect(screen.getByRole("button", { name: "Tải lên" })).toBeDisabled();
    expect(api.uploadDocument).not.toHaveBeenCalled();
  });

  it("a good file goes with its type and note, then the list reloads", async () => {
    api.uploadDocument.mockResolvedValue(ok(doc(2)));
    renderTab(review({ missingDocumentTypes: ["ORG_LICENSE"] }));
    const file = new File(["%PDF"], "gp.pdf", { type: "application/pdf" });
    await pick(file);
    expect(screen.getByRole("combobox")).toHaveValue("ORG_LICENSE");
    expect(screen.getByRole("option", { name: "Giấy phép tổ chức *" })).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tải lên" }));
    });
    expect(api.uploadDocument).toHaveBeenCalledWith(5, file, "ORG_LICENSE", "", expect.any(Function));
    await waitFor(() => expect(api.getReview).toHaveBeenCalledTimes(2));
  });

  it("the refusal of the Backend (a renamed file) stays on the row of that file", async () => {
    api.uploadDocument.mockRejectedValue({ status: 400, message: "Nội dung file không đúng định dạng đã khai báo." });
    renderTab(review());
    await pick(new File(["x"], "fake.pdf", { type: "application/pdf" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tải lên" }));
    });
    expect(screen.getByTestId("review-selected-file")).toHaveTextContent("Nội dung file không đúng định dạng đã khai báo.");
  });

  it("validateDocumentFile", () => {
    expect(validateDocumentFile({ name: "a.PDF", size: 10 }, 100)).toBeNull();
    expect(validateDocumentFile({ name: "a.jpeg", size: 10 }, 100)).toBeNull();
    expect(validateDocumentFile({ name: "a.exe", size: 10 }, 100)).toMatch(/Chỉ nhận/);
    expect(validateDocumentFile({ name: "noext", size: 10 }, 100)).toMatch(/Chỉ nhận/);
    expect(validateDocumentFile({ name: "a.pdf", size: 101 }, 100)).toMatch(/vượt quá/);
  });
});

describe("OverviewTab: an unapproved competition", () => {
  beforeEach(() => vi.clearAllMocks());

  const renderOverview = (over: Record<string, unknown>) =>
    render(
      <MemoryRouter>
        <OverviewTab competition={competition(over)} isOwner onChanged={vi.fn()} />
      </MemoryRouter>
    );

  it("NotSubmitted: Mở đăng ký cannot be pressed, the banner leads to the review tab", () => {
    renderOverview({ approvalStatus: "NotSubmitted" });
    expect(screen.getByRole("button", { name: "Mở đăng ký" })).toBeDisabled();
    expect(screen.getByTestId("approval-banner")).toHaveTextContent("Giải cần được duyệt trước khi mở đăng ký");
    expect(screen.getByRole("link", { name: "Đến tab Duyệt giải" })).toHaveAttribute("href", "/organizer/competitions/5/review");
  });

  it("Blocked by an admin: Mở đăng ký and Sửa are off, only Hủy giải stays", () => {
    renderOverview({ approvalStatus: "Approved", status: "Draft", isBlocked: true, blockReason: "Vi phạm" });
    expect(screen.getByRole("button", { name: "Mở đăng ký" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Sửa" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Hủy giải" })).toBeEnabled();
  });

  it("Pending: editing is off too", () => {
    renderOverview({ approvalStatus: "Pending" });
    expect(screen.getByRole("button", { name: "Sửa" })).toBeDisabled();
  });

  it("Approved: both work, no banner", () => {
    renderOverview({ approvalStatus: "Approved" });
    expect(screen.getByRole("button", { name: "Mở đăng ký" })).toBeEnabled();
    expect(screen.queryByTestId("approval-banner")).not.toBeInTheDocument();
  });

  it("an older competition with no approvalStatus counts as approved", () => {
    renderOverview({});
    expect(screen.getByRole("button", { name: "Mở đăng ký" })).toBeEnabled();
  });
});

const Where: React.FC = () => {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
};

describe("Admin: the review of one competition", () => {
  beforeEach(() => vi.clearAllMocks());

  const detail = (r: Partial<CompetitionReviewResponse> = {}) =>
    ok({
      competition: competition({ competitionId: 5 }),
      organizer: { fullName: "An Organizer", email: "an@x.vn", phoneNumber: "0901" },
      review: review({ approvalStatus: "Pending", canEdit: false, documents: [doc(1)], ...r }),
    });

  const renderDetail = () =>
    render(
      <MemoryRouter initialEntries={["/admin/competition-reviews/5"]}>
        <Routes>
          <Route path="/admin/competition-reviews/:id" element={<AdminCompetitionReviewDetail />} />
          <Route path="/admin/competition-reviews" element={<Where />} />
        </Routes>
      </MemoryRouter>
    );

  it("Từ chối needs a reason: disabled while empty, then calls reject with it and goes back to the list", async () => {
    admin.getCompetitionReview.mockResolvedValue(detail());
    admin.rejectCompetition.mockResolvedValue(ok({}));
    renderDetail();
    fireEvent.click(await screen.findByRole("button", { name: "Từ chối" }));
    const dialog = await screen.findByRole("dialog", { name: "Từ chối giải này?" });
    const submit = within(dialog).getByRole("button", { name: "Từ chối" });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "   " } });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Thiếu giấy phép" } });
    expect(submit).toBeEnabled();
    await act(async () => {
      fireEvent.click(submit);
    });
    expect(admin.rejectCompetition).toHaveBeenCalledWith("5", "Thiếu giấy phép");
    expect(await screen.findByTestId("where")).toHaveTextContent("/admin/competition-reviews");
  });

  it("Duyệt: the note is optional, and it calls approve", async () => {
    admin.getCompetitionReview.mockResolvedValue(detail());
    admin.approveCompetition.mockResolvedValue(ok({}));
    renderDetail();
    fireEvent.click(await screen.findByRole("button", { name: "Duyệt" }));
    const dialog = await screen.findByRole("dialog", { name: "Duyệt giải này?" });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Duyệt" }));
    });
    expect(admin.approveCompetition).toHaveBeenCalledWith("5", "");
    expect(admin.rejectCompetition).not.toHaveBeenCalled();
  });

  it("409 (already handled): the message shows in the dialog and the page reloads", async () => {
    admin.getCompetitionReview.mockResolvedValue(detail());
    admin.approveCompetition.mockRejectedValue({ status: 409, message: "Giải đã được xử lý." });
    renderDetail();
    fireEvent.click(await screen.findByRole("button", { name: "Duyệt" }));
    const dialog = await screen.findByRole("dialog");
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Duyệt" }));
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Giải đã được xử lý.");
    await waitFor(() => expect(admin.getCompetitionReview).toHaveBeenCalledTimes(2));
  });

  it("an approved, running competition: no Duyệt/Từ chối, but it can be blocked with a reason", async () => {
    admin.getCompetitionReview.mockResolvedValue(detail({ approvalStatus: "Approved" }));
    admin.blockCompetition.mockResolvedValue(ok({}));
    renderDetail();
    await screen.findByText("An Organizer");
    expect(screen.queryByRole("button", { name: "Duyệt" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Từ chối" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Khóa giải" }));
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: "Khóa giải" });
    expect(confirm).toBeDisabled();
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "Vi phạm nội quy" } });
    await act(async () => {
      fireEvent.click(confirm);
    });
    expect(admin.blockCompetition).toHaveBeenCalledWith("5", "Vi phạm nội quy");
    await waitFor(() => expect(admin.getCompetitionReview).toHaveBeenCalledTimes(2));
  });

  it("a refused block shows the message in the dialog", async () => {
    admin.getCompetitionReview.mockResolvedValue(detail({ approvalStatus: "Approved" }));
    admin.blockCompetition.mockRejectedValue({ status: 403, message: "x" });
    renderDetail();
    fireEvent.click(await screen.findByRole("button", { name: "Khóa giải" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByRole("textbox"), { target: { value: "lý do" } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Khóa giải" }));
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Bạn không có quyền");
  });

  it("read-only: the competition is shown, with no way to edit it; a blocked or finished one has no block button", async () => {
    admin.getCompetitionReview.mockResolvedValue(
      ok({
        competition: competition({ status: "Cancelled" }),
        organizer: null,
        review: review({ approvalStatus: "Approved", canEdit: false }),
      })
    );
    renderDetail();
    expect(await screen.findByText(/Quản trị viên chỉ xem thông tin giải/)).toBeInTheDocument();
    expect(screen.getByTestId("competition-status")).toHaveTextContent("Đã hủy");
    expect(screen.queryByRole("button", { name: "Khóa giải" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sửa/ })).not.toBeInTheDocument();
  });
});

describe("Admin: the queue", () => {
  beforeEach(() => vi.clearAllMocks());

  const item = (over: Record<string, unknown> = {}) => ({
    competitionId: 5,
    title: "Giải A",
    competitionType: "INDIVIDUAL",
    status: "Draft",
    approvalStatus: "Pending",
    organizerId: 1,
    organizerName: "An",
    organizerEmail: "an@x.vn",
    submittedAt: "2026-12-01T03:00:00Z",
    expectedReviewBy: "2999-12-04T03:00:00Z",
    isOverdue: false,
    registrationStart: "2030-01-01T00:00:00Z",
    startDate: "2030-01-15T00:00:00Z",
    documentCount: 3,
    reviewedAt: null,
    ...over,
  });

  it("asks for Pending first, marks the overdue one, and a click opens its page", async () => {
    admin.getCompetitionReviews.mockResolvedValue(
      ok({ items: [item({ competitionId: 6, title: "Giải B", isOverdue: true }), item()], totalCount: 2, page: 1, pageSize: 20, pendingCount: 2, overdueCount: 1 })
    );
    render(
      <MemoryRouter initialEntries={["/admin/competition-reviews"]}>
        <Routes>
          <Route path="/admin/competition-reviews" element={<AdminCompetitionReviews />} />
          <Route path="/admin/competition-reviews/:id" element={<Where />} />
        </Routes>
      </MemoryRouter>
    );
    const rows = await screen.findAllByTestId("review-row");
    expect(admin.getCompetitionReviews).toHaveBeenCalledWith(expect.objectContaining({ status: "Pending", page: 1 }));
    expect(within(rows[0]).getByTestId("deadline-overdue")).toHaveTextContent("Quá hạn");
    expect(within(rows[1]).queryByTestId("deadline-overdue")).not.toBeInTheDocument();
    expect(screen.getByText(/1 quá hạn/)).toBeInTheDocument();
    fireEvent.click(rows[1]);
    expect(await screen.findByTestId("where")).toHaveTextContent("/admin/competition-reviews/5");
  });

  it("a tab asks the Backend for its own status", async () => {
    admin.getCompetitionReviews.mockResolvedValue(ok({ items: [], totalCount: 0, page: 1, pageSize: 20, pendingCount: 0, overdueCount: 0 }));
    render(
      <MemoryRouter>
        <AdminCompetitionReviews />
      </MemoryRouter>
    );
    await screen.findByText("Không có giải nào đang chờ duyệt.");
    await act(async () => {
      fireEvent.click(screen.getByRole("tab", { name: "Từ chối" }));
    });
    await waitFor(() => expect(admin.getCompetitionReviews).toHaveBeenLastCalledWith(expect.objectContaining({ status: "Rejected" })));
  });
});
