import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PracticeStartPanel from "../components/debate/practice/PracticeStartPanel";
import Payments, { parseCustomAmountVnd } from "../pages/debater/Payments/Payments";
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

describe("Package & Debate Pass System Frontend Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useCredit).mockReturnValue({
      balance: 50,
      walletId: 1,
      debatePasses: {
        totalRemainingPasses: 10,
        totalGrantedPasses: 10,
        activeEntitlementsCount: 1,
        entitlements: [],
      },
      organizerEntitlements: {
        totalRemainingRights: 1,
        remainingByScale: { SMALL: 1, MEDIUM: 0, LARGE: 0 },
        entitlements: [],
      },
      loading: false,
      latestTransaction: null,
      refreshBalance: vi.fn().mockResolvedValue(50),
      refreshEntitlements: vi.fn().mockResolvedValue(undefined),
      setBalance: vi.fn(),
    });
  });

  describe("Task A: AI Practice uses 1 Debate Pass regardless of RAG toggle", () => {
    it("displays 1 lượt AI Debate whether RAG is enabled or disabled", () => {
      render(
        <MemoryRouter>
          <PracticeStartPanel idPrefix="test" submitting={false} error={null} onStart={vi.fn()} />
        </MemoryRouter>
      );

      expect(screen.getByText(/^1 lượt AI Debate$/i)).toBeInTheDocument();
      expect(screen.getByTestId("debate-passes-status")).toHaveTextContent("Còn 10 lượt AI Debate");
      expect(
        screen.getByText(/Bắt đầu AI Debate – Sử dụng 1 lượt/i)
      ).toBeInTheDocument();

      const ragSwitch = screen.getByRole("switch");
      fireEvent.click(ragSwitch);
      expect(ragSwitch).toHaveAttribute("aria-checked", "false");
      expect(screen.getByText(/^1 lượt AI Debate$/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Bắt đầu AI Debate – Sử dụng 1 lượt/i)
      ).toBeInTheDocument();
    });

    it("shows out-of-passes alert and link to Payments when remainingPasses is 0", () => {
      vi.mocked(useCredit).mockReturnValue({
        balance: 500, // Reward Points cannot substitute for Debate Passes
        walletId: 1,
        debatePasses: {
          totalRemainingPasses: 0,
          totalGrantedPasses: 0,
          activeEntitlementsCount: 0,
          entitlements: [],
        },
        organizerEntitlements: null,
        loading: false,
        latestTransaction: null,
        refreshBalance: vi.fn().mockResolvedValue(500),
        refreshEntitlements: vi.fn().mockResolvedValue(undefined),
        setBalance: vi.fn(),
      });

      render(
        <MemoryRouter>
          <PracticeStartPanel idPrefix="empty" submitting={false} error={null} onStart={vi.fn()} />
        </MemoryRouter>
      );

      expect(screen.getByTestId("debate-passes-status")).toHaveTextContent("Bạn đã hết lượt AI Debate");
      const buyLink = screen.getByRole("link", { name: /Mua thêm lượt/i });
      expect(buyLink).toHaveAttribute("href", "/debater/payments?tab=debater");
      expect(screen.getByTestId("start-practice-btn")).toBeDisabled();
    });
  });

  describe("Task B: Custom Debate Passes Amount Validation (2.500đ = 1 lượt)", () => {
    it("parseCustomAmountVnd validates 10.000đ - 1.000.000đ divisible by 2.500đ", () => {
      expect(parseCustomAmountVnd("25000")).toEqual({ isValid: true, value: 25000, error: "" });
      expect(parseCustomAmountVnd("10.000")).toEqual({ isValid: true, value: 10000, error: "" });
      expect(parseCustomAmountVnd("5000").isValid).toBe(false);
      expect(parseCustomAmountVnd("1500000").isValid).toBe(false);
      expect(parseCustomAmountVnd("26000").isValid).toBe(false);
      expect(parseCustomAmountVnd("-25000").isValid).toBe(false);
    });

    it("renders Payments custom passes tab and disables PayOS button on invalid amount", async () => {
      vi.mocked(paymentApi.getServicePackages).mockResolvedValue({ success: true, message: "OK", data: [] });
      vi.mocked(paymentApi.getMyPackageUsageHistory).mockResolvedValue({ success: true, message: "OK", data: [] });
      vi.mocked(paymentApi.getMyWalletTransactions).mockResolvedValue({ success: true, message: "OK", data: [] });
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

      render(
        <MemoryRouter initialEntries={["/debater/payments?tab=custom"]}>
          <Payments />
        </MemoryRouter>
      );

      const input = await screen.findByLabelText(/Số tiền thanh toán \(VNĐ\)/i);
      fireEvent.change(input, { target: { value: "26000" } });

      expect(screen.getByRole("alert")).toHaveTextContent(/chia hết cho 2\.500đ/i);
      const submitBtn = screen.getByRole("button", { name: /Thanh toán PayOS/i });
      expect(submitBtn).toBeDisabled();

      fireEvent.change(input, { target: { value: "25000" } });
      await waitFor(() => {
        expect(paymentApi.getCustomDebatePassesQuote).toHaveBeenCalledWith(25000);
      });
      expect(await screen.findByText(/10 lượt Tranh biện AI/i)).toBeInTheDocument();
    });
  });
});
