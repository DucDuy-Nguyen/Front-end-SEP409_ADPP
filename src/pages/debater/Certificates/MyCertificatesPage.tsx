import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Printer,
  ShieldAlert,
} from "lucide-react";
import certificateApi from "../../../api/certificateApi";
import AppToast from "../../../components/common/AppToast";
import CertificateCardPreview from "../../../components/competition/certificate/CertificateCardPreview";
import { useNotificationCreated } from "../../../hooks/useNotificationCreated";
import type { CertificateDto } from "../../../types/certificate.types";
import {
  exportCertificatePng,
  formatShortDateVi,
  getCertificateVerifyUrl,
  printCertificatePdf,
  toCertificateRenderData,
} from "../../../utils/certificateExport";

/** /debater/certificates: Debater views, previews, downloads PNG/PDF, and copies verify link for earned certificates. */
const MyCertificatesPage: React.FC = () => {
  const [certs, setCerts] = useState<CertificateDto[]>([]);
  const [selected, setSelected] = useState<CertificateDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exportingPng, setExportingPng] = useState(false);
  const [toast, setToast] = useState("");

  const loadCertificates = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await certificateApi.getMyCertificates();
      if (res?.success && Array.isArray(res.data)) {
        setCerts(res.data);
        setSelected((prev) => {
          if (prev) {
            const updated = res.data!.find((c) => c.id === prev.id);
            if (updated) return updated;
          }
          return res.data!.length > 0 ? res.data![0] : null;
        });
        setError("");
      } else {
        setError(res?.message || "Không tải được danh sách chứng nhận.");
      }
    } catch {
      setError("Không tải được danh sách chứng nhận.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCertificates();
  }, [loadCertificates]);

  useNotificationCreated((n) => {
    if (n.type === "CERTIFICATE_ISSUED" || n.type === "CERTIFICATE_REVOKED") {
      void loadCertificates(true);
    }
  });

  const handleDownloadPng = async (cert: CertificateDto) => {
    setExportingPng(true);
    try {
      const verified = await certificateApi.getDownloadPayload(cert.id);
      const payload = verified?.success && verified.data ? verified.data : cert;
      await exportCertificatePng(toCertificateRenderData(payload));
      setToast("Đã tải giấy chứng nhận (PNG)");
    } catch {
      setToast("Không thể tải ảnh PNG. Vui lòng thử lại.");
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadPdf = async (cert: CertificateDto) => {
    try {
      const verified = await certificateApi.getDownloadPayload(cert.id);
      const payload = verified?.success && verified.data ? verified.data : cert;
      const ok = await printCertificatePdf(toCertificateRenderData(payload));
      if (!ok) setToast("Trình duyệt đang chặn cửa sổ in. Hãy cho phép popup và thử lại.");
    } catch {
      setToast("Không thể xuất PDF. Vui lòng thử lại.");
    }
  };

  const handleCopyVerifyLink = async (code: string) => {
    const url = getCertificateVerifyUrl(code);
    try {
      await navigator.clipboard.writeText(url);
      setToast("Đã sao chép link xác thực chứng nhận");
    } catch {
      setToast(url);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-label">
            <Award size={24} className="text-amber-600" aria-hidden="true" />
            Giấy chứng nhận của tôi
          </h1>
          <p className="mt-1 text-sm text-label-secondary">
            Xem trước, tải PNG/PDF và chia sẻ đường dẫn xác thực các giấy chứng nhận giải đấu bạn đã đạt được.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-ap-xl bg-elevated py-16 text-sm text-label-secondary shadow-ap-sm">
          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
          Đang tải chứng nhận...
        </div>
      ) : error ? (
        <div role="alert" className="flex items-center gap-2 rounded-ap-lg bg-ap-danger/10 p-4 text-sm text-ap-danger">
          <AlertCircle size={18} aria-hidden="true" />
          {error}
        </div>
      ) : certs.length === 0 ? (
        <div className="rounded-ap-xl bg-elevated p-12 text-center shadow-ap-sm">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-canvas-secondary text-label-tertiary">
            <Award size={28} aria-hidden="true" />
          </div>
          <h2 className="text-lg font-semibold text-label">Chưa có giấy chứng nhận nào</h2>
          <p className="mt-1 text-sm text-label-secondary">
            Khi bạn hoàn thành giải đấu và được Ban tổ chức phát hành chứng nhận, chứng nhận sẽ xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* List */}
          <div className="space-y-3 lg:col-span-4">
            {certs.map((c) => {
              const active = selected?.id === c.id;
              const revoked = c.status === "Revoked";
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelected(c)}
                  className={`w-full cursor-pointer rounded-ap-xl border p-4 text-left transition-all ${
                    active
                      ? "border-accent bg-accent-soft/40 shadow-ap-sm"
                      : "border-separator bg-elevated hover:border-accent/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                      {c.achievementLabel}
                    </span>
                    {revoked ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-ap-danger/10 px-2 py-0.5 text-[11px] font-semibold text-ap-danger">
                        <ShieldAlert size={11} aria-hidden="true" /> Đã thu hồi
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-ap-success/15 px-2 py-0.5 text-[11px] font-semibold text-ap-success">
                        <CheckCircle2 size={11} aria-hidden="true" /> Hợp lệ
                      </span>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-2 font-semibold text-label">{c.tournamentName}</p>
                  <p className="mt-1 font-mono text-xs text-label-secondary">{c.certificateCode}</p>
                  <p className="mt-0.5 text-xs text-label-tertiary">Ngày cấp: {formatShortDateVi(c.issuedAt)}</p>
                </button>
              );
            })}
          </div>

          {/* Preview & Actions */}
          {selected && (
            <div className="space-y-4 rounded-ap-xl bg-elevated p-5 shadow-ap-sm lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-label">{selected.tournamentName}</h2>
                  <p className="text-xs text-label-secondary">
                    Mã chứng nhận: <span className="font-mono font-semibold">{selected.certificateCode}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyVerifyLink(selected.certificateCode)}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-canvas-secondary px-3.5 text-xs font-medium text-label hover:text-accent"
                  >
                    <Copy size={14} aria-hidden="true" /> Copy link xác thực
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadPdf(selected)}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-canvas-secondary px-3.5 text-xs font-medium text-label hover:text-accent"
                  >
                    <Printer size={14} aria-hidden="true" /> Tải PDF / In
                  </button>
                  <button
                    type="button"
                    disabled={exportingPng}
                    onClick={() => void handleDownloadPng(selected)}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-accent px-4 text-xs font-medium text-accent-contrast hover:bg-accent-hover disabled:opacity-60"
                  >
                    {exportingPng ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
                    Tải PNG
                  </button>
                </div>
              </div>

              {selected.status === "Revoked" && (
                <div className="rounded-ap-md bg-ap-danger/10 p-3 text-xs text-ap-danger">
                  <strong>Chứng nhận đã bị thu hồi</strong>
                  {selected.revocationReason ? ` — Lý do: ${selected.revocationReason}` : ""}
                </div>
              )}

              <div className="rounded-ap-lg border border-separator bg-canvas-secondary p-3">
                <CertificateCardPreview data={toCertificateRenderData(selected)} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-label-secondary">
                <span>Đơn vị tổ chức: {selected.organizerName}</span>
                <a
                  href={getCertificateVerifyUrl(selected.certificateCode)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                >
                  Mở trang xác thực công khai <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default MyCertificatesPage;

