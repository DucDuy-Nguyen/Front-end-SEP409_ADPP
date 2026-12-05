import { PaginationParams } from "./api.types";

export type PaymentStatus = "Pending" | "Success" | "Failed" | "Refunded";
export type PaymentMethod = "VNPAY" | "MOMO" | "BANK_TRANSFER" | "STRIPE";

export interface SubscriptionPlan {
  id: string;
  name: string;
  description: string;
  price: number;
  durationDays: number;
  features: string[];
  isPopular?: boolean;
}

export interface PaymentTransaction {
  id: string;
  userId: string;
  userName: string;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  status: PaymentStatus;
  description: string;
  transactionRef: string;
  createdAt: string;
  completedAt?: string;
}

export interface CreatePaymentDto {
  planId?: string;
  competitionId?: string;
  amount: number;
  paymentMethod: PaymentMethod;
  description: string;
}

export interface PaymentFilterParams extends PaginationParams {
  status?: PaymentStatus;
  startDate?: string;
  endDate?: string;
}

export type ServicePackageType = "DEBATER" | "ORGANIZER";

export interface ServicePackageResponse {
  packageId: number;
  packageCode: string;
  packageName: string;
  packageType: ServicePackageType | string;
  priceVnd: number;
  currency: string;
  grantedUses: number;
  competitionScale?: string | null;
  isActive: boolean;
}

export type PaymentProvider = "PayOS" | "SePay";

export interface PaymentProviderStatusDto {
  enabled: boolean;
  bankCode?: string | null;
}

export interface PaymentProvidersResponse {
  payOS?: PaymentProviderStatusDto;
  payos?: PaymentProviderStatusDto;
  sePay?: PaymentProviderStatusDto;
  sepay?: PaymentProviderStatusDto;
}

export interface PackagePurchaseRequest {
  packageCode: string;
  frontendOrigin?: string;
  provider?: PaymentProvider;
}

export interface CustomDebatePassesRequest {
  amountVnd: number;
  frontendOrigin?: string;
  provider?: PaymentProvider;
}

export interface CustomDebatePassesQuoteResponse {
  amountVnd: number;
  unitPriceVnd: number;
  grantedPasses: number;
  currency: string;
  minAmountVnd: number;
  maxAmountVnd: number;
  stepAmountVnd: number;
  minPasses: number;
  maxPasses: number;
}

export interface UserEntitlementItemDto {
  entitlementId: number;
  packageId?: number | null;
  packageCode?: string | null;
  packageName?: string | null;
  paymentId?: number | null;
  grantSource?: string;
  entitlementType: string;
  grantedUses: number;
  remainingUses: number;
  competitionScale?: string | null;
  purchasedAt: string;
  expiresAt?: string | null;
}

export interface DebatePassesSummaryResponse {
  totalRemainingPasses: number;
  totalGrantedPasses: number;
  totalUsedPasses?: number;
  totalPurchasedPasses?: number;
  totalAdminGrantedPasses?: number;
  expiringSoonPasses?: number;
  activeEntitlementsCount: number;
  entitlements: UserEntitlementItemDto[];
}

export interface OrganizerEntitlementsSummaryResponse {
  totalRemainingRights: number;
  totalGrantedRights?: number;
  totalUsedRights?: number;
  remainingByScale: Record<string, number>;
  grantedByScale?: Record<string, number>;
  usedByScale?: Record<string, number>;
  entitlements: UserEntitlementItemDto[];
}

export interface PackageUsageHistoryItemDto {
  usageId: number;
  entitlementId: number;
  packageCode?: string | null;
  packageName?: string | null;
  competitionScale?: string | null;
  usageType: string;
  referenceType: string;
  referenceId: number;
  status: string;
  createdAt: string;
  refundedAt?: string | null;
}

export interface WalletInfo {
  walletId: number;
  balance: number;
  updatedAt?: string | null;
}

export interface WalletTransactionItem {
  walletTransactionId: number;
  transactionType: string;
  sourceType: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceType?: string | null;
  referenceId?: number | null;
  description?: string | null;
  createdAt: string;
}

export interface PaymentLinkResponse {
  paymentId: number;
  providerOrderCode: number;
  amount: number;
  priceVndSnapshot?: number;
  currency: string;
  creditAmount?: number;
  grantedUses?: number;
  purchasedUses?: number;
  packageCode?: string;
  packageName?: string;
  provider: string;
  status: string;
  checkoutUrl?: string | null;
  paymentUrl?: string | null;
  qrCode?: string | null;
  paymentCode?: string | null;
  bankCode?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  transferContent?: string | null;
  expiredAt?: string | null;
  expirationMinutes?: number | null;
}

export interface PaymentStatusResponse {
  paymentId: number;
  topUpType?: string;
  paymentPurpose?: string | null;
  packageCode?: string | null;
  packageName?: string | null;
  amount: number;
  priceVndSnapshot?: number | null;
  currency?: string;
  creditAmount?: number;
  purchasedUses?: number | null;
  entitlementType?: string | null;
  competitionScale?: string | null;
  grantedUses?: number;
  provider?: string;
  providerOrderCode?: number;
  status: string;
  isCompleted: boolean;
  isCancelled?: boolean;
  createdAt?: string;
  paidAt?: string | null;
  grantedAt?: string | null;
  cancelledAt?: string | null;
  expiredAt?: string | null;
}

export interface PaymentHistoryItemDto {
  paymentId: number;
  providerOrderCode: number;
  providerTransactionId?: string | null;
  provider: string;
  status: string;
  paymentPurpose?: string | null;
  packageCode?: string | null;
  packageName?: string | null;
  entitlementType?: string | null;
  competitionScale?: string | null;
  purchasedUses?: number | null;
  creditAmount: number;
  amount: number;
  priceVndSnapshot?: number | null;
  currency: string;
  entitlementId?: number | null;
  grantedUses?: number | null;
  remainingUses?: number | null;
  createdAt: string;
  paidAt?: string | null;
  grantedAt?: string | null;
  cancelledAt?: string | null;
  expiredAt?: string | null;
}

export interface PagedPaymentHistoryResponse {
  items: PaymentHistoryItemDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface PaymentHistoryFilterParams {
  status?: string;
  purpose?: string;
  search?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
  workspace?: "debater" | "organizer";
}

export interface DailyRewardStep {
  day: number;
  amount: number;
  claimed: boolean;
  isToday: boolean;
}

export interface RewardStatusResponse {
  canClaimDailyLogin: boolean;
  dailyLoginAmount: number;
  canClaimFirstLogin: boolean;
  firstLoginAmount: number;
  redeemDebatePassCost?: number;
  currentStreak?: number;
  streakDayInWeek?: number;
  weeklySteps?: DailyRewardStep[];
}

export interface RedeemDebatePassResponse {
  passesGranted: number;
  pointsSpent: number;
  newRewardBalance: number;
  totalRemainingPasses: number;
  redeemedAt: string;
}

export interface RewardClaimResponse {
  rewardClaimId: number;
  ruleCode: string;
  creditAmount: number;
  newBalance: number;
  claimedAt: string;
}

export interface ArgumentHintRequest {
  sessionId: number;
  argumentId?: number;
  roundNumber?: number;
  draftText?: string;
  requestId?: string;
}

export interface ArgumentHintResponse {
  creditsCharged: number;
  remainingBalance: number;
  hint: string;
  /** The player already had this session's hint: the same content again (nothing new was made). */
  alreadyProcessed?: boolean;
  evaluation?: unknown;
}

export interface InsufficientCreditsErrorData {
  requiredCredits?: number;
  currentCredits?: number;
  missingCredits?: number;
}
