import React from "react";
import { QrCode, ExternalLink, ShieldCheck, Loader2 } from "lucide-react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import type { PaymentProvider } from "../../types";

interface PaymentProviderModalProps {
  isOpen: boolean;
  onClose: () => void;
  titleLabel: string;
  amountVnd: number;
  bankCode?: string | null;
  submittingProvider: PaymentProvider | null;
  onSelectProvider: (provider: PaymentProvider) => void;
}

const formatVnd = (amount: number) =>
  `${Math.round(amount).toLocaleString("vi-VN")} đ`;

const PaymentProviderModal: React.FC<PaymentProviderModalProps> = ({
  isOpen,
  onClose,
  titleLabel,
  amountVnd,
  bankCode,
  submittingProvider,
  onSelectProvider,
}) => {
  const busy = submittingProvider !== null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      disableClose={busy}
      maxWidth="max-w-lg"
      title="Chọn phương thức thanh toán"
      footer={
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={onClose}
          className="shrink-0 whitespace-nowrap"
        >
          Đóng
        </Button>
      }
    >
      <div data-testid="payment-provider-modal" className="min-w-0 space-y-4">
        <div className="rounded-2xl bg-canvas-secondary/80 p-3.5 text-xs space-y-1">
          <p className="text-label-secondary">Đơn hàng đang chọn</p>
          <p className="min-w-0 break-words text-sm font-bold text-label">{titleLabel}</p>
          <p className="text-base font-extrabold text-accent tabular-nums">
            {formatVnd(amountVnd)}
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            data-testid="choose-provider-sepay"
            disabled={busy}
            onClick={() => onSelectProvider("SePay")}
            className="w-full cursor-pointer rounded-2xl border border-blue-200/90 dark:border-blue-800/70 bg-blue-50/50 dark:bg-blue-950/25 p-4 text-left transition-all hover:border-accent hover:shadow-ap-sm disabled:opacity-60"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-contrast">
                {submittingProvider === "SePay" ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <QrCode size={18} />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-label">
                    Chuyển khoản VietQR (SePay)
                  </span>
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    Khuyên dùng
                  </span>
                  {bankCode && (
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-canvas-secondary px-2 py-0.5 text-[10px] font-bold text-label-secondary">
                      {bankCode}
                    </span>
                  )}
                </div>
                <p className="text-xs text-label-secondary leading-relaxed">
                  Hiển thị mã QR ngay trong ADPP, tự động xác nhận và cấp quyền trong vài giây.
                </p>
              </div>
            </div>
          </button>

          <button
            type="button"
            data-testid="choose-provider-payos"
            disabled={busy}
            onClick={() => onSelectProvider("PayOS")}
            className="w-full cursor-pointer rounded-2xl border border-separator bg-elevated p-4 text-left transition-all hover:border-accent/60 hover:bg-canvas-secondary/40 disabled:opacity-60"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-canvas-secondary text-label">
                {submittingProvider === "PayOS" ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <ExternalLink size={18} />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-label">Cổng thanh toán PayOS</span>
                </div>
                <p className="text-xs text-label-secondary leading-relaxed">
                  Chuyển hướng sang trang thanh toán PayOS để quét QR hoặc thanh toán trực tuyến.
                </p>
              </div>
            </div>
          </button>
        </div>

        <p className="flex items-center gap-1.5 text-[11px] text-label-tertiary">
          <ShieldCheck size={14} className="shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>Giao dịch được mã hóa và xác thực tự động từ phía máy chủ.</span>
        </p>
      </div>
    </Modal>
  );
};

export default PaymentProviderModal;
