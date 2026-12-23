import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  formatPackageUsageItem,
  formatPaymentStatus,
  formatWalletTransaction,
} from "../utils/transactionFormatter";
import DashboardHeader from "../components/layout/DashboardHeader";
import AccountResourceOverview from "../components/payment/AccountResourceOverview";
import Payments from "../pages/debater/Payments/Payments";
import { CreditContext, CreditContextType, CreditProvider } from "../context/CreditContext";
import paymentApi from "../api/paymentApi";

vi.mock("../hooks/useTheme", () => ({
  useTheme: () => ({ resolvedTheme: "light", toggleTheme: vi.fn() }),
}));

const mockAuthState = {
  user: { userId: 4, fullName: "Tester", email: "tester@adpp.vn", role: "Debater", roles: ["Member"] as string[] },
  isAuthenticated: true,
  logout: vi.fn(),
};

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("../components/layout/UserAvatarDropdown", () => ({
  default: () => <div data-testid="user-avatar-mock" />,
}));

vi.mock("../api/paymentApi", () => ({
  default: {
    getServicePackages: vi.fn(),
    purchasePackage: vi.fn(),
    getCustomDebatePassesQuote: vi.fn(),
    createCustomDebatePasses: vi.fn(),
    getMyDebatePasses: vi.fn(),
    getMyOrganizerEntitlements: vi.fn(),
    getMyPackageUsageHistory: vi.fn(),
    getMyPayments: vi.fn(),
    getPaymentStatusByOrderCode: vi.fn(),
    cancelOrderByOrderCode: vi.fn(),
    getMyWallet: vi.fn(),
    getMyWalletTransactions: vi.fn(),
    getRewardStatus: vi.fn(),
    claimDailyLoginReward: vi.fn(),
  },
}));

const createMockCreditContext = (overrides?: Partial<CreditContextType>): CreditContextType => ({
  balance: 195,
  walletId: 4,
  debatePasses: {
    totalRemainingPasses: 14,
    totalGrantedPasses: 20,
    totalUsedPasses: 6,
    totalPurchasedPasses: 15,
    totalAdminGrantedPasses: 5,
    expiringSoonPasses: 0,
    activeEntitlementsCount: 1,
    entitlements: [
      {
        entitlementId: 10,
        packageCode: "DEBATER_STANDARD",
        packageName: "Gói Debater Tiêu Chuẩn",
        paymentId: 100,
        grantSource: "PAYOS",
        entitlementType: "DEBATE_PASS",
        grantedUses: 20,
        remainingUses: 14,
        purchasedAt: "2026-11-20T10:00:00Z",
        expiresAt: null,
      },
    ],
  },
  organizerEntitlements: {
    totalRemainingRights: 2,
    totalGrantedRights: 3,
    totalUsedRights: 1,
    remainingByScale: { SMALL: 1, MEDIUM: 1, LARGE: 0 },
    entitlements: [],
  },
  loading: false,
  walletLoading: false,
  walletError: null,
  passesLoading: false,
  passesError: null,
  organizerLoading: false,
  organizerError: null,
  latestTransaction: null,
  refreshBalance: vi.fn().mockResolvedValue(195),
  refreshEntitlements: vi.fn().mockResolvedValue(undefined),
  setBalance: vi.fn(),
  ...overrides,
});

describe("transactionFormatter — root cause fixes for LỖI 3 & LỖI 5", () => {
  it("formats Debit AI_HINT with positive DB amount as -5 điểm and strips technical IDs", () => {
    const res = formatWalletTransaction({
      walletTransactionId: 1,
      transactionType: "Debit",
      sourceType: "AiUsage",
      amount: 5,
      balanceBefore: 200,
      balanceAfter: 195,
      referenceType: "AIHint",
      referenceId: 114,
      description: "AI Hint (AI_HINT) user #4 session #114 [HintReq:req-xyz-123]",
      createdAt: "2026-11-28T10:00:00Z",
    });

    expect(res.isPositive).toBe(false);
    expect(res.signedAmount).toBe(-5);
    expect(res.displayDelta).toBe("-5");
    expect(res.unitLabel).toBe("điểm");
    expect(res.isLegacyCredit).toBe(false);
    expect(res.title).toBe("Sử dụng gợi ý AI");
    expect(res.subtitle).toBe("Phiên tranh biện #114");
    expect(res.title).not.toContain("HintReq");
    expect(res.title).not.toContain("user #4");
  });

  it("formats legacy AI_PRACTICE_MATCH Debit (150) as -150 credit with legacy flag", () => {
    const res = formatWalletTransaction({
      walletTransactionId: 2,
      transactionType: "Debit",
      sourceType: "AiUsage",
      amount: 150,
      balanceBefore: 500,
      balanceAfter: 350,
      referenceType: "DebateSession",
      referenceId: 117,
      description: "Start AI Practice debate session #117 (AI_PRACTICE_MATCH) user #4",
      createdAt: "2026-11-27T10:00:00Z",
    });

    expect(res.isPositive).toBe(false);
    expect(res.signedAmount).toBe(-150);
    expect(res.displayDelta).toBe("-150");
    expect(res.unitLabel).toBe("credit");
    expect(res.isLegacyCredit).toBe(true);
    expect(res.title).toBe("Luyện tập tranh biện với AI (Credit cũ)");
    expect(res.subtitle).toBe("Phiên tranh biện #117");
  });

  it("formats Credit DAILY_LOGIN as +20 điểm", () => {
    const res = formatWalletTransaction({
      walletTransactionId: 3,
      transactionType: "Credit",
      sourceType: "Reward",
      amount: 20,
      balanceBefore: 175,
      balanceAfter: 195,
      referenceType: "RewardClaim",
      referenceId: 9,
      description: "DAILY_LOGIN reward",
      createdAt: "2026-11-28T08:00:00Z",
    });

    expect(res.isPositive).toBe(true);
    expect(res.displayDelta).toBe("+20");
    expect(res.unitLabel).toBe("điểm");
  });

  it("formats PackageUsageHistoryItemDto for AI_DEBATE_PASS and CREATE_COMPETITION", () => {
    const debateUsage = formatPackageUsageItem({
      usageId: 11,
      entitlementId: 10,
      packageName: "Gói Debater Tiêu Chuẩn",
      usageType: "AI_DEBATE_PASS",
      referenceType: "DebateSession",
      referenceId: 205,
      status: "CONSUMED",
      createdAt: "2026-11-28T11:00:00Z",
    });
    expect(debateUsage.title).toBe("Luyện tập tranh biện với AI");
    expect(debateUsage.deltaText).toBe("-1 lượt");

    const compRefund = formatPackageUsageItem({
      usageId: 12,
      entitlementId: 15,
      packageName: "Gói Organizer Small",
      usageType: "CREATE_COMPETITION",
      referenceType: "Competition",
      referenceId: 44,
      status: "REFUNDED",
      createdAt: "2026-11-28T11:30:00Z",
    });
    expect(compRefund.title).toBe("Hoàn quyền tổ chức cuộc thi");
    expect(compRefund.deltaText).toBe("+1 quyền");

    const p2pUsage = formatPackageUsageItem({
      usageId: 13,
      entitlementId: 10,
      packageName: "Lượt Tranh biện P2P",
      usageType: "P2P_DEBATE_PASS",
      referenceType: "DebateSession",
      referenceId: 489,
      status: "CONSUMED",
      createdAt: "2026-12-23T15:42:34Z",
    });
    expect(p2pUsage.title).toBe("Tranh biện P2P");
    expect(p2pUsage.resourceLabel).toBe("Lượt Tranh biện P2P");
    expect(p2pUsage.deltaText).toBe("-1 lượt");

    const p2pRefund = formatPackageUsageItem({
      usageId: 14,
      entitlementId: 10,
      packageName: "Lượt Tranh biện P2P",
      usageType: "P2P_DEBATE_PASS",
      referenceType: "DebateSession",
      referenceId: 490,
      status: "REFUNDED",
      createdAt: "2026-12-23T15:45:00Z",
    });
    expect(p2pRefund.title).toBe("Hoàn lượt tranh biện P2P");
    expect(p2pRefund.deltaText).toBe("+1 lượt");
  });

  it("maps payment statuses to Vietnamese labels", () => {
    expect(formatPaymentStatus("Paid").label).toBe("Thành công");
    expect(formatPaymentStatus("Pending").label).toBe("Chờ thanh toán");
    expect(formatPaymentStatus("Cancelled").label).toBe("Đã hủy");
    expect(formatPaymentStatus("Failed").label).toBe("Thất bại");
    expect(formatPaymentStatus("Expired").label).toBe("Hết hạn");
    expect(formatPaymentStatus("Refunded").label).toBe("Đã hoàn tiền");
  });
});

describe("Header & AccountResourceOverview synchronization", () => {
  it("displays AI Debate passes and reward points in Debater Header and Popover (no Organizer rights mixed)", () => {
    const ctx = createMockCreditContext();
    render(
      <MemoryRouter initialEntries={["/debater/dashboard"]}>
        <CreditContext.Provider value={ctx}>
          <DashboardHeader />
        </CreditContext.Provider>
      </MemoryRouter>
    );

    const trigger = screen.getByTestId("header-resource-trigger");
    expect(trigger).toHaveTextContent("14 lượt");
    expect(trigger).toHaveTextContent("195 điểm");
    expect(trigger).not.toHaveTextContent("2 quyền");

    fireEvent.click(trigger);
    const popover = screen.getByTestId("header-resource-popover");
    expect(popover).toHaveTextContent("Gói Debater Tiêu Chuẩn");
    expect(popover).toHaveTextContent("Đã mua: 15");
    expect(popover).toHaveTextContent("Đã sử dụng: 6");
    expect(popover).toHaveTextContent("195 điểm khả dụng");
    expect(popover).toHaveTextContent("200 điểm = 1 lượt AI");
    expect(popover).not.toHaveTextContent("Nhỏ: 1");
  });

  it("displays Organizer rights in Organizer Header and Popover", () => {
    mockAuthState.user = {
      userId: 4,
      fullName: "Tester",
      email: "tester@adpp.vn",
      role: "Organizer",
      roles: ["Lecturer"],
    };
    const ctx = createMockCreditContext();
    render(
      <MemoryRouter initialEntries={["/organizer/dashboard"]}>
        <CreditContext.Provider value={ctx}>
          <DashboardHeader />
        </CreditContext.Provider>
      </MemoryRouter>
    );

    const trigger = screen.getByTestId("header-resource-trigger");
    expect(trigger).toHaveTextContent("2 quyền");
    expect(trigger).not.toHaveTextContent("14 lượt");

    fireEvent.click(trigger);
    const popover = screen.getByTestId("header-resource-popover");
    expect(popover).toHaveTextContent("Nhỏ: 1");
    expect(popover).toHaveTextContent("Trung bình: 1");
    mockAuthState.user = {
      userId: 4,
      fullName: "Tester",
      email: "tester@adpp.vn",
      role: "Debater",
      roles: ["Member"],
    };
  });

  it("shows loading placeholder instead of 0 while initial balance is loading", () => {
    const ctx = createMockCreditContext({
      balance: null,
      debatePasses: null,
      organizerEntitlements: null,
      loading: true,
      walletLoading: true,
      passesLoading: true,
      organizerLoading: true,
    });
    render(
      <MemoryRouter>
        <CreditContext.Provider value={ctx}>
          <DashboardHeader />
        </CreditContext.Provider>
      </MemoryRouter>
    );

    const trigger = screen.getByTestId("header-resource-trigger");
    expect(screen.getByLabelText("Đang tải lượt AI")).toBeInTheDocument();
    expect(trigger).not.toHaveTextContent("0 lượt");
    expect(trigger).not.toHaveTextContent("...");
  });

  it("shows error state with retry instead of '...' when AI Debate API fails", () => {
    const refreshEntitlements = vi.fn().mockResolvedValue(undefined);
    const ctx = createMockCreditContext({
      debatePasses: null,
      passesLoading: false,
      passesError: "Không tải được lượt AI Debate.",
      refreshEntitlements,
    });
    render(
      <MemoryRouter>
        <CreditContext.Provider value={ctx}>
          <DashboardHeader />
        </CreditContext.Provider>
      </MemoryRouter>
    );

    const trigger = screen.getByTestId("header-resource-trigger");
    expect(trigger).toHaveTextContent("Không tải được");
    expect(trigger).not.toHaveTextContent("...");

    fireEvent.click(trigger);
    const popover = screen.getByTestId("header-resource-popover");
    const retryBtn = popover.querySelector("button");
    expect(popover).toHaveTextContent("Không tải được");
    expect(popover).toHaveTextContent("Lịch sử thanh toán");
    if (retryBtn) fireEvent.click(retryBtn);
  });

  it("renders AccountResourceOverview separated by workspace (debater vs organizer)", () => {
    const ctx = createMockCreditContext();
    const { rerender } = render(
      <MemoryRouter>
        <CreditContext.Provider value={ctx}>
          <AccountResourceOverview variant="dashboard" workspace="debater" />
        </CreditContext.Provider>
      </MemoryRouter>
    );

    expect(screen.getByTestId("resource-card-ai-debate")).toHaveTextContent("14 lượt còn lại");
    expect(screen.getByTestId("resource-card-ai-debate")).toHaveTextContent("Đã cấp: 20");
    expect(screen.getByTestId("resource-card-ai-debate")).toHaveTextContent("Đã dùng: 6");
    expect(screen.getByTestId("resource-card-ai-debate")).toHaveTextContent("Đã mua: 15");
    expect(screen.getByTestId("resource-card-ai-hint")).toHaveTextContent("Miễn phí");
    expect(screen.queryByTestId("resource-card-organizer")).not.toBeInTheDocument();
    expect(screen.getByTestId("resource-card-reward-points")).toHaveTextContent("195 điểm");

    rerender(
      <MemoryRouter>
        <CreditContext.Provider value={ctx}>
          <AccountResourceOverview variant="dashboard" workspace="organizer" />
        </CreditContext.Provider>
      </MemoryRouter>
    );
    expect(screen.getByTestId("resource-card-organizer")).toHaveTextContent("2 quyền");
    expect(screen.queryByTestId("resource-card-ai-debate")).not.toBeInTheDocument();
  });
});

describe("Payments page — Payment History, Usage History, Rewards & PayOS Cancel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (paymentApi.getServicePackages as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      data: [],
    });
    (paymentApi.getMyPackageUsageHistory as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      data: [
        {
          usageId: 501,
          entitlementId: 10,
          packageName: "Gói Debater Tiêu Chuẩn",
          usageType: "AI_DEBATE_PASS",
          referenceType: "DebateSession",
          referenceId: 301,
          status: "CONSUMED",
          createdAt: "2026-11-28T12:00:00Z",
        },
      ],
    });
    (paymentApi.getMyWalletTransactions as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      data: [
        {
          walletTransactionId: 901,
          transactionType: "Debit",
          sourceType: "AiUsage",
          amount: 5,
          balanceBefore: 200,
          balanceAfter: 195,
          referenceType: "AIHint",
          referenceId: 114,
          description: "AI Hint (AI_HINT) user #4 session #114 [HintReq:abc]",
          createdAt: "2026-11-28T10:00:00Z",
        },
      ],
    });
    (paymentApi.getRewardStatus as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      data: {
        canClaimDailyLogin: false,
        dailyLoginAmount: 20,
        canClaimFirstLogin: false,
        firstLoginAmount: 50,
      },
    });
    (paymentApi.getMyPayments as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            paymentId: 77,
            providerOrderCode: 1732800000123,
            providerTransactionId: "PAYOS-TX-77",
            provider: "PayOS",
            status: "Paid",
            paymentPurpose: "DEBATER_PACKAGE",
            packageCode: "DEBATER_STANDARD",
            packageName: "Gói Debater Tiêu Chuẩn",
            entitlementType: "DEBATE_PASS",
            purchasedUses: 30,
            creditAmount: 0,
            amount: 50000,
            currency: "VND",
            grantedUses: 30,
            remainingUses: 28,
            createdAt: "2026-11-28T09:00:00Z",
            paidAt: "2026-11-28T09:01:00Z",
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
    });
  });

  it("renders Payment History, opens PaymentDetailModal, and shows clean Usage & Reward tabs", async () => {
    const ctx = createMockCreditContext();
    render(
      <MemoryRouter initialEntries={["/debater/payments?tab=payment-history"]}>
        <CreditContext.Provider value={ctx}>
          <Payments />
        </CreditContext.Provider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText("#1732800000123").length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText("Thành công").length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole("button", { name: /Chi tiết/i })[0]);
    const modal = screen.getByTestId("payment-detail-modal");
    expect(modal).toHaveTextContent("PAYOS-TX-77");
    expect(modal).toHaveTextContent("28 / 30");

    fireEvent.click(screen.getByRole("tab", { name: /Lịch sử sử dụng/i }));
    await waitFor(() => {
      expect(screen.getByText("Luyện tập tranh biện với AI")).toBeInTheDocument();
      expect(screen.getByText("-1 lượt")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("tab", { name: /Điểm thưởng/i }));
    await waitFor(() => {
      expect(screen.getByText("Sử dụng gợi ý AI")).toBeInTheDocument();
      expect(screen.getByText("-5 điểm")).toBeInTheDocument();
    });
  });

  it("CreditProvider does not show fake 0 on API 500 and deduplicates concurrent entitlement calls", async () => {
    (paymentApi.getMyWallet as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      data: { walletId: 4, balance: 94525 },
    });
    (paymentApi.getMyDebatePasses as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error("HTTP 500")
    );
    (paymentApi.getMyOrganizerEntitlements as ReturnType<typeof vi.fn>).mockResolvedValue({
      success: true,
      data: { totalRemainingRights: 0, remainingByScale: { SMALL: 0, MEDIUM: 0, LARGE: 0 }, entitlements: [] },
    });

    render(
      <MemoryRouter>
        <CreditProvider>
          <DashboardHeader />
          <AccountResourceOverview variant="dashboard" />
        </CreditProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId("header-resource-trigger")).toHaveTextContent("Không tải được");
    });
    expect(screen.getByTestId("resource-card-ai-debate")).toHaveTextContent("Không tải được số lượt");
    expect(screen.getByTestId("resource-card-ai-debate")).not.toHaveTextContent("0 lượt còn lại");
    expect(paymentApi.getMyDebatePasses).toHaveBeenCalledTimes(1);
  });
});
