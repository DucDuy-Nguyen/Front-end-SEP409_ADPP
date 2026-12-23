import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bot,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  ExternalLink,
  Eye,
  Gift,
  History,
  Info,
  Lightbulb,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";
import paymentApi from "../../../api/paymentApi";
import { useAuth } from "../../../hooks/useAuth";
import { useCredit } from "../../../hooks/useCredit";
import {
  CustomDebatePassesQuoteResponse,
  OrganizationType,
  PackageUsageHistoryItemDto,
  PaymentHistoryItemDto,
  PaymentLinkResponse,
  PaymentProvider,
  RewardStatusResponse,
  ServicePackageResponse,
  WalletTransactionItem,
} from "../../../types";
import { AppPageHeader, AdppMascot } from "../../../components/common";
import AccountResourceOverview from "../../../components/payment/AccountResourceOverview";
import PaymentDetailModal from "../../../components/payment/PaymentDetailModal";
import PaymentProviderModal from "../../../components/payment/PaymentProviderModal";
import SePayQrModal from "../../../components/payment/SePayQrModal";
import { getAvailableWorkspaces } from "../../../utils/roleRedirect";
import {
  formatPackageUsageItem,
  formatPaymentPurposeLabel,
  formatPaymentStatus,
  formatVnd,
  formatWalletTransaction,
  isOrganizerUsageItem,
} from "../../../utils/transactionFormatter";

export type PaymentsTab =
  | "debater"
  | "custom"
  | "organizer"
  | "payment-history"
  | "usage-history"
  | "rewards"
  | "history";

export interface AmountValidationResult {
  isValid: boolean;
  value: number | null;
  error: string;
}

export const MIN_CUSTOM_AMOUNT_VND = 10_000;
export const MAX_CUSTOM_AMOUNT_VND = 1_000_000;
export const PASS_UNIT_PRICE_VND = 2_500;

/**
 * Validates custom AI Debate passes top-up amount in VND:
 * - Integer VND amount
 * - Min: 10.000đ (4 lượt)
 * - Max: 1.000.000đ (400 lượt)
 * - Step: divisible by 2.500đ
 */
export const parseCustomAmountVnd = (raw: string): AmountValidationResult => {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { isValid: false, value: null, error: "Vui lòng nhập số tiền VNĐ cần mua." };
  }
  if (trimmed.startsWith("-")) {
    return { isValid: false, value: null, error: "Số tiền phải là số dương." };
  }
  if (!/^\d[\d.,]*$/.test(trimmed)) {
    return { isValid: false, value: null, error: "Vui lòng chỉ nhập số nguyên hợp lệ." };
  }

  let cleanStr = trimmed;
  if (trimmed.includes(".") || trimmed.includes(",")) {
    const isViGroup = /^\d{1,3}(\.\d{3})+$/.test(trimmed);
    const isEnGroup = /^\d{1,3}(,\d{3})+$/.test(trimmed);
    if (isViGroup) cleanStr = trimmed.replace(/\./g, "");
    else if (isEnGroup) cleanStr = trimmed.replace(/,/g, "");
    else {
      return {
        isValid: false,
        value: null,
        error: "Vui lòng nhập số tiền nguyên chẵn (ví dụ: 25000).",
      };
    }
  }

  const parsed = Number(cleanStr);
  if (!Number.isSafeInteger(parsed)) {
    return { isValid: false, value: null, error: "Số tiền vượt quá giới hạn cho phép." };
  }
  if (parsed < MIN_CUSTOM_AMOUNT_VND) {
    return {
      isValid: false,
      value: null,
      error: `Số tiền tối thiểu là ${MIN_CUSTOM_AMOUNT_VND.toLocaleString("vi-VN")}đ.`,
    };
  }
  if (parsed > MAX_CUSTOM_AMOUNT_VND) {
    return {
      isValid: false,
      value: null,
      error: `Số tiền tối đa là ${MAX_CUSTOM_AMOUNT_VND.toLocaleString("vi-VN")}đ.`,
    };
  }
  if (parsed % PASS_UNIT_PRICE_VND !== 0) {
    return {
      isValid: false,
      value: null,
      error: `Số tiền phải chia hết cho ${PASS_UNIT_PRICE_VND.toLocaleString("vi-VN")}đ (2.500đ = 1 lượt).`,
    };
  }
  return { isValid: true, value: parsed, error: "" };
};

const SCALE_DESCRIPTIONS: Record<string, string> = {
  SMALL: "Tối đa 8 cá nhân hoặc 4 đội",
  MEDIUM: "Tối đa 16 cá nhân hoặc 8 đội",
  LARGE: "Tối đa 32 cá nhân hoặc 16 đội",
};

const QUICK_AMOUNTS_VND = [10_000, 25_000, 50_000, 100_000];

const normalizeTab = (
  raw: string | null,
  isOrganizer: boolean
): Exclude<PaymentsTab, "history"> => {
  if (raw === "history") return "usage-history";
  if (isOrganizer) {
    if (raw === "organizer" || raw === "payment-history" || raw === "usage-history") {
      return raw;
    }
    return "organizer";
  }
  if (
    raw === "debater" ||
    raw === "custom" ||
    raw === "payment-history" ||
    raw === "usage-history" ||
    raw === "rewards"
  ) {
    return raw;
  }
  return "debater";
};

export interface PaymentsProps {
  workspace?: "debater" | "organizer";
}

const Payments: React.FC<PaymentsProps> = ({ workspace = "debater" }) => {
  const isOrganizer = workspace === "organizer";
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  let auth: ReturnType<typeof useAuth> | null = null;
  try {
    auth = useAuth();
  } catch {
    auth = null;
  }
  const user = auth?.user ?? null;
  const upgradeToOrganizer = auth?.upgradeToOrganizer;
  const {
    balance,
    refreshBalance,
    refreshEntitlements,
  } = useCredit();

  const availableWorkspaces = getAvailableWorkspaces(user);
  const canUseOrganizer = availableWorkspaces.includes("Organizer");
  const highlightScale = (searchParams.get("highlight") || "").toUpperCase();
  const returnTo = searchParams.get("returnTo") || "";

  const [activeTab, setActiveTab] = useState<Exclude<PaymentsTab, "history">>(() =>
    normalizeTab(searchParams.get("tab"), isOrganizer)
  );

  // A notification link ("?tab=payment-history") while already on this page: follow the URL
  const urlTab = searchParams.get("tab");
  useEffect(() => {
    if (urlTab !== null) {
      setActiveTab(normalizeTab(urlTab, isOrganizer));
    } else {
      setActiveTab(isOrganizer ? "organizer" : "debater");
    }
  }, [urlTab, isOrganizer]);

  // Upgrade to Organizer modal state (for Debater-only users)
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradePhone, setUpgradePhone] = useState(user?.phoneNumber || "");
  const [upgradeOrgType, setUpgradeOrgType] = useState<OrganizationType>("School");
  const [upgradeOrgName, setUpgradeOrgName] = useState(user?.organizationName || "");
  const [upgradeSubmitting, setUpgradeSubmitting] = useState(false);
  const [upgradeError, setUpgradeError] = useState("");

  // Packages from Backend
  const [debaterPackages, setDebaterPackages] = useState<ServicePackageResponse[]>([]);
  const [organizerPackages, setOrganizerPackages] = useState<ServicePackageResponse[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [packagesError, setPackagesError] = useState("");

  // Custom Debate Passes state
  const [customAmountInput, setCustomAmountInput] = useState("25000");
  const [amountValidation, setAmountValidation] = useState<AmountValidationResult>(() =>
    parseCustomAmountVnd("25000")
  );
  const [customQuote, setCustomQuote] = useState<CustomDebatePassesQuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const latestQuoteReqRef = useRef(0);

  // Payment History (PayOS orders)
  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryItemDto[]>([]);
  const [paymentHistoryTotal, setPaymentHistoryTotal] = useState(0);
  const [paymentHistoryTotalPages, setPaymentHistoryTotalPages] = useState(0);
  const [paymentHistoryPage, setPaymentHistoryPage] = useState(1);
  const [paymentSearch, setPaymentSearch] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("");
  const [paymentPurposeFilter, setPaymentPurposeFilter] = useState("");
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [paymentHistoryError, setPaymentHistoryError] = useState("");
  const [selectedPayment, setSelectedPayment] = useState<PaymentHistoryItemDto | null>(null);

  // Usage History & Rewards
  const [usageHistory, setUsageHistory] = useState<PackageUsageHistoryItemDto[]>([]);
  const [usageHistoryError, setUsageHistoryError] = useState("");
  const [walletTransactions, setWalletTransactions] = useState<WalletTransactionItem[]>([]);
  const [walletTxError, setWalletTxError] = useState("");
  const [rewardStatus, setRewardStatus] = useState<RewardStatusResponse | null>(null);
  const [claimingReward, setClaimingReward] = useState(false);
  const [redeemingPass, setRedeemingPass] = useState(false);

  // PayOS & SePay Payment states
  const [sePayEnabled, setSePayEnabled] = useState(false);
  const [sePayBankCode, setSePayBankCode] = useState<string | null>(null);
  const [pendingCheckoutTarget, setPendingCheckoutTarget] = useState<
    | { kind: "package"; pkg: ServicePackageResponse }
    | { kind: "custom"; amountVnd: number; titleLabel: string }
    | null
  >(null);
  const [selectingProvider, setSelectingProvider] = useState<PaymentProvider | null>(null);
  const [activeSePayOrder, setActiveSePayOrder] = useState<PaymentLinkResponse | null>(null);
  const [buyingCode, setBuyingCode] = useState<string | null>(null);
  const [customSubmitting, setCustomSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [paymentSuccessMsg, setPaymentSuccessMsg] = useState("");
  const [paymentPendingMsg, setPaymentPendingMsg] = useState("");
  const [pendingOrderCode, setPendingOrderCode] = useState<string | null>(null);
  const [paymentCancelMsg, setPaymentCancelMsg] = useState("");
  const [checkingOrderCode, setCheckingOrderCode] = useState<string | null>(null);
  const pendingPollTimerRef = useRef<number | null>(null);

  const clearPaymentAlerts = useCallback(() => {
    setPaymentError("");
    setPaymentSuccessMsg("");
    setPaymentPendingMsg("");
    setPendingOrderCode(null);
    setPaymentCancelMsg("");
    if (pendingPollTimerRef.current !== null) {
      window.clearTimeout(pendingPollTimerRef.current);
      pendingPollTimerRef.current = null;
    }
  }, []);

  const loadPaymentHistory = useCallback(
    async (pageOverride?: number) => {
      const targetPage = pageOverride ?? paymentHistoryPage;
      setPaymentHistoryLoading(true);
      setPaymentHistoryError("");
      try {
        const res = await paymentApi.getMyPayments({
          page: targetPage,
          pageSize: 10,
          search: paymentSearch.trim() || undefined,
          status: paymentStatusFilter || undefined,
          purpose: paymentPurposeFilter || undefined,
          workspace,
        });
        if (res?.success && res.data) {
          setPaymentHistory(Array.isArray(res.data.items) ? res.data.items : []);
          setPaymentHistoryTotal(res.data.totalCount ?? 0);
          setPaymentHistoryTotalPages(res.data.totalPages ?? 0);
        } else {
          setPaymentHistoryError(res?.message || "Không thể tải lịch sử thanh toán.");
        }
      } catch {
        setPaymentHistoryError("Không thể kết nối máy chủ để tải lịch sử thanh toán.");
      } finally {
        setPaymentHistoryLoading(false);
      }
    },
    [paymentHistoryPage, paymentSearch, paymentStatusFilter, paymentPurposeFilter, workspace]
  );

  const loadAllData = useCallback(async () => {
    setPackagesLoading(true);
    setPackagesError("");
    setUsageHistoryError("");
    setWalletTxError("");
    try {
      const [debaterRes, organizerRes, usageRes, txRes, rewardRes] = await Promise.all([
        isOrganizer ? Promise.resolve(null) : paymentApi.getServicePackages("DEBATER").catch(() => null),
        isOrganizer ? paymentApi.getServicePackages("ORGANIZER").catch(() => null) : Promise.resolve(null),
        paymentApi.getMyPackageUsageHistory({ page: 1, pageSize: 20 }).catch(() => null),
        isOrganizer ? Promise.resolve(null) : paymentApi.getMyWalletTransactions({ page: 1, pageSize: 20 }).catch(() => null),
        isOrganizer ? Promise.resolve(null) : paymentApi.getRewardStatus().catch(() => null),
      ]);

      if (!isOrganizer) {
        if (debaterRes?.success && Array.isArray(debaterRes.data)) {
          setDebaterPackages(debaterRes.data);
        } else {
          setPackagesError("Không thể tải danh sách gói từ máy chủ.");
        }
      } else {
        if (organizerRes?.success && Array.isArray(organizerRes.data)) {
          setOrganizerPackages(organizerRes.data);
        } else {
          setPackagesError("Không thể tải danh sách gói Ban tổ chức từ máy chủ.");
        }
      }

      if (usageRes?.success && Array.isArray(usageRes.data)) {
        setUsageHistory(
          usageRes.data.filter((item) =>
            isOrganizer ? isOrganizerUsageItem(item) : !isOrganizerUsageItem(item)
          )
        );
      } else if (
        usageRes?.success &&
        usageRes.data &&
        Array.isArray((usageRes.data as unknown as { items?: PackageUsageHistoryItemDto[] }).items)
      ) {
        const items = (usageRes.data as unknown as { items: PackageUsageHistoryItemDto[] }).items;
        setUsageHistory(
          items.filter((item) =>
            isOrganizer ? isOrganizerUsageItem(item) : !isOrganizerUsageItem(item)
          )
        );
      } else if (usageRes === null || !usageRes.success) {
        setUsageHistoryError(
          isOrganizer
            ? "Không thể tải lịch sử sử dụng quyền giải đấu."
            : "Không thể tải lịch sử sử dụng lượt Tranh biện AI."
        );
      }

      if (!isOrganizer) {
        if (txRes?.success && Array.isArray(txRes.data)) {
          setWalletTransactions(txRes.data);
        } else if (
          txRes?.success &&
          txRes.data &&
          Array.isArray((txRes.data as unknown as { items?: WalletTransactionItem[] }).items)
        ) {
          setWalletTransactions((txRes.data as unknown as { items: WalletTransactionItem[] }).items);
        } else if (txRes === null || !txRes.success) {
          setWalletTxError("Không thể tải lịch sử điểm thưởng.");
        }

        if (rewardRes?.success && rewardRes.data) {
          setRewardStatus(rewardRes.data);
        }
      }
    } finally {
      setPackagesLoading(false);
    }
  }, [isOrganizer]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await paymentApi.getProviders?.();
        const sePay = res?.data?.sePay ?? res?.data?.sepay;
        if (active && sePay) {
          setSePayEnabled(Boolean(sePay.enabled));
          setSePayBankCode(sePay.bankCode ?? null);
        }
      } catch {
        // Default to PayOS-only if providers endpoint is unavailable
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activeTab === "payment-history") {
      void loadPaymentHistory();
    }
  }, [activeTab, loadPaymentHistory]);

  useEffect(() => {
    return () => {
      if (pendingPollTimerRef.current !== null) {
        window.clearTimeout(pendingPollTimerRef.current);
      }
    };
  }, []);

  // Quote custom debate passes from Backend whenever on custom tab & amount is valid
  useEffect(() => {
    if (activeTab !== "custom" || !amountValidation.isValid || amountValidation.value === null) {
      setCustomQuote(null);
      setQuoteLoading(false);
      return;
    }

    const amount = amountValidation.value;
    const reqId = ++latestQuoteReqRef.current;
    setQuoteLoading(true);

    const timer = window.setTimeout(() => {
      Promise.resolve(paymentApi.getCustomDebatePassesQuote(amount))
        .then((res) => {
          if (latestQuoteReqRef.current !== reqId) return;
          if (res?.success && res.data) {
            setCustomQuote(res.data);
          } else {
            setCustomQuote(null);
          }
        })
        .catch(() => {
          if (latestQuoteReqRef.current !== reqId) return;
          setCustomQuote(null);
        })
        .finally(() => {
          if (latestQuoteReqRef.current === reqId) {
            setQuoteLoading(false);
          }
        });
    }, 250);

    return () => window.clearTimeout(timer);
  }, [activeTab, amountValidation]);

  // Handle PayOS Redirect / Cancel callback with bounded polling for Pending
  const handleCheckOrderStatus = useCallback(
    async (orderCode: string, isCancelledFromUrl = false, attempt = 0) => {
      setCheckingOrderCode(orderCode);
      if (attempt === 0) {
        clearPaymentAlerts();
      }
      try {
        const res = isCancelledFromUrl
          ? await paymentApi.cancelOrderByOrderCode(orderCode).catch(() =>
              paymentApi.getPaymentStatusByOrderCode(orderCode)
            )
          : await paymentApi.getPaymentStatusByOrderCode(orderCode);

        if (!res?.success || !res.data) {
          setPaymentError("Không thể kiểm tra trạng thái thanh toán từ máy chủ.");
          return;
        }

        const st = res.data;
        const normalized = String(st.status || "").toLowerCase();

        if (st.isCompleted || normalized === "paid" || normalized === "success") {
          setPendingOrderCode(null);
          setPaymentPendingMsg("");
          setPaymentSuccessMsg(
            `Thanh toán thành công${st.packageName ? ` (${st.packageName})` : ""}! Quyền sử dụng đã được cập nhật.`
          );
          await Promise.all([
            refreshEntitlements(),
            refreshBalance(),
            loadAllData(),
            loadPaymentHistory(1),
          ]);
          return;
        }

        if (st.isCancelled || isCancelledFromUrl || normalized === "cancelled") {
          setPendingOrderCode(null);
          setPaymentPendingMsg("");
          setPaymentCancelMsg("Giao dịch PayOS đã bị hủy. Không có khoản phí nào được trừ.");
          void loadPaymentHistory(1);
          return;
        }

        if (normalized === "failed" || normalized === "expired") {
          setPendingOrderCode(null);
          setPaymentPendingMsg("");
          setPaymentError("Giao dịch thanh toán thất bại hoặc đã hết hạn.");
          void loadPaymentHistory(1);
          return;
        }

        setPendingOrderCode(orderCode);
        setPaymentPendingMsg(
          "Giao dịch đang ở trạng thái chờ xác nhận từ PayOS. Vui lòng kiểm tra lại sau giây lát."
        );
        if (attempt < 5) {
          pendingPollTimerRef.current = window.setTimeout(() => {
            void handleCheckOrderStatus(orderCode, false, attempt + 1);
          }, 3000);
        }
      } catch {
        setPaymentError("Lỗi kết nối khi xác minh trạng thái thanh toán.");
      } finally {
        setCheckingOrderCode(null);
      }
    },
    [clearPaymentAlerts, loadAllData, loadPaymentHistory, refreshBalance, refreshEntitlements]
  );

  useEffect(() => {
    const orderCode = searchParams.get("orderCode");
    const cancelParam = searchParams.get("cancel");
    const statusParam = searchParams.get("status");
    const payosRoute = searchParams.get("payos_route");

    if (orderCode) {
      const isCancel =
        cancelParam === "true" ||
        statusParam === "CANCELLED" ||
        payosRoute === "cancel";
      void handleCheckOrderStatus(orderCode, isCancel);
      const next = new URLSearchParams(searchParams);
      next.delete("orderCode");
      next.delete("cancel");
      next.delete("status");
      next.delete("payos_route");
      next.delete("code");
      next.delete("id");
      setSearchParams(next, { replace: true });
    } else if (cancelParam === "true" || payosRoute === "cancel") {
      clearPaymentAlerts();
      setPaymentCancelMsg("Bạn đã hủy thao tác thanh toán trên PayOS.");
    }
  }, [searchParams, setSearchParams, handleCheckOrderStatus, clearPaymentAlerts]);

  const handleTabChange = (tab: PaymentsTab) => {
    const normalized = normalizeTab(tab, isOrganizer);
    setActiveTab(normalized);
    const next = new URLSearchParams(searchParams);
    next.set("tab", normalized);
    setSearchParams(next, { replace: true });
  };

  const executePackagePurchase = async (
    pkg: ServicePackageResponse,
    provider?: PaymentProvider
  ) => {
    clearPaymentAlerts();
    setBuyingCode(pkg.packageCode);
    try {
      try {
        sessionStorage.setItem("adpp_payos_return_workspace", workspace);
      } catch {
        // Ignore storage errors
      }
      const res = await paymentApi.purchasePackage(
        provider
          ? {
              packageCode: pkg.packageCode,
              frontendOrigin: window.location.origin,
              provider,
            }
          : {
              packageCode: pkg.packageCode,
              frontendOrigin: window.location.origin,
            }
      );
      if (res?.success && res.data?.provider === "SePay") {
        setPendingCheckoutTarget(null);
        setActiveSePayOrder(res.data);
        void loadPaymentHistory();
        return;
      }
      const checkoutUrl = res?.data?.checkoutUrl || res?.data?.paymentUrl;
      if (res?.success && checkoutUrl) {
        window.location.href = checkoutUrl;
        return;
      }
      setPaymentError(res?.message || "Không thể tạo liên kết thanh toán.");
    } catch (err: unknown) {
      const e = err as { message?: string };
      setPaymentError(e?.message || "Không thể khởi tạo thanh toán.");
    } finally {
      setBuyingCode(null);
    }
  };

  const executeCustomPassesPurchase = async (
    amountVnd: number,
    provider?: PaymentProvider
  ) => {
    clearPaymentAlerts();
    setCustomSubmitting(true);
    try {
      try {
        sessionStorage.setItem("adpp_payos_return_workspace", "debater");
      } catch {
        // Ignore storage errors
      }
      const res = await paymentApi.createCustomDebatePasses(
        provider
          ? {
              amountVnd,
              frontendOrigin: window.location.origin,
              provider,
            }
          : {
              amountVnd,
              frontendOrigin: window.location.origin,
            }
      );
      if (res?.success && res.data?.provider === "SePay") {
        setPendingCheckoutTarget(null);
        setActiveSePayOrder(res.data);
        void loadPaymentHistory();
        return;
      }
      const checkoutUrl = res?.data?.checkoutUrl || res?.data?.paymentUrl;
      if (res?.success && checkoutUrl) {
        window.location.href = checkoutUrl;
        return;
      }
      setPaymentError(res?.message || "Không thể tạo thanh toán mua lượt tự do.");
    } catch (err: unknown) {
      const e = err as { message?: string };
      setPaymentError(e?.message || "Không thể khởi tạo thanh toán.");
    } finally {
      setCustomSubmitting(false);
    }
  };

  const handlePurchasePackage = async (pkg: ServicePackageResponse) => {
    if (sePayEnabled) {
      clearPaymentAlerts();
      setPendingCheckoutTarget({ kind: "package", pkg });
      return;
    }
    await executePackagePurchase(pkg);
  };

  const handleCustomPassesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearPaymentAlerts();
    if (!amountValidation.isValid || amountValidation.value === null) return;
    if (sePayEnabled) {
      const passes = customQuote?.grantedPasses ?? Math.floor(amountValidation.value / PASS_UNIT_PRICE_VND);
      setPendingCheckoutTarget({
        kind: "custom",
        amountVnd: amountValidation.value,
        titleLabel: `Mua ${passes} lượt AI Debate tự do`,
      });
      return;
    }
    await executeCustomPassesPurchase(amountValidation.value);
  };

  const handleProviderSelected = async (provider: PaymentProvider) => {
    if (!pendingCheckoutTarget) return;
    setSelectingProvider(provider);
    try {
      if (pendingCheckoutTarget.kind === "package") {
        await executePackagePurchase(pendingCheckoutTarget.pkg, provider);
      } else {
        await executeCustomPassesPurchase(pendingCheckoutTarget.amountVnd, provider);
      }
    } finally {
      setSelectingProvider(null);
    }
  };

  const handleUpgradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpgradeError("");
    if (!upgradePhone.trim()) {
      setUpgradeError("Vui lòng nhập số điện thoại liên hệ.");
      return;
    }
    if (upgradeOrgType !== "Individual" && !upgradeOrgName.trim()) {
      setUpgradeError("Vui lòng nhập tên trường học hoặc tổ chức.");
      return;
    }

    if (!upgradeToOrganizer) {
      setUpgradeError("Chức năng nâng cấp chưa sẵn sàng.");
      return;
    }

    setUpgradeSubmitting(true);
    try {
      const upRes = await upgradeToOrganizer({
        phoneNumber: upgradePhone.trim(),
        organizationType: upgradeOrgType,
        organizationName: upgradeOrgType === "Individual" ? undefined : upgradeOrgName.trim(),
      });
      if (!upRes?.success) {
        setUpgradeError(upRes?.message || "Không thể nâng cấp quyền Người tổ chức lúc này. Vui lòng thử lại.");
        return;
      }
      setShowUpgradeModal(false);
      navigate("/organizer/payments");
    } finally {
      setUpgradeSubmitting(false);
    }
  };

  const handleCustomAmountChange = (raw: string) => {
    clearPaymentAlerts();
    setCustomAmountInput(raw);
    setAmountValidation(parseCustomAmountVnd(raw));
  };

  const handleClaimReward = async () => {
    setClaimingReward(true);
    try {
      const res = await paymentApi.claimDailyLoginReward();
      if (res?.success) {
        await refreshBalance();
        const statusRes = await paymentApi.getRewardStatus().catch(() => null);
        if (statusRes?.success && statusRes.data) setRewardStatus(statusRes.data);
        setPaymentSuccessMsg("Đã nhận Điểm thưởng đăng nhập hàng ngày!");
      }
    } catch {
      setPaymentError("Không thể nhận điểm thưởng lúc này.");
    } finally {
      setClaimingReward(false);
    }
  };

  const redeemCost = rewardStatus?.redeemDebatePassCost ?? 200;

  const handleRedeemDebatePass = async () => {
    clearPaymentAlerts();
    setRedeemingPass(true);
    try {
      const res = await paymentApi.redeemDebatePass(1);
      if (res?.success && res.data) {
        await Promise.all([refreshBalance(), refreshEntitlements(), loadAllData()]);
        setPaymentSuccessMsg(
          `Đã quy đổi thành công ${res.data.passesGranted} lượt Tranh biện AI (-${res.data.pointsSpent} điểm thưởng)!`
        );
      } else {
        setPaymentError(res?.message || "Không thể quy đổi điểm thưởng lúc này.");
      }
    } catch (err: unknown) {
      const e = err as { message?: string; response?: { data?: { message?: string } } };
      setPaymentError(e.response?.data?.message || e.message || "Không thể quy đổi điểm thưởng lúc này.");
    } finally {
      setRedeemingPass(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <AppPageHeader
        eyebrow={isOrganizer ? "Gói tổ chức & Thanh toán" : "Gói dịch vụ & Điểm thưởng"}
        title={isOrganizer ? "Quyền tạo giải & Gói Ban tổ chức" : "Gói Tranh biện AI & Điểm thưởng"}
        subtitle={
          isOrganizer
            ? "Quản lý quyền tạo cuộc thi theo quy mô (Nhỏ / Trung bình / Lớn), thanh toán PayOS và lịch sử sử dụng."
            : "Mua gói lượt Tranh biện AI, mua lượt tự do bằng VNĐ qua PayOS và nhận Điểm thưởng hàng ngày."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isOrganizer && returnTo && (
              <Link
                to={returnTo}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#172554] px-4 text-xs font-semibold text-white hover:bg-indigo-700 transition"
              >
                <span>Quay lại tạo giải</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                void loadAllData();
                void loadPaymentHistory();
                void refreshEntitlements();
                void refreshBalance();
              }}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Làm mới
            </button>
          </div>
        }
      />

      {/* Payment Status Banners */}
      {paymentSuccessMsg && (
        <div
          role="status"
          data-toast="success"
          className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/40 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{paymentSuccessMsg}</span>
          </div>
          <button type="button" onClick={() => setPaymentSuccessMsg("")} aria-label="Đóng thông báo">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {paymentCancelMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/40 px-4 py-3 text-sm font-medium text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
            <span>{paymentCancelMsg}</span>
          </div>
          <button type="button" onClick={() => setPaymentCancelMsg("")} aria-label="Đóng thông báo">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {paymentPendingMsg && (
        <div
          role="status"
          data-toast="info"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 dark:border-sky-800/60 dark:bg-sky-950/40 px-4 py-3 text-sm font-medium text-sky-900 dark:text-sky-200"
        >
          <div className="flex items-center gap-2.5">
            <Clock className="h-5 w-5 shrink-0 text-sky-600" />
            <span>{paymentPendingMsg}</span>
          </div>
          <div className="flex items-center gap-2">
            {pendingOrderCode && (
              <button
                type="button"
                onClick={() => void handleCheckOrderStatus(pendingOrderCode, false, 0)}
                className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <RefreshCw className="h-3 w-3" />
                Kiểm tra lại trạng thái
              </button>
            )}
            <button type="button" onClick={() => setPaymentPendingMsg("")} aria-label="Đóng thông báo">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {paymentError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 dark:border-rose-800/60 dark:bg-rose-950/40 px-4 py-3 text-sm font-medium text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{paymentError}</span>
          </div>
          <button type="button" onClick={() => setPaymentError("")} aria-label="Đóng thông báo">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {checkingOrderCode && (
        <div className="flex items-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <span>Đang đồng bộ trạng thái đơn hàng #{checkingOrderCode} từ PayOS...</span>
        </div>
      )}

      {/* Account Resource Overview separated by workspace */}
      <AccountResourceOverview
        variant="payments"
        workspace={workspace}
        onOpenPaymentTab={handleTabChange}
      />

      {/* Daily Login Reward Quick Banner (Debater workspace only) */}
      {!isOrganizer && rewardStatus?.canClaimDailyLogin && (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-800/50 dark:bg-emerald-950/30">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600/15 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              <Gift className="h-5 w-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                  Điểm danh hôm nay nhận +{rewardStatus.dailyLoginAmount} điểm thưởng
                </p>
                {(rewardStatus.currentStreak ?? 0) > 0 && (
                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                    Chuỗi {rewardStatus.currentStreak} ngày
                  </span>
                )}
              </div>
              <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                Đủ <strong>{redeemCost} điểm</strong> đổi 1 lượt Tranh biện AI • Từ ngày thứ 2 liên tiếp nhận <strong>+200 điểm/ngày</strong>.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={claimingReward}
            onClick={handleClaimReward}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
          >
            <Gift className="h-3.5 w-3.5" />
            {claimingReward ? "Đang nhận..." : `Nhận +${rewardStatus.dailyLoginAmount} điểm`}
          </button>
        </div>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Danh mục gói dịch vụ và lịch sử"
        className="flex flex-wrap gap-2 border-b border-slate-200/80 pb-3 dark:border-slate-800"
      >
        {(isOrganizer
          ? ([
              { id: "organizer", label: "Gói Ban tổ chức", Icon: Trophy },
              { id: "payment-history", label: "Lịch sử thanh toán", Icon: Receipt },
              { id: "usage-history", label: "Lịch sử sử dụng quyền", Icon: History },
            ] as const)
          : ([
              { id: "debater", label: "Gói Người tranh biện", Icon: Sparkles },
              { id: "custom", label: "Mua lượt tự do", Icon: CreditCard },
              { id: "payment-history", label: "Lịch sử thanh toán", Icon: Receipt },
              { id: "usage-history", label: "Lịch sử sử dụng", Icon: History },
              { id: "rewards", label: "Điểm thưởng", Icon: Coins },
            ] as const)
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabChange(id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                active
                  ? "bg-[#172554] text-white shadow-sm dark:bg-indigo-600"
                  : "bg-white text-slate-600 border border-slate-200 hover:border-indigo-300 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DEBATER PACKAGES */}
      {activeTab === "debater" && (
        <div className="space-y-4">
          {packagesLoading ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-56 animate-pulse rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
                />
              ))}
            </div>
          ) : packagesError && debaterPackages.length === 0 ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
              {packagesError}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {debaterPackages.map((pkg) => {
                const perPass =
                  pkg.grantedUses > 0 ? Math.round(pkg.priceVnd / pkg.grantedUses) : pkg.priceVnd;
                const isPopular = pkg.packageCode.includes("STANDARD");
                return (
                  <div
                    key={pkg.packageCode}
                    data-testid={`debater-pkg-${pkg.packageCode}`}
                    className={`flex flex-col justify-between rounded-3xl border p-6 transition-all hover:shadow-lg ${
                      isPopular
                        ? "border-indigo-400 bg-indigo-50/50 shadow-md dark:border-indigo-600 dark:bg-indigo-950/30"
                        : "border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-indigo-100 px-3 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                          {pkg.packageCode}
                        </span>
                        {isPopular && (
                          <span className="rounded-full bg-[#172554] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                            Phổ biến
                          </span>
                        )}
                      </div>
                      <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
                        {pkg.packageName}
                      </h3>
                      <p className="mt-2 text-3xl font-bold tabular-nums text-[#172554] dark:text-cyan-300">
                        {pkg.priceVnd.toLocaleString("vi-VN")}đ
                      </p>
                      <p className="mt-1 text-sm font-semibold text-indigo-600 dark:text-indigo-300">
                        {pkg.grantedUses} lượt Tranh biện AI
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Trung bình ~{perPass.toLocaleString("vi-VN")}đ / lượt
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={buyingCode !== null}
                      onClick={() => void handlePurchasePackage(pkg)}
                      className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#172554] px-5 py-3 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {buyingCode === pkg.packageCode ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          <span>Đang xử lý...</span>
                        </>
                      ) : (
                        <>
                          <span>Thanh toán</span>
                          <ExternalLink className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CUSTOM DEBATE PASSES */}
      {activeTab === "custom" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCustomPassesSubmit}
            className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7 space-y-5"
          >
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                Mua lượt Tranh biện AI tự do theo VNĐ
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Đơn giá 2.500đ = 1 lượt. Tối thiểu 10.000đ, tối đa 1.000.000đ, chia hết cho 2.500đ.
              </p>
            </div>

            <div>
              <label
                htmlFor="custom-amount-vnd"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Số tiền thanh toán (VNĐ)
              </label>
              <input
                id="custom-amount-vnd"
                type="text"
                inputMode="numeric"
                value={customAmountInput}
                onChange={(e) => handleCustomAmountChange(e.target.value)}
                placeholder="Ví dụ: 25000"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base font-semibold tabular-nums text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              {!amountValidation.isValid && amountValidation.error && (
                <p role="alert" className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {amountValidation.error}
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {QUICK_AMOUNTS_VND.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => handleCustomAmountChange(String(amt))}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {amt.toLocaleString("vi-VN")}đ ({amt / PASS_UNIT_PRICE_VND} lượt)
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={!amountValidation.isValid || quoteLoading || customSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#172554] px-6 py-3.5 text-sm font-semibold text-white shadow-md transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {customSubmitting ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Đang tạo đơn...</span>
                </>
              ) : (
                <>
                  <span>Thanh toán</span>
                  <ExternalLink className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {/* Official Backend Quote Summary */}
          <div className="rounded-3xl border border-indigo-200/80 bg-indigo-50/60 p-6 dark:border-indigo-800/50 dark:bg-indigo-950/30 lg:col-span-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Báo giá chính thức từ hệ thống
                </h4>
                <AdppMascot mood="evaluation" size="xs" />
              </div>

              {quoteLoading ? (
                <div className="flex items-center gap-2 py-4 text-xs text-indigo-700 dark:text-indigo-300">
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Đang lấy báo giá từ hệ thống...</span>
                </div>
              ) : customQuote && amountValidation.isValid ? (
                <div className="space-y-3 rounded-2xl bg-white p-4 shadow-xs dark:bg-slate-900">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Số tiền nhập</span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                      {customQuote.amountVnd.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">Đơn giá mỗi lượt</span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                      {customQuote.unitPriceVnd.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-2.5 text-sm dark:border-slate-800">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Số lượt nhận
                    </span>
                    <span className="font-bold tabular-nums text-indigo-600 dark:text-cyan-400">
                      {customQuote.grantedPasses} lượt Tranh biện AI
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-white/80 p-4 text-xs text-slate-500 dark:bg-slate-900/80 dark:text-slate-400">
                  Nhập số tiền hợp lệ để xem báo giá chính thức từ hệ thống.
                </div>
              )}
            </div>

            <div className="mt-4 flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Lượt chỉ được cấp vào tài khoản sau khi PayOS xác nhận thanh toán thành công.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ORGANIZER PACKAGES */}
      {activeTab === "organizer" && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Gói Ban tổ chức cấp quyền khởi tạo giải đấu theo quy mô. Không dùng chung hoặc trộn lẫn với lượt Tranh biện AI. Tham gia thi đấu trong giải luôn miễn phí.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {organizerPackages.map((pkg) => {
              const scale = (pkg.competitionScale || "").toUpperCase();
              const scaleDesc =
                SCALE_DESCRIPTIONS[scale] || "Quy mô theo cấu hình gói từ hệ thống";
              const isHighlighted =
                Boolean(highlightScale) &&
                (scale === highlightScale || pkg.packageCode.toUpperCase().includes(highlightScale));
              return (
                <div
                  key={pkg.packageCode}
                  data-testid={`organizer-pkg-${pkg.packageCode}`}
                  className={`flex flex-col justify-between rounded-3xl border bg-white p-6 shadow-xs transition hover:shadow-lg dark:bg-slate-900 ${
                    isHighlighted
                      ? "border-amber-500 ring-2 ring-amber-400/50 dark:border-amber-400"
                      : "border-amber-200/80 dark:border-slate-800"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-amber-100 px-3 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        {scale || pkg.packageCode}
                      </span>
                      {isHighlighted ? (
                        <span className="rounded-full bg-amber-600 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                          Gói đề xuất
                        </span>
                      ) : (
                        <Trophy className="h-4 w-4 text-amber-500" />
                      )}
                    </div>
                    <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
                      {pkg.packageName}
                    </h3>
                    <p className="mt-2 text-3xl font-bold tabular-nums text-[#172554] dark:text-amber-300">
                      {pkg.priceVnd.toLocaleString("vi-VN")}đ
                    </p>
                    <p className="mt-1 text-sm font-semibold text-amber-700 dark:text-amber-300">
                      {pkg.grantedUses} quyền tạo giải ({scale})
                    </p>
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                      {scaleDesc}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={buyingCode !== null}
                    onClick={() => void handlePurchasePackage(pkg)}
                    className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-amber-600 px-5 py-3 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-60"
                  >
                    {buyingCode === pkg.packageCode ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>Đang xử lý...</span>
                      </>
                    ) : (
                      <>
                        <span>Mua gói Ban tổ chức</span>
                        <ExternalLink className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: PAYMENT HISTORY (PayOS orders) */}
      {activeTab === "payment-history" && (
        <div className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                Lịch sử thanh toán
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Theo dõi các đơn hàng mua gói Người tranh biện, lượt tự do và gói Ban tổ chức bằng VNĐ.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadPaymentHistory()}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${paymentHistoryLoading ? "animate-spin" : ""}`} />
              <span>Tải lại</span>
            </button>
          </div>

          {/* Filter Bar */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={paymentSearch}
                onChange={(e) => {
                  setPaymentSearch(e.target.value);
                  setPaymentHistoryPage(1);
                }}
                placeholder="Tìm mã đơn hàng hoặc tên gói..."
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <select
              aria-label="Lọc trạng thái thanh toán"
              value={paymentStatusFilter}
              onChange={(e) => {
                setPaymentStatusFilter(e.target.value);
                setPaymentHistoryPage(1);
              }}
              className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="Paid">Thành công</option>
              <option value="Pending">Chờ thanh toán</option>
              <option value="Cancelled">Đã hủy</option>
              <option value="Failed">Thất bại</option>
              <option value="Expired">Hết hạn</option>
            </select>

            <select
              aria-label="Lọc loại sản phẩm"
              value={paymentPurposeFilter}
              onChange={(e) => {
                setPaymentPurposeFilter(e.target.value);
                setPaymentHistoryPage(1);
              }}
              className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Tất cả sản phẩm</option>
              <option value="DEBATER_PACKAGE">Gói Người tranh biện</option>
              <option value="CUSTOM_DEBATE_PASSES">Mua lượt tự do</option>
              <option value="ORGANIZER_PACKAGE">Gói Ban tổ chức</option>
            </select>
          </div>

          {paymentHistoryLoading ? (
            <div className="space-y-3 py-2">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : paymentHistoryError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-300">
              <span>{paymentHistoryError}</span>
              <button
                type="button"
                onClick={() => void loadPaymentHistory()}
                className="rounded-full bg-rose-600 px-3 py-1 font-semibold text-white hover:bg-rose-700"
              >
                Thử lại
              </button>
            </div>
          ) : paymentHistory.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
              <AdppMascot mood="welcome" size="sm" />
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                Bạn chưa có giao dịch thanh toán nào.
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Khám phá các gói luyện tập Tranh biện AI hoặc gói Ban tổ chức để bắt đầu.
              </p>
              <button
                type="button"
                onClick={() => handleTabChange("debater")}
                className="mt-4 rounded-full bg-[#172554] px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-600"
              >
                Xem các gói Người tranh biện
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800">
                      <th className="py-3 pr-3">Mã giao dịch</th>
                      <th className="py-3 pr-3">Sản phẩm đã mua</th>
                      <th className="py-3 pr-3">Số tiền</th>
                      <th className="py-3 pr-3">Ngày tạo / Thanh toán</th>
                      <th className="py-3 pr-3">Trạng thái</th>
                      <th className="py-3 text-right">Chi tiết</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {paymentHistory.map((item) => {
                      const statusInfo = formatPaymentStatus(item.status);
                      return (
                        <tr
                          key={item.paymentId}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-3 pr-3 font-mono font-semibold text-slate-900 dark:text-white">
                            <span>#{item.providerOrderCode}</span>
                            <span
                              className={`ml-1.5 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold font-sans ${
                                item.provider === "SePay"
                                  ? "bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {item.provider || "PayOS"}
                            </span>
                          </td>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {formatPaymentPurposeLabel(item)}
                            </p>
                            {item.purchasedUses ? (
                              <p className="text-[11px] text-slate-500">
                                {item.entitlementType === "ORGANIZER_RIGHT"
                                  ? `${item.purchasedUses} quyền (${item.competitionScale || "SMALL"})`
                                  : `${item.purchasedUses} lượt Tranh biện AI`}
                              </p>
                            ) : null}
                          </td>
                          <td className="py-3 pr-3 font-bold tabular-nums text-[#172554] dark:text-cyan-300">
                            {formatVnd(item.amount)}
                          </td>
                          <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                            <p>{new Date(item.createdAt).toLocaleString("vi-VN")}</p>
                            {item.paidAt && (
                              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                                TT: {new Date(item.paidAt).toLocaleString("vi-VN")}
                              </p>
                            )}
                          </td>
                          <td className="py-3 pr-3">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusInfo.badgeClass}`}
                            >
                              {statusInfo.label}
                            </span>
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedPayment(item)}
                              className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Chi tiết</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Transaction Cards */}
              <div className="space-y-3 md:hidden">
                {paymentHistory.map((item) => {
                  const statusInfo = formatPaymentStatus(item.status);
                  return (
                    <div
                      key={item.paymentId}
                      className="rounded-2xl border border-slate-200/80 p-4 dark:border-slate-800"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-[11px] font-semibold text-slate-500">
                            #{item.providerOrderCode}{" "}
                            <span
                              className={`ml-1 inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-bold font-sans ${
                                item.provider === "SePay"
                                  ? "bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {item.provider || "PayOS"}
                            </span>
                          </p>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {formatPaymentPurposeLabel(item)}
                          </p>
                        </div>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${statusInfo.badgeClass}`}
                        >
                          {statusInfo.label}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="font-bold tabular-nums text-[#172554] dark:text-cyan-300">
                          {formatVnd(item.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedPayment(item)}
                          className="font-semibold text-indigo-600 dark:text-cyan-400"
                        >
                          Xem chi tiết
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {paymentHistoryTotalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <span className="text-slate-500">
                    Trang {paymentHistoryPage} / {paymentHistoryTotalPages} ({paymentHistoryTotal} giao dịch)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={paymentHistoryPage <= 1}
                      onClick={() => setPaymentHistoryPage((p) => Math.max(1, p - 1))}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 disabled:opacity-40 dark:border-slate-700"
                      aria-label="Trang trước"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={paymentHistoryPage >= paymentHistoryTotalPages}
                      onClick={() =>
                        setPaymentHistoryPage((p) => Math.min(paymentHistoryTotalPages, p + 1))
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 disabled:opacity-40 dark:border-slate-700"
                      aria-label="Trang sau"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 5: ENTITLEMENT USAGE HISTORY */}
      {activeTab === "usage-history" && (
        <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                {isOrganizer ? "Lịch sử sử dụng quyền giải đấu" : "Lịch sử sử dụng lượt Tranh biện"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isOrganizer
                  ? "Ghi nhận từng quyền tạo cuộc thi đã sử dụng theo quy mô giải."
                  : "Ghi nhận từng lượt Tranh biện (AI & P2P) đã tiêu hao hoặc hoàn trả."}
              </p>
            </div>
          </div>

          {usageHistoryError ? (
            <div className="mt-4 flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-300">
              <span>{usageHistoryError}</span>
              <button
                type="button"
                onClick={() => void loadAllData()}
                className="rounded-full bg-rose-600 px-3 py-1 font-semibold text-white"
              >
                Thử lại
              </button>
            </div>
          ) : usageHistory.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
              <AdppMascot mood="evaluation" size="sm" />
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                Chưa có lịch sử sử dụng lượt tranh biện hoặc quyền tổ chức.
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Khi bạn bắt đầu phiên tranh biện (AI/P2P) hoặc khởi tạo giải đấu mới, biến động lượt và quyền sẽ hiển thị tại đây.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {usageHistory.map((raw) => {
                const item = formatPackageUsageItem(raw);
                const isComp = item.resourceLabel === "Quyền tổ chức";
                const isP2p = item.resourceLabel === "Lượt Tranh biện P2P";
                return (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${
                          item.isRefunded
                            ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                            : isComp
                              ? "bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400"
                              : isP2p
                                ? "bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400"
                                : "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-cyan-400"
                        }`}
                      >
                        {item.isRefunded ? (
                          <RotateCcw className="h-4 w-4" />
                        ) : isComp ? (
                          <Trophy className="h-4 w-4" />
                        ) : isP2p ? (
                          <Users className="h-4 w-4" />
                        ) : (
                          <Bot className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.subtitle} • {item.packageLabel} •{" "}
                          {new Date(item.createdAt).toLocaleString("vi-VN")}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span
                        className={`block text-xs sm:text-sm font-bold tabular-nums ${
                          item.isRefunded
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {item.deltaText}
                      </span>
                      <span className="text-[10px] font-medium text-slate-500">
                        {item.statusLabel}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* TAB 6: REWARD POINTS & LEGACY WALLET HISTORY */}
      {activeTab === "rewards" && (
        <div className="space-y-5">
          {/* Block 1: Balance Summary & Pass Redemption */}
          <div className="grid grid-cols-1 gap-4 rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs lg:grid-cols-12 lg:items-center dark:border-slate-800 dark:bg-slate-900">
            <div className="space-y-3 lg:col-span-7">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                  <Coins className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                    Ví Điểm thưởng
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tích lũy qua điểm danh hàng ngày để đổi lượt Tranh biện AI miễn phí
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {balance !== null ? balance.toLocaleString("vi-VN") : "0"}
                </span>
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  điểm khả dụng
                </span>
              </div>

              {!isOrganizer && (
                <div className="max-w-md space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      {(balance ?? 0) >= redeemCost
                        ? "Đã đủ điểm quy đổi 1 lượt Tranh biện AI"
                        : `Còn thiếu ${Math.max(0, redeemCost - (balance ?? 0)).toLocaleString("vi-VN")} điểm để đổi 1 lượt`}
                    </span>
                    <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {Math.min(balance ?? 0, redeemCost).toLocaleString("vi-VN")}/{redeemCost.toLocaleString("vi-VN")}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                      style={{ width: `${Math.min(100, Math.round(((balance ?? 0) / Math.max(1, redeemCost)) * 100))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {!isOrganizer && (
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-4 lg:col-span-5 dark:border-emerald-800/50 dark:bg-emerald-950/25">
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                    Quy đổi điểm thưởng
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {redeemCost.toLocaleString("vi-VN")} điểm = 1 lượt Tranh biện AI
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Lượt đổi được cộng trực tiếp vào tài khoản và dùng ngay trong phòng luyện tập.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={redeemingPass || (balance ?? 0) < redeemCost}
                  onClick={() => void handleRedeemDebatePass()}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  {redeemingPass
                    ? "Đang quy đổi..."
                    : `Đổi ${redeemCost} điểm → 1 lượt Tranh biện AI`}
                </button>
              </div>
            )}
          </div>

          {/* Block 2: Weekly 7-day Daily Login Streak */}
          {!isOrganizer && rewardStatus && (rewardStatus.weeklySteps?.length ?? 0) > 0 && (
            <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                      Chuỗi điểm danh tuần
                    </h4>
                    <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                      Chuỗi hiện tại: {rewardStatus.currentStreak ?? 0} ngày
                    </span>
                  </div>
                </div>

                {rewardStatus.canClaimDailyLogin ? (
                  <button
                    type="button"
                    disabled={claimingReward}
                    onClick={handleClaimReward}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <Gift className="h-3.5 w-3.5" />
                    {claimingReward ? "Đang nhận..." : `Điểm danh +${rewardStatus.dailyLoginAmount} điểm`}
                  </button>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 sm:self-auto dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                    ✓ Đã điểm danh hôm nay
                  </span>
                )}
              </div>

              {/* Clean, scannable daily check-in rules */}
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Ngày 1: <strong className="text-slate-900 dark:text-white">+100 điểm</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <span className="h-2 w-2 rounded-full bg-blue-500" />
                  Từ ngày 2 liên tiếp: <strong className="text-slate-900 dark:text-white">+200 điểm/ngày</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <span className="h-2 w-2 rounded-full bg-amber-500" />
                  Bỏ lỡ 1 ngày sẽ đặt lại chuỗi về ngày 1
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                {rewardStatus.weeklySteps!.map((step) => (
                  <div
                    key={step.day}
                    className={`flex flex-col items-center justify-between rounded-2xl border px-2.5 py-3 text-center transition-all ${
                      step.claimed
                        ? "border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:text-emerald-200"
                        : step.isToday
                          ? "border-blue-400 bg-blue-50/50 text-blue-950 ring-2 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-100"
                          : "border-slate-200/80 bg-slate-50/70 text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400"
                    }`}
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
                      Ngày {step.day}
                    </span>
                    <span className="my-1.5 text-base font-extrabold tabular-nums">
                      +{step.amount}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        step.claimed
                          ? "bg-emerald-600/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
                          : step.isToday
                            ? "bg-blue-600/15 text-blue-700 dark:bg-blue-400/20 dark:text-blue-300"
                            : "text-slate-400 dark:text-slate-500"
                      }`}
                    >
                      {step.claimed ? "✓ Đã nhận" : step.isToday ? "Hôm nay" : "Chưa mở"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Block 3: Reward Points History */}
          <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                  Lịch sử biến động điểm thưởng
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Theo dõi các lần điểm danh, quy đổi lượt và hoàn điểm
                </p>
              </div>
              {walletTransactions.length > 0 && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {walletTransactions.length} giao dịch
                </span>
              )}
            </div>

          {walletTxError ? (
            <div className="mt-4 flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-300">
              <span>{walletTxError}</span>
              <button
                type="button"
                onClick={() => void loadAllData()}
                className="rounded-full bg-rose-600 px-3 py-1 font-semibold text-white"
              >
                Thử lại
              </button>
            </div>
          ) : walletTransactions.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-800">
              <AdppMascot mood="coaching" size="sm" />
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                Chưa có biến động điểm thưởng nào.
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Điểm danh hàng ngày hoặc sử dụng Gợi ý AI trong phòng tranh biện để xem lịch sử tại đây.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {walletTransactions.map((raw) => {
                const tx = formatWalletTransaction(raw);
                return (
                  <li key={tx.id} className="flex items-center justify-between gap-3 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ${
                          tx.category === "hint"
                            ? "bg-cyan-50 text-cyan-600 dark:bg-cyan-950/40 dark:text-cyan-400"
                            : tx.category === "refund"
                              ? "bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400"
                              : tx.isLegacyCredit
                                ? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                : "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                        }`}
                      >
                        {tx.category === "hint" ? (
                          <Lightbulb className="h-4 w-4" />
                        ) : tx.category === "refund" ? (
                          <RotateCcw className="h-4 w-4" />
                        ) : tx.isLegacyCredit ? (
                          <Bot className="h-4 w-4" />
                        ) : (
                          <Gift className="h-4 w-4" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                            {tx.title}
                          </p>
                          {tx.isLegacyCredit && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              Dữ liệu Credit cũ
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tx.subtitle} • {new Date(tx.createdAt).toLocaleString("vi-VN")}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span
                        className={`block text-xs sm:text-sm font-bold tabular-nums ${
                          tx.isPositive
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {tx.displayDelta} {tx.unitLabel}
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        Số dư sau: {tx.balanceAfter.toLocaleString("vi-VN")}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          </div>
        </div>
      )}

      {/* CTA to become or switch to Organizer (only shown in Debater workspace) */}
      {!isOrganizer && (
        <div
          data-testid="debater-organizer-cta"
          className="flex flex-col justify-between gap-4 rounded-3xl border border-amber-200/80 bg-gradient-to-r from-amber-50/80 via-white to-indigo-50/60 p-5 shadow-xs dark:border-amber-800/40 dark:from-amber-950/20 dark:via-slate-900 dark:to-indigo-950/20 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {canUseOrganizer ? "Quản lý gói Người tổ chức (Organizer)" : "Bạn muốn tổ chức giải đấu tranh biện?"}
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {canUseOrganizer
                  ? "Tài khoản của bạn đã có quyền Người tổ chức. Truy cập khu vực Organizer để mua và quản lý quyền tạo giải."
                  : "Đăng ký thêm quyền Ban tổ chức để mở khóa tạo giải đấu, quản lý đội thi và mua các gói quy mô Nhỏ / Trung bình / Lớn."}
              </p>
            </div>
          </div>

          {canUseOrganizer ? (
            <Link
              to="/organizer/payments"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-amber-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700"
            >
              <span>Đến Gói Ban tổ chức</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => {
                setUpgradeError("");
                setShowUpgradeModal(true);
              }}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#172554] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <span>Trở thành Người tổ chức</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {/* Upgrade to Organizer Modal */}
      {showUpgradeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Đăng ký thêm quyền Người tổ chức"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Trở thành Người tổ chức
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Quyền Người tranh biện, lượt Tranh biện AI và Điểm thưởng hiện tại của bạn vẫn được giữ nguyên.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUpgradeModal(false)}
                aria-label="Đóng"
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleUpgradeSubmit} className="mt-5 space-y-4">
              {upgradeError && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                  {upgradeError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Số điện thoại liên hệ *
                </label>
                <input
                  type="tel"
                  required
                  value={upgradePhone}
                  onChange={(e) => setUpgradePhone(e.target.value)}
                  placeholder="0901234567"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Loại hình tổ chức *
                </label>
                <select
                  value={upgradeOrgType}
                  onChange={(e) => setUpgradeOrgType(e.target.value as OrganizationType)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="School">Trường học</option>
                  <option value="Club">Câu lạc bộ / Đội nhóm</option>
                  <option value="Enterprise">Tổ chức / Doanh nghiệp</option>
                  <option value="Individual">Cá nhân</option>
                </select>
              </div>

              {upgradeOrgType !== "Individual" && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tên trường học / tổ chức *
                  </label>
                  <input
                    type="text"
                    required
                    value={upgradeOrgName}
                    onChange={(e) => setUpgradeOrgName(e.target.value)}
                    placeholder="VD: Đại học FPT"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUpgradeModal(false)}
                  className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={upgradeSubmitting}
                  className="inline-flex items-center gap-2 rounded-full bg-[#172554] px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {upgradeSubmitting ? "Đang xử lý..." : "Xác nhận nâng cấp"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PaymentProviderModal
        isOpen={Boolean(pendingCheckoutTarget)}
        onClose={() => {
          if (!selectingProvider) setPendingCheckoutTarget(null);
        }}
        titleLabel={
          pendingCheckoutTarget?.kind === "package"
            ? pendingCheckoutTarget.pkg.packageName
            : pendingCheckoutTarget?.titleLabel || ""
        }
        amountVnd={
          pendingCheckoutTarget?.kind === "package"
            ? pendingCheckoutTarget.pkg.priceVnd
            : pendingCheckoutTarget?.amountVnd || 0
        }
        bankCode={sePayBankCode}
        submittingProvider={selectingProvider}
        onSelectProvider={(provider) => void handleProviderSelected(provider)}
      />

      <SePayQrModal
        order={activeSePayOrder}
        onClose={() => setActiveSePayOrder(null)}
        onSettled={() => {
          setPaymentSuccessMsg("Thanh toán SePay thành công! Quyền lợi của bạn đã được cập nhật.");
          void refreshEntitlements();
          void refreshBalance();
          void loadAllData();
          void loadPaymentHistory();
        }}
        onCancelled={() => {
          setPaymentCancelMsg("Bạn đã hủy giao dịch chuyển khoản SePay.");
          void loadPaymentHistory();
        }}
      />

      <PaymentDetailModal payment={selectedPayment} onClose={() => setSelectedPayment(null)} />
    </div>
  );
};

export default Payments;
