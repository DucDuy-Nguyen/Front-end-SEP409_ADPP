import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Payments from "../pages/debater/Payments/Payments";
import CompetitionFormModal from "../components/competition/management/CompetitionFormModal";
import { CreditProvider } from "../context/CreditContext";
import { useCredit } from "../hooks/useCredit";
import paymentApi from "../api/paymentApi";
import { creditHub } from "../services/creditHub";

vi.mock("../api/paymentApi", () => ({
  default: {
    getServicePackages: vi.fn(),
    purchasePackage: vi.fn(),
    getCustomDebatePassesQuote: vi.fn(),
    createCustomDebatePasses: vi.fn(),
    getMyDebatePasses: vi.fn(),
    getMyOrganizerEntitlements: vi.fn(),
    getMyPackageUsageHistory: vi.fn(),
    getMyPayments: vi.fn().mockResolvedValue({
      success: true,
      message: "OK",
      data: { items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0 },
    }),
    getMyWallet: vi.fn(),
    getMyWalletTransactions: vi.fn(),
    getRewardStatus: vi.fn(),
    claimDailyLoginReward: vi.fn(),
    getPaymentStatusByOrderCode: vi.fn(),
    cancelOrderByOrderCode: vi.fn(),
  },
}));

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { userId: 1, email: "member@test.com", role: "Debater" },
    role: "Debater",
  }),
}));

vi.mock("../services/creditHub", () => {
  const entitlementListeners = new Set<() => void>();
  return {
    creditHub: {
      connect: vi.fn().mockResolvedValue(undefined),
      disconnect: vi.fn().mockResolvedValue(undefined),
      onBalanceUpdated: vi.fn(() => () => {}),
      onTransactionCreated: vi.fn(() => () => {}),
      onEntitlementUpdated: vi.fn((cb: () => void) => {
        entitlementListeners.add(cb);
        return () => entitlementListeners.delete(cb);
      }),
      onReconnect: vi.fn(() => () => {}),
      __emitEntitlementUpdated: () => entitlementListeners.forEach((cb) => cb()),
    },
  };
});

describe("Package Entitlement System (Organizer, SignalR, No Legacy Endpoints)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(paymentApi.getMyWallet).mockResolvedValue({
      success: true,
      message: "OK",
      data: { walletId: 1, balance: 250 },
    });
    vi.mocked(paymentApi.getMyDebatePasses).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        totalRemainingPasses: 15,
        totalGrantedPasses: 20,
        activeEntitlementsCount: 1,
        entitlements: [],
      },
    });
    vi.mocked(paymentApi.getMyOrganizerEntitlements).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        totalRemainingRights: 1,
        remainingByScale: { SMALL: 1, MEDIUM: 0, LARGE: 0 },
        entitlements: [],
      },
    });
  });

  it("renders all 3 Organizer packages with scale limits and keeps Reward Points separate", async () => {
    vi.mocked(paymentApi.getServicePackages).mockImplementation(async (type) => {
      if (type === "ORGANIZER") {
        return {
          success: true,
          message: "OK",
          data: [
            {
              packageId: 10,
              packageCode: "ORGANIZER_SMALL",
              packageName: "Gói Giải Nhỏ",
              packageType: "ORGANIZER",
              priceVnd: 19000,
              currency: "VND",
              grantedUses: 1,
              competitionScale: "SMALL",
              isActive: true,
            },
            {
              packageId: 11,
              packageCode: "ORGANIZER_MEDIUM",
              packageName: "Gói Giải Vừa",
              packageType: "ORGANIZER",
              priceVnd: 49000,
              currency: "VND",
              grantedUses: 1,
              competitionScale: "MEDIUM",
              isActive: true,
            },
            {
              packageId: 12,
              packageCode: "ORGANIZER_LARGE",
              packageName: "Gói Giải Lớn",
              packageType: "ORGANIZER",
              priceVnd: 99000,
              currency: "VND",
              grantedUses: 1,
              competitionScale: "LARGE",
              isActive: true,
            },
          ],
        };
      }
      return { success: true, message: "OK", data: [] };
    });
    vi.mocked(paymentApi.getMyPackageUsageHistory).mockResolvedValue({ success: true, message: "OK", data: [] });
    vi.mocked(paymentApi.getMyWalletTransactions).mockResolvedValue({ success: true, message: "OK", data: [] });
    vi.mocked(paymentApi.getRewardStatus).mockResolvedValue({
      success: true,
      message: "OK",
      data: { canClaimDailyLogin: false, dailyLoginAmount: 10, canClaimFirstLogin: false, firstLoginAmount: 0 },
    });

    render(
      <MemoryRouter initialEntries={["/organizer/payments"]}>
        <CreditProvider>
          <Payments workspace="organizer" />
        </CreditProvider>
      </MemoryRouter>
    );

    expect(await screen.findByTestId("organizer-pkg-ORGANIZER_SMALL")).toBeInTheDocument();
    expect(screen.getByTestId("organizer-pkg-ORGANIZER_MEDIUM")).toBeInTheDocument();
    expect(screen.getByTestId("organizer-pkg-ORGANIZER_LARGE")).toBeInTheDocument();

    expect(screen.getByText(/Tối đa 8 cá nhân hoặc 4 đội/i)).toBeInTheDocument();
    expect(screen.getByText(/Tối đa 16 cá nhân hoặc 8 đội/i)).toBeInTheDocument();
    expect(screen.getByText(/Tối đa 32 cá nhân hoặc 16 đội/i)).toBeInTheDocument();
    expect(screen.queryByTestId("resource-card-reward-points")).not.toBeInTheDocument();
  });

  it("CompetitionFormModal checks scale-specific Organizer entitlement for normal Member and shows Mua gói tổ chức CTA when missing", async () => {
    render(
      <MemoryRouter>
        <CreditProvider>
          <CompetitionFormModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />
        </CreditProvider>
      </MemoryRouter>
    );

    // Default maxParticipants=16 => MEDIUM scale => user has SMALL=1, MEDIUM=0, LARGE=0
    expect(
      await screen.findByText(/Bạn chưa có quyền phù hợp để tạo giải quy mô trung bình\./i)
    ).toBeInTheDocument();
    expect(screen.getByText("Thiếu quyền")).toBeInTheDocument();
    expect(screen.getByText(/1 quyền giải trung bình/i)).toBeInTheDocument();
    expect(screen.getByTestId("owned-small-count")).toHaveTextContent("1");
    expect(screen.getByTestId("owned-medium-count")).toHaveTextContent("0");
    expect(screen.getByTestId("owned-large-count")).toHaveTextContent("0");

    const buyOrgLink = screen.getByRole("link", { name: /Mua gói tổ chức/i });
    expect(buyOrgLink).toHaveAttribute(
      "href",
      "/organizer/payments?highlight=MEDIUM&returnTo=%2Forganizer%2Fcompetitions"
    );
    expect(screen.getByRole("button", { name: /Tạo cuộc thi/i })).toBeDisabled();
  });

  it("CompetitionFormModal separates owned SMALL=0 from eligible LARGE=100 when creating SMALL competition", async () => {
    vi.mocked(paymentApi.getMyOrganizerEntitlements).mockResolvedValueOnce({
      success: true,
      message: "ok",
      data: {
        totalRemainingRights: 100,
        totalGrantedRights: 100,
        totalUsedRights: 0,
        remainingByScale: { SMALL: 0, MEDIUM: 0, LARGE: 100 },
        entitlements: [],
      },
    });

    render(
      <MemoryRouter>
        <CreditProvider>
          <CompetitionFormModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />
        </CreditProvider>
      </MemoryRouter>
    );

    // Switch maxParticipants to 8 => SMALL competition
    const maxParticipantsInput = await screen.findByPlaceholderText(/Ví dụ: 16/i);
    fireEvent.change(maxParticipantsInput, { target: { value: "8" } });

    expect(await screen.findByText("Đủ quyền")).toBeInTheDocument();
    expect(screen.getByTestId("owned-small-count")).toHaveTextContent("0");
    expect(screen.getByTestId("owned-medium-count")).toHaveTextContent("0");
    expect(screen.getByTestId("owned-large-count")).toHaveTextContent("100");
    expect(
      screen.getByText(/Quyền giải lớn được sử dụng cho mọi quy mô\. Chỉ trừ 1 quyền khi quản trị viên duyệt giải\. Thí sinh tham gia miễn phí\./i)
    ).toBeInTheDocument();
    expect(screen.getByText(/1 quyền giải lớn/i)).toBeInTheDocument();
    expect(screen.getByText("Quyền sẽ dùng khi giải được duyệt")).toBeInTheDocument();
    expect(screen.getByText("Quyền giải lớn còn lại sau khi được duyệt:")).toBeInTheDocument();
    expect(screen.getByTestId("expected-remaining-after")).toHaveTextContent("100 → 99");
    expect(screen.queryByText(/Quyền SMALL hiện có/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Mua gói tổ chức/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Tạo cuộc thi/i })).not.toBeDisabled();
  });

  it("CompetitionFormModal prioritizes SMALL over MEDIUM/LARGE when all three scales are owned", async () => {
    vi.mocked(paymentApi.getMyOrganizerEntitlements).mockResolvedValueOnce({
      success: true,
      message: "ok",
      data: {
        totalRemainingRights: 4,
        totalGrantedRights: 4,
        totalUsedRights: 0,
        remainingByScale: { SMALL: 2, MEDIUM: 1, LARGE: 1 },
        entitlements: [],
      },
    });

    render(
      <MemoryRouter>
        <CreditProvider>
          <CompetitionFormModal isOpen={true} onClose={vi.fn()} onSuccess={vi.fn()} />
        </CreditProvider>
      </MemoryRouter>
    );

    const maxParticipantsInput = await screen.findByPlaceholderText(/Ví dụ: 16/i);
    fireEvent.change(maxParticipantsInput, { target: { value: "8" } });

    expect(await screen.findByText("Đủ quyền")).toBeInTheDocument();
    expect(screen.getByText(/1 quyền giải nhỏ/i)).toBeInTheDocument();
    expect(screen.getByTestId("expected-remaining-after")).toHaveTextContent("2 → 1");
  });

  it("refetches Debate Passes and Organizer Entitlements when SignalR EntitlementUpdated fires", async () => {
    const TestReader = () => {
      const { debatePasses } = useCredit();
      return <div data-testid="passes-count">{debatePasses?.totalRemainingPasses ?? 0}</div>;
    };

    render(
      <MemoryRouter>
        <CreditProvider>
          <TestReader />
        </CreditProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId("passes-count")).toHaveTextContent("15");
    });

    vi.mocked(paymentApi.getMyDebatePasses).mockResolvedValueOnce({
      success: true,
      message: "OK",
      data: {
        totalRemainingPasses: 45,
        totalGrantedPasses: 50,
        activeEntitlementsCount: 2,
        entitlements: [],
      },
    });

    (creditHub as unknown as { __emitEntitlementUpdated: () => void }).__emitEntitlementUpdated();

    await waitFor(() => {
      expect(screen.getByTestId("passes-count")).toHaveTextContent("45");
    });
  });

  it("does not expose any legacy Credit top-up methods on paymentApi", () => {
    expect((paymentApi as Record<string, unknown>).createTopUpPayment).toBeUndefined();
    expect((paymentApi as Record<string, unknown>).createCustomTopUp).toBeUndefined();
    expect((paymentApi as Record<string, unknown>).getCustomTopUpQuote).toBeUndefined();
    expect((paymentApi as Record<string, unknown>).getActivePackages).toBeUndefined();
  });
});
