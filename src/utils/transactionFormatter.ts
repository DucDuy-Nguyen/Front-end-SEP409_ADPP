import {
  PackageUsageHistoryItemDto,
  PaymentHistoryItemDto,
  WalletTransactionItem,
} from "../types";
import { getScaleShortLabel } from "./organizerEntitlements";

export interface FormattedWalletTransaction {
  id: number;
  title: string;
  subtitle: string;
  isPositive: boolean;
  signedAmount: number;
  displayDelta: string;
  unitLabel: "điểm" | "credit";
  isLegacyCredit: boolean;
  category: "hint" | "reward" | "refund" | "legacy_practice" | "legacy_competition" | "legacy_topup" | "other";
  createdAt: string;
  balanceBefore: number;
  balanceAfter: number;
}

export interface FormattedUsageTransaction {
  id: number;
  title: string;
  subtitle: string;
  resourceLabel: string;
  deltaText: string;
  isRefunded: boolean;
  statusLabel: string;
  packageLabel: string;
  createdAt: string;
}

export interface FormattedPaymentStatus {
  label: string;
  badgeClass: string;
  tone: "success" | "pending" | "cancelled" | "failed" | "refunded";
}

function extractSessionNumber(text?: string | null, fallbackId?: number | null): number | null {
  if (typeof fallbackId === "number" && fallbackId > 0) return fallbackId;
  if (!text) return null;
  const match = text.match(/session\s*#(\d+)/i) || text.match(/#(\d+)/);
  return match ? Number(match[1]) : null;
}

/**
 * Chuẩn hóa giao dịch ví (Reward Points & dữ liệu Credit cũ):
 * - Luôn xác định chiều cộng/trừ theo transactionType ("Debit" -> -, "Credit" -> +),
 *   không dựa vào dấu của amount vì Backend lưu amount dương.
 * - Việt hóa hoàn toàn các chuỗi mô tả kỹ thuật (AI_HINT, AI_PRACTICE_MATCH, [HintReq:...], user #...).
 * - Phân tách rõ dữ liệu Credit cũ (150/500/1200/2500) với Điểm thưởng hiện tại.
 */
export function formatWalletTransaction(tx: WalletTransactionItem): FormattedWalletTransaction {
  const txType = (tx.transactionType || "").trim().toLowerCase();
  const sourceType = (tx.sourceType || "").trim().toUpperCase();
  const refType = (tx.referenceType || "").trim().toUpperCase();
  const rawDesc = tx.description || "";
  const absAmount = Math.abs(Number(tx.amount) || 0);

  const isPositive =
    txType === "credit" ? true : txType === "debit" ? false : Number(tx.amount) >= 0;
  const signedAmount = isPositive ? absAmount : -absAmount;
  const signPrefix = isPositive ? "+" : "-";

  const sessionId = extractSessionNumber(rawDesc, tx.referenceId);

  // 1. AI Hint (Reward Points: -5 điểm)
  if (refType === "AIHINT" || rawDesc.includes("AI_HINT") || /AI Hint/i.test(rawDesc)) {
    if (sourceType === "REFUND" || rawDesc.toLowerCase().includes("refund")) {
      return {
        id: tx.walletTransactionId,
        title: "Hoàn điểm gợi ý AI",
        subtitle: sessionId ? `Phiên tranh biện #${sessionId}` : "Hoàn trả do gián đoạn",
        isPositive: true,
        signedAmount: absAmount,
        displayDelta: `+${absAmount.toLocaleString("vi-VN")}`,
        unitLabel: "điểm",
        isLegacyCredit: false,
        category: "refund",
        createdAt: tx.createdAt,
        balanceBefore: tx.balanceBefore,
        balanceAfter: tx.balanceAfter,
      };
    }

    return {
      id: tx.walletTransactionId,
      title: "Sử dụng gợi ý AI",
      subtitle: sessionId ? `Phiên tranh biện #${sessionId}` : "Phân tích & gợi ý lập luận",
      isPositive,
      signedAmount,
      displayDelta: `${signPrefix}${absAmount.toLocaleString("vi-VN")}`,
      unitLabel: "điểm",
      isLegacyCredit: false,
      category: "hint",
      createdAt: tx.createdAt,
      balanceBefore: tx.balanceBefore,
      balanceAfter: tx.balanceAfter,
    };
  }

  // 2. Legacy AI Practice (150 Credit cũ)
  if (rawDesc.includes("AI_PRACTICE_MATCH") || refType === "DEBATESESSION" || refType === "AIPRACTICE") {
    return {
      id: tx.walletTransactionId,
      title: isPositive ? "Hoàn lượt AI Practice (Credit cũ)" : "Luyện tập tranh biện với AI (Credit cũ)",
      subtitle: sessionId ? `Phiên tranh biện #${sessionId}` : "Dữ liệu lịch sử mô hình Credit cũ",
      isPositive,
      signedAmount,
      displayDelta: `${signPrefix}${absAmount.toLocaleString("vi-VN")}`,
      unitLabel: "credit",
      isLegacyCredit: true,
      category: "legacy_practice",
      createdAt: tx.createdAt,
      balanceBefore: tx.balanceBefore,
      balanceAfter: tx.balanceAfter,
    };
  }

  // 3. Legacy Competition Create
  if (
    rawDesc.includes("COMPETITION_") ||
    refType === "COMPETITION" ||
    sourceType === "COMPETITION"
  ) {
    return {
      id: tx.walletTransactionId,
      title: isPositive ? "Hoàn phí tổ chức giải đấu (Credit cũ)" : "Tổ chức cuộc thi (Credit cũ)",
      subtitle: tx.referenceId ? `Cuộc thi #${tx.referenceId}` : "Dữ liệu lịch sử mô hình Credit cũ",
      isPositive,
      signedAmount,
      displayDelta: `${signPrefix}${absAmount.toLocaleString("vi-VN")}`,
      unitLabel: "credit",
      isLegacyCredit: true,
      category: "legacy_competition",
      createdAt: tx.createdAt,
      balanceBefore: tx.balanceBefore,
      balanceAfter: tx.balanceAfter,
    };
  }

  // 4. Legacy TopUp
  if (sourceType === "TOPUP" || refType === "PAYMENTTRANSACTION") {
    return {
      id: tx.walletTransactionId,
      title: "Nạp điểm tín chỉ qua PayOS (Cũ)",
      subtitle: tx.referenceId ? `Giao dịch #${tx.referenceId}` : "Dữ liệu lịch sử mô hình điểm tín chỉ cũ",
      isPositive,
      signedAmount,
      displayDelta: `${signPrefix}${absAmount.toLocaleString("vi-VN")}`,
      unitLabel: "credit",
      isLegacyCredit: true,
      category: "legacy_topup",
      createdAt: tx.createdAt,
      balanceBefore: tx.balanceBefore,
      balanceAfter: tx.balanceAfter,
    };
  }

  // 5. Reward Claims (Daily login / First login / Admin reward)
  if (sourceType === "REWARD" || rawDesc.includes("DAILY_LOGIN") || rawDesc.includes("FIRST_LOGIN")) {
    const isFirst = rawDesc.includes("FIRST_LOGIN") || rawDesc.toLowerCase().includes("first");
    return {
      id: tx.walletTransactionId,
      title: isFirst ? "Thưởng đăng nhập lần đầu" : "Điểm danh nhận thưởng hàng ngày",
      subtitle: "Điểm thưởng dùng cho Gợi ý AI",
      isPositive: true,
      signedAmount: absAmount,
      displayDelta: `+${absAmount.toLocaleString("vi-VN")}`,
      unitLabel: "điểm",
      isLegacyCredit: false,
      category: "reward",
      createdAt: tx.createdAt,
      balanceBefore: tx.balanceBefore,
      balanceAfter: tx.balanceAfter,
    };
  }

  // 6. Refund fallback
  if (sourceType === "REFUND") {
    return {
      id: tx.walletTransactionId,
      title: "Hoàn điểm thưởng",
      subtitle: sessionId ? `Tham chiếu #${sessionId}` : "Điều chỉnh hoàn điểm",
      isPositive: true,
      signedAmount: absAmount,
      displayDelta: `+${absAmount.toLocaleString("vi-VN")}`,
      unitLabel: "điểm",
      isLegacyCredit: false,
      category: "refund",
      createdAt: tx.createdAt,
      balanceBefore: tx.balanceBefore,
      balanceAfter: tx.balanceAfter,
    };
  }

  // 7. Generic fallback (strip user #N, [HintReq:...], etc.)
  const cleanedDesc = rawDesc
    .replace(/\[HintReq:[^\]]+\]/gi, "")
    .replace(/\[HintRefund:[^\]]+\]/gi, "")
    .replace(/\buser\s*#\d+/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  return {
    id: tx.walletTransactionId,
    title: cleanedDesc || (isPositive ? "Cộng điểm thưởng" : "Sử dụng điểm thưởng"),
    subtitle: tx.referenceId ? `Mã tham chiếu #${tx.referenceId}` : "Biến động ví",
    isPositive,
    signedAmount,
    displayDelta: `${signPrefix}${absAmount.toLocaleString("vi-VN")}`,
    unitLabel: "điểm",
    isLegacyCredit: false,
    category: "other",
    createdAt: tx.createdAt,
    balanceBefore: tx.balanceBefore,
    balanceAfter: tx.balanceAfter,
  };
}

export function isOrganizerUsageItem(item: PackageUsageHistoryItemDto): boolean {
  const usage = String(item.usageType || "").toUpperCase();
  const ref = String(item.referenceType || "").toUpperCase();
  return (
    usage === "CREATE_COMPETITION" ||
    usage === "ORGANIZER_RIGHT" ||
    ref === "COMPETITION" ||
    Boolean(item.competitionScale)
  );
}

export function formatPackageUsageItem(item: PackageUsageHistoryItemDto): FormattedUsageTransaction {
  const isRefunded = String(item.status || "").toUpperCase() === "REFUNDED";
  const isCompetition = isOrganizerUsageItem(item);

  if (isCompetition) {
    return {
      id: item.usageId,
      title: isRefunded ? "Hoàn quyền tổ chức cuộc thi" : "Tổ chức cuộc thi tranh biện",
      subtitle: `Cuộc thi #${item.referenceId}`,
      resourceLabel: "Quyền tổ chức",
      deltaText: isRefunded ? "+1 quyền" : "-1 quyền",
      isRefunded,
      statusLabel: isRefunded ? "Đã hoàn quyền" : "Đã sử dụng",
      packageLabel: item.packageName || "Gói tổ chức",
      createdAt: item.createdAt,
    };
  }

  const isP2p = String(item.usageType || "").toUpperCase() === "P2P_DEBATE_PASS";
  if (isP2p) {
    return {
      id: item.usageId,
      title: isRefunded ? "Hoàn lượt tranh biện P2P" : "Tranh biện P2P",
      subtitle: `Phiên tranh biện #${item.referenceId}`,
      resourceLabel: "Lượt Tranh biện P2P",
      deltaText: isRefunded ? "+1 lượt" : "-1 lượt",
      isRefunded,
      statusLabel: isRefunded ? "Đã hoàn lượt" : "Đã sử dụng",
      packageLabel: item.packageName || "Lượt Tranh biện P2P",
      createdAt: item.createdAt,
    };
  }

  return {
    id: item.usageId,
    title: isRefunded ? "Hoàn lượt luyện tập AI" : "Luyện tập tranh biện với AI",
    subtitle: `Phiên tranh biện #${item.referenceId}`,
    resourceLabel: "Lượt AI Debate",
    deltaText: isRefunded ? "+1 lượt" : "-1 lượt",
    isRefunded,
    statusLabel: isRefunded ? "Đã hoàn lượt" : "Đã sử dụng",
    packageLabel: item.packageName || "Lượt AI Debate",
    createdAt: item.createdAt,
  };
}

export function formatPaymentStatus(status?: string | null): FormattedPaymentStatus {
  const normalized = String(status || "").trim().toLowerCase();
  if (normalized === "paid" || normalized === "success") {
    return {
      label: "Thành công",
      tone: "success",
      badgeClass:
        "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
    };
  }
  if (normalized === "pending") {
    return {
      label: "Chờ thanh toán",
      tone: "pending",
      badgeClass:
        "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
    };
  }
  if (normalized === "cancelled") {
    return {
      label: "Đã hủy",
      tone: "cancelled",
      badgeClass:
        "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    };
  }
  if (normalized === "expired") {
    return {
      label: "Hết hạn",
      tone: "cancelled",
      badgeClass:
        "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
    };
  }
  if (normalized === "amountmismatch") {
    return {
      label: "Sai số tiền (Đối soát)",
      tone: "pending",
      badgeClass:
        "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
    };
  }
  if (normalized === "latepayment") {
    return {
      label: "Đến muộn (Đối soát)",
      tone: "pending",
      badgeClass:
        "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
    };
  }
  if (normalized === "refunded") {
    return {
      label: "Đã hoàn tiền",
      tone: "refunded",
      badgeClass:
        "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60",
    };
  }
  return {
    label: "Thất bại",
    tone: "failed",
    badgeClass:
      "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
  };
}

export function formatPaymentPurposeLabel(item: Pick<PaymentHistoryItemDto, "paymentPurpose" | "packageName" | "purchasedUses" | "competitionScale">): string {
  if (item.packageName) return item.packageName;
  switch (item.paymentPurpose) {
    case "DEBATER_PACKAGE":
      return "Gói Debater";
    case "CUSTOM_DEBATE_PASSES":
      return `Mua ${item.purchasedUses ?? 0} lượt AI Debate tự do`;
    case "ORGANIZER_PACKAGE":
      return `Gói tổ chức${item.competitionScale ? ` (${getScaleShortLabel(item.competitionScale)})` : ""}`;
    case "LEGACY_CREDIT_TOPUP":
      return "Nạp Credit (Cũ)";
    default:
      return "Thanh toán dịch vụ";
  }
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")} đ`;
}
