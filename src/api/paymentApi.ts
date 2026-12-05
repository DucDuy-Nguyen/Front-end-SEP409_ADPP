import axiosClient from "./axiosClient";
import {
  ApiResponse,
  ServicePackageType,
  ServicePackageResponse,
  PackagePurchaseRequest,
  CustomDebatePassesQuoteResponse,
  CustomDebatePassesRequest,
  DebatePassesSummaryResponse,
  OrganizerEntitlementsSummaryResponse,
  PackageUsageHistoryItemDto,
  WalletInfo,
  WalletTransactionItem,
  PaymentLinkResponse,
  PaymentProvidersResponse,
  PaymentStatusResponse,
  PagedPaymentHistoryResponse,
  PaymentHistoryFilterParams,
  RewardStatusResponse,
  RewardClaimResponse,
  RedeemDebatePassResponse,
  ArgumentHintRequest,
  ArgumentHintResponse,
} from "../types";

const paymentApi = {
  /**
   * GET /api/payments/providers
   * Trả về danh sách cổng thanh toán đang kích hoạt (PayOS, SePay)
   */
  getProviders: (): Promise<ApiResponse<PaymentProvidersResponse>> =>
    axiosClient.get("/payments/providers"),

  /**
   * GET /api/service-packages?type=DEBATER|ORGANIZER
   * Lấy danh sách các gói dịch vụ đang mở bán từ Backend
   */
  getServicePackages: (
    type?: ServicePackageType
  ): Promise<ApiResponse<ServicePackageResponse[]>> =>
    axiosClient.get("/service-packages", {
      params: type ? { type } : undefined,
    }),

  /**
   * POST /api/payments/package-purchase
   * Thanh toán mua gói Debater hoặc Organizer qua PayOS
   */
  purchasePackage: (
    data: PackagePurchaseRequest
  ): Promise<ApiResponse<PaymentLinkResponse>> =>
    axiosClient.post("/payments/package-purchase", data),

  /**
   * GET /api/payments/custom-debate-passes/quote?amountVnd=...
   * Lấy báo giá chính thức khi mua lượt AI Debate tự do theo số tiền VNĐ (2.500đ = 1 lượt)
   */
  getCustomDebatePassesQuote: (
    amountVnd: number
  ): Promise<ApiResponse<CustomDebatePassesQuoteResponse>> =>
    axiosClient.get("/payments/custom-debate-passes/quote", {
      params: { amountVnd },
    }),

  /**
   * POST /api/payments/custom-debate-passes
   * Tạo thanh toán PayOS mua lượt AI Debate tự do
   */
  createCustomDebatePasses: (
    data: CustomDebatePassesRequest
  ): Promise<ApiResponse<PaymentLinkResponse>> =>
    axiosClient.post("/payments/custom-debate-passes", data),

  /**
   * GET /api/me/debate-passes
   * Lấy tổng lượt AI Debate còn lại và danh sách gói đã mua
   */
  getMyDebatePasses: (): Promise<ApiResponse<DebatePassesSummaryResponse>> =>
    axiosClient.get("/me/debate-passes"),

  /**
   * GET /api/me/organizer-entitlements
   * Lấy số quyền tạo giải đấu theo quy mô SMALL / MEDIUM / LARGE
   */
  getMyOrganizerEntitlements: (): Promise<
    ApiResponse<OrganizerEntitlementsSummaryResponse>
  > => axiosClient.get("/me/organizer-entitlements"),

  /**
   * GET /api/me/package-usage-history?page=1&pageSize=20
   * Lấy lịch sử sử dụng lượt AI Debate và quyền tạo giải đấu
   */
  getMyPackageUsageHistory: (params?: {
    page?: number;
    pageSize?: number;
  }): Promise<ApiResponse<PackageUsageHistoryItemDto[]>> =>
    axiosClient.get("/me/package-usage-history", { params }),

  /**
   * POST /api/credits/hint/argument
   * Trừ 5 Điểm thưởng (Reward Points) và yêu cầu AI sinh gợi ý lập luận
   */
  requestArgumentHint: (
    data: ArgumentHintRequest
  ): Promise<ApiResponse<ArgumentHintResponse>> =>
    axiosClient.post("/credits/hint/argument", data),

  /**
   * GET /api/payments/me
   * Lấy lịch sử thanh toán PayOS của người dùng hiện tại (có lọc & phân trang)
   */
  getMyPayments: (
    params?: PaymentHistoryFilterParams
  ): Promise<ApiResponse<PagedPaymentHistoryResponse>> =>
    axiosClient.get("/payments/me", { params }),

  /**
   * GET /api/payments/{paymentId}
   * Kiểm tra trạng thái giao dịch nạp tiền theo paymentId
   */
  getPaymentStatus: (
    paymentId: number | string
  ): Promise<ApiResponse<PaymentStatusResponse>> =>
    axiosClient.get(`/payments/${paymentId}`),

  /**
   * GET /api/payments/order/{orderCode}/status
   * Kiểm tra và đồng bộ trạng thái giao dịch PayOS theo orderCode
   */
  getPaymentStatusByOrderCode: (
    orderCode: number | string
  ): Promise<ApiResponse<PaymentStatusResponse>> =>
    axiosClient.get(`/payments/order/${orderCode}/status`),

  /**
   * POST /api/payments/order/{orderCode}/cancel
   * Hủy giao dịch PayOS theo orderCode
   */
  cancelOrderByOrderCode: (
    orderCode: number | string
  ): Promise<ApiResponse<PaymentStatusResponse>> =>
    axiosClient.post(`/payments/order/${orderCode}/cancel`),

  /**
   * GET /api/wallets/me
   * Lấy số dư Điểm thưởng (Reward Points) hiện tại
   */
  getMyWallet: (): Promise<ApiResponse<WalletInfo>> =>
    axiosClient.get("/wallets/me"),

  /**
   * GET /api/wallets/me/transactions
   * Lấy lịch sử biến động Điểm thưởng và giao dịch cũ (nếu có)
   */
  getMyWalletTransactions: (params?: {
    page?: number;
    pageSize?: number;
  }): Promise<ApiResponse<WalletTransactionItem[]>> =>
    axiosClient.get("/wallets/me/transactions", { params }),

  /**
   * GET /api/rewards/status
   * Kiểm tra trạng thái nhận thưởng điểm danh hàng ngày & lần đầu đăng nhập
   */
  getRewardStatus: (): Promise<ApiResponse<RewardStatusResponse>> =>
    axiosClient.get("/rewards/status"),

  /**
   * POST /api/rewards/daily-login
   * Nhận Điểm thưởng đăng nhập hàng ngày
   */
  claimDailyLoginReward: (): Promise<ApiResponse<RewardClaimResponse>> =>
    axiosClient.post("/rewards/daily-login"),

  /**
   * POST /api/rewards/redeem-debate-pass
   * Quy đổi 200 Điểm thưởng lấy 1 lượt AI Debate
   */
  redeemDebatePass: (quantity = 1): Promise<ApiResponse<RedeemDebatePassResponse>> =>
    axiosClient.post("/rewards/redeem-debate-pass", { quantity }),
};

export default paymentApi;
