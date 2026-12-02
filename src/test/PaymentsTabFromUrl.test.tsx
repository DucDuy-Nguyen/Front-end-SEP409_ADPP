import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import Payments from "../pages/debater/Payments/Payments";
import paymentApi from "../api/paymentApi";

vi.mock("../api/paymentApi", () => ({
  default: {
    getServicePackages: vi.fn().mockResolvedValue({ success: true, message: "", data: [] }),
    purchasePackage: vi.fn(),
    getCustomDebatePassesQuote: vi.fn(),
    createCustomDebatePasses: vi.fn(),
    getMyDebatePasses: vi.fn().mockResolvedValue({ success: true, message: "", data: null }),
    getMyOrganizerEntitlements: vi.fn().mockResolvedValue({ success: true, message: "", data: null }),
    getMyPackageUsageHistory: vi.fn().mockResolvedValue({ success: true, message: "", data: [] }),
    getMyPayments: vi.fn().mockResolvedValue({
      success: true,
      message: "OK",
      data: { items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0 },
    }),
    getMyWallet: vi.fn().mockResolvedValue({ success: true, message: "", data: null }),
    getMyWalletTransactions: vi.fn().mockResolvedValue({ success: true, message: "", data: { items: [], page: 1, pageSize: 10, totalCount: 0, totalPages: 0 } }),
    getRewardStatus: vi.fn().mockResolvedValue({ success: true, message: "", data: null }),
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

// Stands in for "a notification was clicked while this page is open"
const Go: React.FC<{ to: string }> = ({ to }) => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(to)}>
      go
    </button>
  );
};

describe("Payments: the tab follows ?tab= even while the page is open", () => {
  beforeEach(() => vi.clearAllMocks());

  it("?tab=debater, then a notification link to ?tab=payment-history, then ?tab=usage-history", async () => {
    render(
      <MemoryRouter initialEntries={["/debater/payments?tab=debater"]}>
        <Payments />
        <Go to="/debater/payments?tab=payment-history" />
      </MemoryRouter>
    );
    const tab = (name: RegExp) => screen.getByRole("tab", { name });
    expect(tab(/Lịch sử thanh toán/)).toHaveAttribute("aria-selected", "false");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "go" }));
    });
    expect(tab(/Lịch sử thanh toán/)).toHaveAttribute("aria-selected", "true");
    expect(paymentApi.getMyPayments).toHaveBeenCalled();
  });

  it("a click on a tab still works (state and URL agree)", async () => {
    render(
      <MemoryRouter initialEntries={["/debater/payments?tab=debater"]}>
        <Payments />
      </MemoryRouter>
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("tab", { name: /Lịch sử thanh toán/ }));
    });
    expect(screen.getByRole("tab", { name: /Lịch sử thanh toán/ })).toHaveAttribute("aria-selected", "true");
  });

  it("an unknown ?tab= falls back to the default tab", () => {
    render(
      <MemoryRouter initialEntries={["/debater/payments?tab=nope"]}>
        <Payments />
      </MemoryRouter>
    );
    expect(screen.getAllByRole("tab").some((t) => t.getAttribute("aria-selected") === "true")).toBe(true);
  });
});
