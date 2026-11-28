import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Payments from "../pages/debater/Payments/Payments";
import paymentApi from "../api/paymentApi";
import { useCredit } from "../hooks/useCredit";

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

vi.mock("../hooks/useCredit", () => ({
  useCredit: vi.fn(),
}));

describe("PayOS Payment Lifecycle & Cancel Flow", () => {
  const mockRefreshEntitlements = vi.fn().mockResolvedValue(undefined);
  const mockRefreshBalance = vi.fn().mockResolvedValue(100);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCredit).mockReturnValue({
      balance: 100,
      walletId: 1,
      debatePasses: { totalRemainingPasses: 10, totalGrantedPasses: 10, activeEntitlementsCount: 1, entitlements: [] },
      organizerEntitlements: { totalRemainingRights: 1, remainingByScale: { SMALL: 1 }, entitlements: [] },
      loading: false,
      latestTransaction: null,
      refreshBalance: mockRefreshBalance,
      refreshEntitlements: mockRefreshEntitlements,
      setBalance: vi.fn(),
    });
    vi.mocked(paymentApi.getServicePackages).mockResolvedValue({ success: true, message: "OK", data: [] });
    vi.mocked(paymentApi.getMyPackageUsageHistory).mockResolvedValue({ success: true, message: "OK", data: [] });
    vi.mocked(paymentApi.getMyWalletTransactions).mockResolvedValue({ success: true, message: "OK", data: [] });
    vi.mocked(paymentApi.getRewardStatus).mockResolvedValue({
      success: true,
      message: "OK",
      data: { canClaimDailyLogin: false, dailyLoginAmount: 10, canClaimFirstLogin: false, firstLoginAmount: 0 },
    });
  });

  it("never shows Paid or grants passes when PayOS returns cancel callback", async () => {
    vi.mocked(paymentApi.cancelOrderByOrderCode).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        paymentId: 10,
        amount: 50000,
        status: "Cancelled",
        isCompleted: false,
        isCancelled: true,
      },
    });

    render(
      <MemoryRouter initialEntries={["/debater/payments?orderCode=12345&cancel=true"]}>
        <Payments />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Giao dịch PayOS đã bị hủy/i)).toBeInTheDocument();
    expect(screen.queryByText(/Thanh toán thành công/i)).not.toBeInTheDocument();
    expect(mockRefreshEntitlements).not.toHaveBeenCalled(); // No grant refresh on cancel
  });

  it("does NOT show success if redirect has orderCode but Backend still reports Pending", async () => {
    vi.mocked(paymentApi.getPaymentStatusByOrderCode).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        paymentId: 11,
        amount: 20000,
        status: "Pending",
        isCompleted: false,
        isCancelled: false,
      },
    });

    render(
      <MemoryRouter initialEntries={["/debater/payments?orderCode=55555"]}>
        <Payments />
      </MemoryRouter>
    );

    expect(await screen.findByText(/đang ở trạng thái chờ xác nhận/i)).toBeInTheDocument();
    expect(screen.queryByText(/Thanh toán thành công/i)).not.toBeInTheDocument();
  });

  it("shows success and refetches entitlements only when Backend confirms Paid", async () => {
    vi.mocked(paymentApi.getPaymentStatusByOrderCode).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        paymentId: 12,
        packageName: "Gói Tiêu Chuẩn",
        amount: 50000,
        status: "Paid",
        isCompleted: true,
        isCancelled: false,
      },
    });

    render(
      <MemoryRouter initialEntries={["/debater/payments?orderCode=77777"]}>
        <Payments />
      </MemoryRouter>
    );

    expect(await screen.findByText(/Thanh toán thành công \(Gói Tiêu Chuẩn\)/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(mockRefreshEntitlements).toHaveBeenCalledTimes(1); // Refetched after Paid
    });
  });
});
