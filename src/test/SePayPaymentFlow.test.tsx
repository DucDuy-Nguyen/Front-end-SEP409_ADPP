import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Payments from "../pages/debater/Payments/Payments";
import paymentApi from "../api/paymentApi";

let entitlementListeners: Array<(ev: { paymentId?: number | null }) => void> = [];

vi.mock("../api/paymentApi", () => ({
  default: {
    getProviders: vi.fn(),
    getServicePackages: vi.fn(),
    purchasePackage: vi.fn(),
    createCustomDebatePasses: vi.fn(),
    getCustomDebatePassesQuote: vi.fn(),
    getDebatePassesSummary: vi.fn(),
    getOrganizerEntitlementsSummary: vi.fn(),
    getMyPackageUsageHistory: vi.fn(),
    getMyWalletTransactions: vi.fn(),
    getMyPayments: vi.fn(),
    getPaymentStatusByOrderCode: vi.fn(),
    cancelOrderByOrderCode: vi.fn(),
    getRewardStatus: vi.fn(),
    claimDailyReward: vi.fn(),
    redeemDebatePass: vi.fn(),
  },
}));

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    user: { userId: 1, fullName: "Debater Test", roles: ["Debater"] },
  }),
}));

const mockRefreshEntitlements = vi.fn().mockResolvedValue(undefined);
const mockRefreshBalance = vi.fn().mockResolvedValue(undefined);

vi.mock("../hooks/useCredit", () => ({
  useCredit: () => ({
    balance: 200,
    refreshBalance: mockRefreshBalance,
    refreshEntitlements: mockRefreshEntitlements,
    debatePassesSummary: { totalRemainingPasses: 5, totalGrantedPasses: 5, activeEntitlementsCount: 1, entitlements: [] },
    organizerEntitlementsSummary: null,
  }),
}));

vi.mock("../services/creditHub", () => ({
  creditHub: {
    connect: vi.fn().mockResolvedValue(undefined),
    onEntitlementUpdated: (cb: (ev: { paymentId?: number | null }) => void) => {
      entitlementListeners.push(cb);
      return () => {
        entitlementListeners = entitlementListeners.filter((l) => l !== cb);
      };
    },
  },
}));

describe("SePay Payment Frontend Flow", () => {
  beforeEach(() => {
    entitlementListeners = [];
    vi.clearAllMocks();

    vi.mocked(paymentApi.getProviders).mockResolvedValue({
      success: true,
      message: "OK",
      data: { payOS: { enabled: true }, sePay: { enabled: true, bankCode: "ACB" } },
    });
    vi.mocked(paymentApi.getServicePackages).mockResolvedValue({
      success: true,
      message: "OK",
      data: [
        {
          packageId: 1,
          packageCode: "DEBATER_PRO",
          packageName: "Gói Debater Pro",
          packageType: "DEBATER",
          priceVnd: 49000,
          currency: "VND",
          grantedUses: 25,
          isActive: true,
        },
      ],
    });
    vi.mocked(paymentApi.getMyPackageUsageHistory).mockResolvedValue({ success: true, message: "OK", data: [] });
    vi.mocked(paymentApi.getMyWalletTransactions).mockResolvedValue({ success: true, message: "OK", data: [] });
    vi.mocked(paymentApi.getMyPayments).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        items: [
          {
            paymentId: 101,
            providerOrderCode: 1234567890,
            provider: "SePay",
            status: "Paid",
            packageName: "Gói Debater Pro",
            amount: 49000,
            creditAmount: 0,
            currency: "VND",
            createdAt: "2026-12-06T01:00:00Z",
          },
          {
            paymentId: 100,
            providerOrderCode: 990088,
            provider: "PayOS",
            status: "Cancelled",
            packageName: "Gói Debater Cơ Bản",
            amount: 19000,
            creditAmount: 0,
            currency: "VND",
            createdAt: "2026-12-05T12:00:00Z",
          },
        ],
        page: 1,
        pageSize: 10,
        totalCount: 2,
        totalPages: 1,
      },
    });
    vi.mocked(paymentApi.getRewardStatus).mockResolvedValue({
      success: true,
      message: "OK",
      data: { canClaimDailyLogin: false, dailyLoginAmount: 10, canClaimFirstLogin: false, firstLoginAmount: 0 },
    });
    vi.mocked(paymentApi.getCustomDebatePassesQuote).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        amountVnd: 25000,
        unitPriceVnd: 2500,
        grantedPasses: 10,
        currency: "VND",
        minAmountVnd: 10000,
        maxAmountVnd: 1000000,
        stepAmountVnd: 2500,
        minPasses: 4,
        maxPasses: 400,
      },
    });
  });

  it("opens provider selector when SePay is enabled, renders SePay QR modal, and auto-confirms via SignalR", async () => {
    vi.mocked(paymentApi.purchasePackage).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        paymentId: 501,
        providerOrderCode: 1234567890,
        amount: 49000,
        currency: "VND",
        grantedUses: 25,
        provider: "SePay",
        status: "Pending",
        checkoutUrl: null,
        qrCode: "https://qr.sepay.vn/img?acc=123456789&bank=ACB&amount=49000&des=ADPP1234567890&template=compact",
        paymentCode: "ADPP1234567890",
        bankCode: "ACB",
        accountNumber: "123456789",
        accountName: "NGUYEN VAN A",
        transferContent: "ADPP1234567890",
        expiredAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        expirationMinutes: 15,
      },
    });

    render(
      <MemoryRouter initialEntries={["/debater/payments?tab=debater"]}>
        <Payments />
      </MemoryRouter>
    );

    const card = await screen.findByTestId("debater-pkg-DEBATER_PRO");
    fireEvent.click(card.querySelector("button")!);

    expect(await screen.findByTestId("payment-provider-modal")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("choose-provider-sepay"));

    await waitFor(() => {
      expect(paymentApi.purchasePackage).toHaveBeenCalledWith({
        packageCode: "DEBATER_PRO",
        frontendOrigin: "http://localhost:3000",
        provider: "SePay",
      });
    });

    const qrModal = await screen.findByTestId("sepay-qr-modal");
    expect(qrModal).toHaveTextContent("ADPP1234567890");
    expect(qrModal).toHaveTextContent("ACB");
    expect(qrModal).toHaveTextContent("123456789");
    expect(qrModal).toHaveTextContent("NGUYEN VAN A");
    expect(screen.getByTestId("sepay-countdown")).toBeInTheDocument();

    // Simulate SignalR EntitlementUpdated push
    expect(entitlementListeners.length).toBeGreaterThan(0);
    entitlementListeners.forEach((cb) => cb({ paymentId: 501 }));

    await waitFor(() => {
      expect(qrModal).toHaveTextContent("Thanh toán thành công!");
      expect(mockRefreshEntitlements).toHaveBeenCalled();
    });
  });

  it("displays both SePay and PayOS items in unified payment history", async () => {
    render(
      <MemoryRouter initialEntries={["/debater/payments?tab=payment-history"]}>
        <Payments />
      </MemoryRouter>
    );

    expect((await screen.findAllByText(/#1234567890/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/#990088/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("SePay").length).toBeGreaterThan(0);
    expect(screen.getAllByText("PayOS").length).toBeGreaterThan(0);
  });
});
