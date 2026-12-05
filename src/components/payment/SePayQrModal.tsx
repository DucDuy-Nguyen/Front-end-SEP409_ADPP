import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import paymentApi from "../../api/paymentApi";
import { creditHub } from "../../services/creditHub";
import type { PaymentLinkResponse, PaymentStatusResponse } from "../../types";

interface SePayQrModalProps {
  order: PaymentLinkResponse | null;
  onClose: () => void;
  onSettled: (status?: PaymentStatusResponse) => void;
  onCancelled?: (orderCode: number) => void;
}

const formatVnd = (amount: number) =>
  `${Math.round(amount).toLocaleString("vi-VN")} đ`;

const formatCountdown = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
};

const SePayQrModal: React.FC<SePayQrModalProps> = ({
  order,
  onClose,
  onSettled,
  onCancelled,
}) => {
  const [status, setStatus] = useState<string>(order?.status || "Pending");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(15 * 60);

  const expiresAtMs = useMemo(() => {
    if (!order) return 0;
    if (order.expiredAt) {
      const parsed = Date.parse(order.expiredAt);
      if (!Number.isNaN(parsed)) return parsed;
    }
    const mins = order.expirationMinutes && order.expirationMinutes > 0 ? order.expirationMinutes : 15;
    return Date.now() + mins * 60 * 1000;
  }, [order]);

  useEffect(() => {
    if (!order) return;
    setStatus(order.status || "Pending");
    setErrorMsg(null);
    setCopiedKey(null);
  }, [order]);

  // 15-minute countdown
  useEffect(() => {
    if (!order || status !== "Pending") return;
    const tick = () => {
      const diff = Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000));
      setRemainingSeconds(diff);
      if (diff <= 0) {
        setStatus((prev) => (prev === "Pending" ? "Expired" : prev));
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [order, status, expiresAtMs]);

  const checkOrderStatus = useCallback(
    async (silent = false) => {
      if (!order) return;
      if (!silent) setChecking(true);
      try {
        const res = await paymentApi.getPaymentStatusByOrderCode(order.providerOrderCode);
        const st = res?.data;
        if (st) {
          setStatus(st.status);
          if (st.isCompleted || st.status === "Paid") {
            onSettled(st);
          }
        }
      } catch {
        if (!silent) {
          setErrorMsg("Không thể kiểm tra trạng thái lúc này. Vui lòng thử lại.");
        }
      } finally {
        if (!silent) setChecking(false);
      }
    },
    [order, onSettled]
  );

  // Realtime SignalR auto-confirmation
  useEffect(() => {
    if (!order || status !== "Pending") return;
    void creditHub.connect();
    const off = creditHub.onEntitlementUpdated((ev) => {
      const evPaymentId =
        (ev as { paymentId?: number | null; referencePaymentId?: number | null }).paymentId ??
        (ev as { paymentId?: number | null; referencePaymentId?: number | null }).referencePaymentId;
      if (evPaymentId && evPaymentId === order.paymentId) {
        setStatus("Paid");
        onSettled();
        return;
      }
      // Also verify via API if paymentId isn't matched
      void checkOrderStatus(true);
    });
    return () => off();
  }, [order, status, onSettled, checkOrderStatus]);

  // Fallback polling every 4s while Pending (covers SignalR disconnects)
  useEffect(() => {
    if (!order || status !== "Pending") return;
    const interval = window.setInterval(() => {
      void checkOrderStatus(true);
    }, 4000);
    return () => window.clearInterval(interval);
  }, [order, status, checkOrderStatus]);

  if (!order) return null;

  const transferCode = order.transferContent || order.paymentCode || `ADPP${String(order.providerOrderCode).padStart(10, "0")}`;

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleCancelOrder = async () => {
    if (cancelling || status !== "Pending") return;
    setCancelling(true);
    setErrorMsg(null);
    try {
      await paymentApi.cancelOrderByOrderCode(order.providerOrderCode);
      setStatus("Cancelled");
      onCancelled?.(order.providerOrderCode);
      onClose();
    } catch {
      setErrorMsg("Không thể hủy giao dịch lúc này.");
    } finally {
      setCancelling(false);
    }
  };

  const renderCopyRow = (
    key: string,
    label: string,
    displayValue: string,
    copyValue: string,
    highlight = false
  ) => (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-separator bg-canvas-secondary/50 px-3 py-2 min-w-0">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] text-label-tertiary">{label}</p>
        <p
          title={displayValue}
          className={`truncate text-xs sm:text-sm font-bold ${
            highlight ? "font-mono text-accent" : "text-label"
          }`}
        >
          {displayValue}
        </p>
      </div>
      <button
        type="button"
        data-testid={`sepay-copy-${key}`}
        onClick={() => void handleCopy(key, copyValue)}
        className="inline-flex shrink-0 whitespace-nowrap cursor-pointer items-center gap-1 rounded-lg border border-separator bg-elevated px-2.5 py-1 text-[11px] font-semibold text-label-secondary hover:text-label transition-colors"
      >
        {copiedKey === key ? (
          <>
            <Check size={12} className="text-emerald-600 dark:text-emerald-400" />
            <span className="text-emerald-600 dark:text-emerald-400">Đã chép</span>
          </>
        ) : (
          <>
            <Copy size={12} />
            <span>Sao chép</span>
          </>
        )}
      </button>
    </div>
  );

  const isPaid = status === "Paid";
  const isExpired = status === "Expired";
  const isMismatch = status === "AmountMismatch";
  const isLate = status === "LatePayment";
  const isCancelled = status === "Cancelled";
  const isPending = status === "Pending";

  return (
    <Modal
      isOpen={Boolean(order)}
      onClose={onClose}
      maxWidth="max-w-3xl"
      title="Thanh toán chuyển khoản VietQR (SePay)"
      footer={
        <>
          {isPending && (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={cancelling}
                onClick={() => void handleCancelOrder()}
                className="shrink-0 whitespace-nowrap"
              >
                {cancelling ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={13} />}
                Hủy giao dịch
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={checking}
                onClick={() => void checkOrderStatus(false)}
                className="shrink-0 whitespace-nowrap"
              >
                {checking ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                Kiểm tra trạng thái
              </Button>
            </>
          )}
          {!isPending && (
            <Button
              variant="primary"
              size="sm"
              onClick={onClose}
              className="shrink-0 whitespace-nowrap"
            >
              Đóng
            </Button>
          )}
        </>
      }
    >
      <div data-testid="sepay-qr-modal" className="min-w-0 space-y-4">
        {/* Status Banner */}
        {isPaid ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 text-emerald-800 dark:text-emerald-200">
            <CheckCircle2 size={20} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="min-w-0 text-xs sm:text-sm">
              <p className="font-bold">Thanh toán thành công!</p>
              <p>Quyền lợi gói của bạn đã được kích hoạt tự động.</p>
            </div>
          </div>
        ) : isExpired || isCancelled ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 p-3.5 text-rose-800 dark:text-rose-200">
            <AlertCircle size={20} className="shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="min-w-0 text-xs sm:text-sm">
              <p className="font-bold">
                {isExpired ? "Mã QR thanh toán đã hết hạn" : "Giao dịch đã bị hủy"}
              </p>
              <p>Vui lòng đóng cửa sổ và tạo giao dịch mới nếu bạn vẫn muốn mua gói.</p>
            </div>
          </div>
        ) : isMismatch || isLate ? (
          <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-amber-900 dark:text-amber-200">
            <AlertCircle size={20} className="shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0 text-xs sm:text-sm">
              <p className="font-bold">
                {isMismatch ? "Giao dịch sai số tiền — Chờ đối soát" : "Giao dịch đến muộn — Chờ đối soát"}
              </p>
              <p>Hệ thống đã ghi nhận chuyển khoản để quản trị viên kiểm tra và hỗ trợ đối soát.</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200/80 dark:border-blue-800/60 bg-blue-50/60 dark:bg-blue-950/25 px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-blue-900 dark:text-blue-200">
              <Loader2 size={14} className="animate-spin shrink-0 text-accent" />
              <span>Đang chờ chuyển khoản — tự động xác nhận 24/7</span>
            </span>
            <span
              data-testid="sepay-countdown"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-elevated px-2.5 py-1 font-mono text-xs font-bold text-accent ring-1 ring-separator"
            >
              <Clock size={12} />
              <span>{formatCountdown(remainingSeconds)}</span>
            </span>
          </div>
        )}

        {errorMsg && (
          <p className="rounded-xl bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
            {errorMsg}
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-[240px_minmax(0,1fr)] items-start">
          {/* QR Box */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-separator bg-white p-4 text-center shadow-xs">
            {order.qrCode ? (
              <img
                src={order.qrCode}
                alt={`Mã QR thanh toán ${transferCode}`}
                className="h-48 w-48 rounded-lg object-contain"
              />
            ) : (
              <div className="flex h-48 w-48 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500">
                Không có ảnh QR
              </div>
            )}
            <p className="mt-2 text-[11px] font-medium text-slate-600">
              Mở app ngân hàng bất kỳ để quét VietQR
            </p>
          </div>

          {/* Bank Transfer Details */}
          <div className="min-w-0 space-y-2.5">
            {renderCopyRow(
              "amount",
              "Số tiền cần chuyển",
              formatVnd(order.amount),
              String(Math.round(order.amount)),
              true
            )}
            {renderCopyRow(
              "bank",
              "Ngân hàng nhận",
              order.bankCode || "ACB",
              order.bankCode || "ACB"
            )}
            {renderCopyRow(
              "account",
              "Số tài khoản",
              order.accountNumber || "—",
              order.accountNumber || ""
            )}
            {renderCopyRow(
              "holder",
              "Tên người nhận",
              order.accountName || "—",
              order.accountName || ""
            )}
            {renderCopyRow(
              "content",
              "Nội dung chuyển khoản (Bắt buộc giữ nguyên)",
              transferCode,
              transferCode,
              true
            )}
            <p className="text-[11px] leading-relaxed text-label-secondary">
              Lưu ý: Vui lòng chuyển <strong>đúng số tiền</strong> và giữ nguyên{" "}
              <strong>nội dung chuyển khoản</strong> để hệ thống tự động cấp quyền ngay lập tức.
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default SePayQrModal;
