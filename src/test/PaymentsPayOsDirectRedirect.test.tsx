import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Payments from "../pages/debater/Payments/Payments";
import paymentApi from "../api/paymentApi";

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
  useCredit: () => ({
    balance: 100,
    walletId: 1,
    debatePasses: { totalRemainingPasses: 5, totalGrantedPasses: 10, activeEntitlementsCount: 1, entitlements: [] },
    organizerEntitlements: { totalRemainingRights: 0, remainingByScale: {}, entitlements: [] },
    loading: false,
    latestTransaction: null,
    refreshBalance: vi.fn().mockResolvedValue(100),
    refreshEntitlements: vi.fn().mockResolvedValue(undefined),
    setBalance: vi.fn(),
  }),
}));

describe("Payments - Direct PayOS Checkout Redirect for Packages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "location", {
      writable: true,
      value: { href: "http://localhost:5173/debater/payments", origin: "http://localhost:5173" },
    });

    vi.mocked(paymentApi.getServicePackages).mockResolvedValue({
      success: true,
      message: "OK",
      data: [
        {
          packageId: 1,
          packageCode: "DEBATER_BASIC",
          packageName: "Gói Cơ Bản",
          packageType: "DEBATER",
          priceVnd: 20000,
          currency: "VND",
          grantedUses: 10,
          isActive: true,
        },
        {
          packageId: 2,
          packageCode: "DEBATER_STANDARD",
          packageName: "Gói Tiêu Chuẩn",
          packageType: "DEBATER",
          priceVnd: 50000,
          currency: "VND",
          grantedUses: 30,
          isActive: true,
        },
        {
          packageId: 3,
          packageCode: "DEBATER_PREMIUM",
          packageName: "Gói Cao Cấp",
          packageType: "DEBATER",
          priceVnd: 100000,
          currency: "VND",
          grantedUses: 65,
          isActive: true,
        },
      ],
    });
    vi.mocked(paymentApi.getMyPackageUsageHistory).mockResolvedValue({ success: true, message: "OK", data: [] });
    vi.mocked(paymentApi.getMyWalletTransactions).mockResolvedValue({ success: true, message: "OK", data: [] });
    vi.mocked(paymentApi.getRewardStatus).mockResolvedValue({
      success: true,
      message: "OK",
      data: { canClaimDailyLogin: false, dailyLoginAmount: 10, canClaimFirstLogin: false, firstLoginAmount: 0 },
    });
  });

  it("renders all 3 Debater packages and redirects to real PayOS checkoutUrl on purchase", async () => {
    vi.mocked(paymentApi.purchasePackage).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        paymentId: 88,
        providerOrderCode: 990088,
        amount: 50000,
        currency: "VND",
        grantedUses: 30,
        provider: "PayOS",
        status: "Pending",
        checkoutUrl: "https://pay.payos.vn/web/real-checkout-xyz",
      },
    });

    render(
      <MemoryRouter initialEntries={["/debater/payments?tab=debater"]}>
        <Payments />
      </MemoryRouter>
    );

    expect(await screen.findByTestId("debater-pkg-DEBATER_BASIC")).toBeInTheDocument();
    expect(screen.getByTestId("debater-pkg-DEBATER_STANDARD")).toBeInTheDocument();
    expect(screen.getByTestId("debater-pkg-DEBATER_PREMIUM")).toBeInTheDocument();

    const standardCard = screen.getByTestId("debater-pkg-DEBATER_STANDARD");
    const payBtn = standardCard.querySelector("button")!;
    fireEvent.click(payBtn);

    await waitFor(() => {
      expect(paymentApi.purchasePackage).toHaveBeenCalledWith({
        packageCode: "DEBATER_STANDARD",
        frontendOrigin: "http://localhost:5173",
      });
    });

    expect(window.location.href).toBe("https://pay.payos.vn/web/real-checkout-xyz");
  });
});
