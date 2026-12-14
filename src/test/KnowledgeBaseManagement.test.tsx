import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AxiosError, AxiosHeaders } from "axios";
import KnowledgeBaseManagement from "../pages/shared/KnowledgeBase/KnowledgeBaseManagement";
import { knowledgeBaseApi } from "../api";
import { useAuth } from "../hooks/useAuth";
import { ROLES } from "../utils/constants";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    knowledgeBaseApi: {
      getStats: vi.fn(),
      getSources: vi.fn(),
      createSource: vi.fn(),
      deleteSource: vi.fn(),
      getFacts: vi.fn(),
      getReviewers: vi.fn(),
      updateFact: vi.fn(),
      updateFactStatus: vi.fn(),
      batchUpdateFactStatus: vi.fn(),
      deleteFact: vi.fn(),
    },
  };
});

vi.mock("../hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

const mockedApi = vi.mocked(knowledgeBaseApi);
const mockedUseAuth = vi.mocked(useAuth);

const SAMPLE_STATS = {
  total_sources: 5,
  totals: { approved: 24, pending: 6, rejected: 2, total: 32 },
  by_topic: {
    education: { approved: 14, pending: 4, rejected: 1, total: 19 },
    technology: { approved: 10, pending: 2, rejected: 1, total: 13 },
  },
};

const SAMPLE_SOURCES = {
  items: [
    {
      id: "src-1",
      topic: "education",
      source_type: "document",
      title: "Báo cáo UNESCO 2025",
      url: "https://example.org/unesco",
      dataset_ref: null,
      created_at: "2026-11-24T13:45:00+00:00",
      total_facts: 5,
      approved_facts: 3,
      pending_facts: 2,
      rejected_facts: 0,
    },
  ],
  total: 1,
  page: 1,
  page_size: 20,
};

const SAMPLE_FACTS = {
  items: [
    {
      id: "fact-1",
      source_id: "src-1",
      topic: "education",
      content: "Tỷ lệ biết chữ toàn cầu đạt 95% theo báo cáo mới nhất.",
      citation: "UNESCO Global Report 2025",
      published_date: "2025-09-01",
      status: "pending" as const,
      has_embedding: true,
      created_at: "2026-11-24T13:45:00+00:00",
      source_title: "Báo cáo UNESCO 2025",
    },
  ],
  total: 1,
  page: 1,
  page_size: 20,
};

describe("KnowledgeBaseManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedUseAuth.mockReturnValue({
      role: ROLES.ADMIN,
    } as ReturnType<typeof useAuth>);

    mockedApi.getStats.mockResolvedValue({
      success: true,
      message: "Success",
      data: SAMPLE_STATS,
    });
    mockedApi.getSources.mockResolvedValue({
      success: true,
      message: "Success",
      data: SAMPLE_SOURCES,
    });
    mockedApi.getFacts.mockResolvedValue({
      success: true,
      message: "Success",
      data: SAMPLE_FACTS,
    });
    mockedApi.getReviewers.mockResolvedValue({
      success: true,
      message: "Success",
      data: [],
    });
    mockedApi.createSource.mockResolvedValue({
      success: true,
      message: "Created",
      data: { source_id: "src-2", topic: "education", status: "pending", created_facts: 3 },
    });
    mockedApi.batchUpdateFactStatus.mockResolvedValue({
      success: true,
      message: "Updated",
      data: { updated_count: 1, status: "approved" },
    });
  });

  it("renders KPI stats and sources list on initial load", async () => {
    render(<MemoryRouter><KnowledgeBaseManagement /></MemoryRouter>);

    expect(await screen.findByText("Báo cáo UNESCO 2025")).toBeInTheDocument();
    expect(screen.getByText("24")).toBeInTheDocument();
    expect(screen.getByText("32")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
  });

  it("shows 503 banner gracefully without crashing when RAG service is unavailable", async () => {
    const err503 = new AxiosError(
      "Service Unavailable",
      "ERR_BAD_RESPONSE",
      undefined,
      undefined,
      {
        status: 503,
        statusText: "Service Unavailable",
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: { success: false, message: "RAG_ENABLED=false or pgvector unavailable" },
      }
    );
    mockedApi.getStats.mockRejectedValueOnce(err503);
    mockedApi.getSources.mockRejectedValueOnce(err503);

    render(<MemoryRouter><KnowledgeBaseManagement /></MemoryRouter>);

    const banner = await screen.findByTestId("kb-service-banner");
    expect(banner).toHaveTextContent("HTTP 503");
    expect(banner).toHaveTextContent("RAG_ENABLED=false or pgvector unavailable");
  });

  it("allows Admin to create a new source and hides autoApprove for Organizer", async () => {
    const { unmount } = render(<MemoryRouter><KnowledgeBaseManagement /></MemoryRouter>);
    await screen.findByText("Báo cáo UNESCO 2025");

    fireEvent.click(screen.getByRole("button", { name: /Nạp tài liệu mới/i }));
    expect(screen.getByText(/Tự động duyệt ngay/i)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Ví dụ: Báo cáo UNESCO 2025/i), {
      target: { value: "Nghiên cứu AI 2026" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Dán nội dung báo cáo/i), {
      target: { value: "Câu 1. Câu 2. Câu 3." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Nạp nguồn tài liệu/i }));

    await waitFor(() => {
      expect(mockedApi.createSource).toHaveBeenCalledWith(
        expect.objectContaining({
          topic: "education",
          sourceType: "document",
          title: "Nghiên cứu AI 2026",
          rawText: "Câu 1. Câu 2. Câu 3.",
        }),
        expect.any(Function)
      );
    });

    unmount();

    mockedUseAuth.mockReturnValue({
      role: ROLES.ORGANIZER,
      user: {
        userId: 10,
        email: "org2@fpt.edu.vn",
        fullName: "Org Tier 2",
        role: "Organizer",
        roles: ["Organizer"],
        organizerVerificationStatus: "Verified",
        canJudgeMatches: true,
      },
    } as ReturnType<typeof useAuth>);
    const { unmount: unmountTier2 } = render(<MemoryRouter><KnowledgeBaseManagement /></MemoryRouter>);
    await screen.findByText("Báo cáo UNESCO 2025");
    fireEvent.click(screen.getByRole("button", { name: /Nạp tài liệu mới/i }));
    // Auto-approve is the Admin's only (d2f32da): a Tier-2 organizer creates sources without it
    expect(screen.queryByText(/Tự động duyệt ngay/i)).not.toBeInTheDocument();

    unmountTier2();

    mockedUseAuth.mockReturnValue({
      role: ROLES.ORGANIZER,
      user: {
        userId: 11,
        email: "org1@fpt.edu.vn",
        fullName: "Org Unverified",
        role: "Organizer",
        roles: ["Organizer"],
        organizerVerificationStatus: "Unverified",
        canJudgeMatches: false,
      },
    } as ReturnType<typeof useAuth>);
    render(<MemoryRouter><KnowledgeBaseManagement /></MemoryRouter>);
    await screen.findByText("Báo cáo UNESCO 2025");
    expect(screen.getByTestId("kb-tier1-readonly-banner")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Nạp tài liệu mới/i })).not.toBeInTheDocument();
  });

  it("switches to Fact Cards tab with pending default and supports batch approve", async () => {
    render(<MemoryRouter><KnowledgeBaseManagement /></MemoryRouter>);
    await screen.findByText("Báo cáo UNESCO 2025");

    fireEvent.click(screen.getByRole("button", { name: /Kiểm duyệt Dữ kiện/i }));

    expect(
      await screen.findByText("Tỷ lệ biết chữ toàn cầu đạt 95% theo báo cáo mới nhất.")
    ).toBeInTheDocument();
    expect(mockedApi.getFacts).toHaveBeenCalledWith(
      expect.objectContaining({ status: "pending", page: 1, pageSize: 20 })
    );

    fireEvent.click(screen.getByLabelText("Chọn fact fact-1"));
    fireEvent.click(screen.getByRole("button", { name: /Duyệt hàng loạt/i }));

    await waitFor(() => {
      expect(mockedApi.batchUpdateFactStatus).toHaveBeenCalledWith({
        factIds: ["fact-1"],
        status: "approved",
      });
    });
  });

  it("shows 403 Forbidden error banner without fake 0 stats or connection error message", async () => {
    mockedUseAuth.mockReturnValue({
      role: ROLES.ORGANIZER,
      user: { email: "org@fpt.edu.vn", fullName: "Org", role: "Organizer", roles: ["Lecturer"] },
    } as ReturnType<typeof useAuth>);

    const err403 = new AxiosError(
      "Request failed with status code 403",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      {
        status: 403,
        statusText: "Forbidden",
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: undefined,
      }
    );
    mockedApi.getStats.mockRejectedValueOnce(err403);
    mockedApi.getSources.mockRejectedValueOnce(err403);

    render(<MemoryRouter><KnowledgeBaseManagement /></MemoryRouter>);

    const banner = await screen.findByTestId("kb-service-banner");
    expect(banner).toHaveTextContent("Không có quyền truy cập (HTTP 403)");
    expect(banner).not.toHaveTextContent("Không thể kết nối");
    expect(screen.getByRole("button", { name: /Thử lại/i })).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(5);
  });

  it("hides Admin moderation & delete controls when signed in as Organizer", async () => {
    mockedUseAuth.mockReturnValue({
      role: ROLES.ORGANIZER,
      user: { email: "org@fpt.edu.vn", fullName: "Org", role: "Organizer", roles: ["Lecturer"] },
    } as ReturnType<typeof useAuth>);

    render(<MemoryRouter><KnowledgeBaseManagement /></MemoryRouter>);

    expect(await screen.findByText("Báo cáo UNESCO 2025")).toBeInTheDocument();
    expect(screen.queryByLabelText("Xoá nguồn Báo cáo UNESCO 2025")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Kiểm duyệt Dữ kiện/i }));
    expect(
      await screen.findByText("Tỷ lệ biết chữ toàn cầu đạt 95% theo báo cáo mới nhất.")
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Chọn fact fact-1")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Duyệt" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Từ chối" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sửa nhanh" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xoá" })).not.toBeInTheDocument();
  });
});
