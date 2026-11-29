import React, { useEffect } from "react";
import { Calendar, CheckCircle2, CreditCard, Hash, Layers, ShieldCheck, X } from "lucide-react";
import { PaymentHistoryItemDto } from "../../types";
import {
  formatPaymentPurposeLabel,
  formatPaymentStatus,
  formatVnd,
} from "../../utils/transactionFormatter";

export interface PaymentDetailModalProps {
  payment: PaymentHistoryItemDto | null;
  onClose: () => void;
}

export const PaymentDetailModal: React.FC<PaymentDetailModalProps> = ({ payment, onClose }) => {
  useEffect(() => {
    if (!payment) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [payment, onClose]);

  if (!payment) return null;

  const statusInfo = formatPaymentStatus(payment.status);
  const productLabel = formatPaymentPurposeLabel(payment);

  const formatDateTime = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleString("vi-VN") : "—";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết giao dịch thanh toán"
      data-testid="payment-detail-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-cyan-400">
              Chi tiết giao dịch {payment.provider}
            </p>
            <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              {productLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết giao dịch"
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs sm:text-sm">
          <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 dark:bg-slate-800/70">
            <span className="font-medium text-slate-500 dark:text-slate-400">Số tiền thanh toán</span>
            <span className="text-lg font-bold tabular-nums text-[#172554] dark:text-cyan-300">
              {formatVnd(payment.amount)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-100 p-4 dark:border-slate-800">
            <div>
              <span className="flex items-center gap-1 text-[11px] text-slate-500">
                <Hash className="h-3 w-3" /> Mã đơn hàng
              </span>
              <p className="mt-0.5 font-semibold tabular-nums text-slate-900 dark:text-white">
                #{payment.providerOrderCode}
              </p>
            </div>
            <div>
              <span className="flex items-center gap-1 text-[11px] text-slate-500">
                <CreditCard className="h-3 w-3" /> Trạng thái
              </span>
              <span
                className={`mt-1 inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusInfo.badgeClass}`}
              >
                {statusInfo.label}
              </span>
            </div>

            {payment.providerTransactionId && (
              <div className="col-span-2">
                <span className="text-[11px] text-slate-500">Mã giao dịch PayOS</span>
                <p className="mt-0.5 font-mono text-xs font-medium text-slate-800 dark:text-slate-200">
                  {payment.providerTransactionId}
                </p>
              </div>
            )}

            <div>
              <span className="flex items-center gap-1 text-[11px] text-slate-500">
                <Layers className="h-3 w-3" /> Tài nguyên cấp
              </span>
              <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                {payment.entitlementType === "ORGANIZER_RIGHT"
                  ? `${payment.purchasedUses ?? payment.grantedUses ?? 1} quyền tổ chức (${payment.competitionScale || "SMALL"})`
                  : payment.purchasedUses
                    ? `${payment.purchasedUses} lượt AI Debate`
                    : payment.creditAmount > 0
                      ? `${payment.creditAmount.toLocaleString("vi-VN")} credit (Cũ)`
                      : "—"}
              </p>
            </div>

            <div>
              <span className="flex items-center gap-1 text-[11px] text-slate-500">
                <ShieldCheck className="h-3 w-3" /> Phương thức
              </span>
              <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                {payment.provider} ({payment.currency})
              </p>
            </div>

            <div>
              <span className="flex items-center gap-1 text-[11px] text-slate-500">
                <Calendar className="h-3 w-3" /> Ngày tạo
              </span>
              <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                {formatDateTime(payment.createdAt)}
              </p>
            </div>

            <div>
              <span className="flex items-center gap-1 text-[11px] text-slate-500">
                <CheckCircle2 className="h-3 w-3" /> Ngày thanh toán
              </span>
              <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                {formatDateTime(payment.paidAt)}
              </p>
            </div>
          </div>

          {typeof payment.remainingUses === "number" && typeof payment.grantedUses === "number" && (
            <div className="flex items-center justify-between rounded-2xl border border-indigo-100 bg-indigo-50/60 px-4 py-2.5 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/30">
              <span className="font-medium text-indigo-900 dark:text-indigo-200">
                Số lượt còn lại của gói này
              </span>
              <span className="font-bold tabular-nums text-indigo-700 dark:text-cyan-300">
                {payment.remainingUses} / {payment.grantedUses}
              </span>
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-[#172554] px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-600"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentDetailModal;
