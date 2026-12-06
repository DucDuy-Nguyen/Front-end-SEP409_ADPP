import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  ExternalLink,
  Loader2,
  Printer,
  ShieldAlert,
  X,
} from "lucide-react";
import certificateApi from "../../../api/certificateApi";
import competitionApi from "../../../api/competitionApi";
import AppToast from "../../../components/common/AppToast";
import CertificateCardPreview from "../../../components/competition/certificate/CertificateCardPreview";
import { useCompetitionUpdated } from "../../../hooks/useCompetitionStarted";
import { useNotificationCreated } from "../../../hooks/useNotificationCreated";
import type { CertificateDto } from "../../../types/certificate.types";
import type { CompetitionDocumentDto } from "../../../types/competitionReview.types";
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
  const [customCerts, setCustomCerts] = useState<CompetitionDocumentDto[]>([]);
  const [selected, setSelected] = useState<CertificateDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exportingPng, setExportingPng] = useState(false);
  const [toast, setToast] = useState("");
  const [customPreview, setCustomPreview] = useState<{
    tournamentId: number;
    doc: CompetitionDocumentDto;
    blobUrl: string | null;
    loading: boolean;
    error: string;
  } | null>(null);
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});

  const closeCustomPreview = useCallback(() => {
    setCustomPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!customPreview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCustomPreview();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [customPreview, closeCustomPreview]);

  const loadCertificates = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [res, customRes] = await Promise.all([
        certificateApi.getMyCertificates(),
        competitionApi.getMyCustomCertificates().catch(() => null),
      ]);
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
      if (customRes?.success && Array.isArray(customRes.data)) {
        setCustomCerts(customRes.data);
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

  useCompetitionUpdated((e) => {
    if (e.kind === "certificates") {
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

  const handleViewCustomAttachment = async (tournamentId: number, doc: CompetitionDocumentDto) => {
    setCustomPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return { tournamentId, doc, blobUrl: null, loading: true, error: "" };
    });
    try {
      const blob = await competitionApi.downloadChampionCertificate(tournamentId, doc.documentId);
      const url = URL.createObjectURL(blob);
      setCustomPreview((prev) =>
        prev && prev.doc.documentId === doc.documentId
          ? { ...prev, blobUrl: url, loading: false, error: "" }
          : (URL.revokeObjectURL(url), prev)
      );
    } catch {
      setCustomPreview((prev) =>
        prev && prev.doc.documentId === doc.documentId
          ? { ...prev, loading: false, error: "Không thể tải xem trước tệp giấy chứng nhận." }
          : prev
      );
    }
  };

  const handleDownloadCustomAttachment = async (tournamentId: number, doc: CompetitionDocumentDto) => {
    try {
      const blob = await competitionApi.downloadChampionCertificate(tournamentId, doc.documentId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setToast(`Đã tải xuống ${doc.fileName}`);
    } catch {
      setToast("Không thể tải tệp giấy chứng nhận đính kèm.");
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
      ) : certs.length === 0 && customCerts.length === 0 ? (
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
        <div className="space-y-6">
        {certs.length > 0 && (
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

              {selected.customAttachments && selected.customAttachments.length > 0 && (
                <div className="space-y-2 rounded-ap-lg border border-separator bg-canvas-secondary/60 p-3.5">
                  <p className="text-xs font-semibold text-label">
                    Giấy chứng nhận bổ sung từ Ban tổ chức ({selected.customAttachments.length})
                  </p>
                  <ul className="divide-y divide-separator/70">
                    {selected.customAttachments.map((doc) => (
                      <li key={doc.documentId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-label">{doc.fileName}</p>
                          {doc.note && <p className="text-[11px] text-label-secondary">{doc.note}</p>}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleViewCustomAttachment(selected.tournamentId, doc)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-ap-md bg-elevated px-3 font-medium text-label shadow-ap-sm hover:text-accent"
                          >
                            <Eye size={13} aria-hidden="true" /> Xem
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadCustomAttachment(selected.tournamentId, doc)}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-ap-md bg-elevated px-3 font-medium text-accent shadow-ap-sm hover:bg-accent-soft"
                          >
                            <Download size={13} aria-hidden="true" /> Tải xuống
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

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

        {customCerts.length > 0 && (
          <section className="space-y-3 rounded-ap-xl bg-elevated p-5 shadow-ap-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-label">
              <Award size={18} className="text-accent" aria-hidden="true" />
              Giấy chứng nhận phát hành thêm từ Ban tổ chức ({customCerts.length})
            </h2>
            <ul className="divide-y divide-separator">
              {customCerts.map((doc) => {
                const logoKey = `row-${doc.documentId}`;
                const showLogo = Boolean(doc.organizerLogoUrl && !brokenLogos[logoKey]);
                return (
                <li key={doc.documentId} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    {showLogo && (
                      <img
                        src={doc.organizerLogoUrl!}
                        alt={doc.organizerName || "Logo Ban tổ chức"}
                        onError={() => setBrokenLogos((prev) => ({ ...prev, [logoKey]: true }))}
                        className="h-10 w-10 shrink-0 rounded-lg border border-separator bg-white object-contain p-1"
                      />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-semibold text-label">{doc.fileName}</span>
                        {doc.achievementLabel && (
                          <span className="inline-flex rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                            {doc.achievementLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-label-secondary">
                        {doc.organizerName ? `Ban tổ chức: ${doc.organizerName} · ` : ""}
                        {doc.competitionTitle ? `Giải: ${doc.competitionTitle} · ` : ""}
                        Ngày phát hành: {formatShortDateVi(doc.publishedAt || doc.uploadedAt)}
                        {doc.note ? ` · ${doc.note}` : ""}
                      </p>
                    </div>
                  </div>
                  {doc.competitionId != null && (
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleViewCustomAttachment(doc.competitionId!, doc)}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-canvas-secondary px-4 text-xs font-medium text-label hover:text-accent"
                      >
                        <Eye size={14} aria-hidden="true" /> Xem
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadCustomAttachment(doc.competitionId!, doc)}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-accent px-4 text-xs font-medium text-accent-contrast hover:bg-accent-hover"
                      >
                        <Download size={14} aria-hidden="true" /> Tải xuống
                      </button>
                    </div>
                  )}
                </li>
                );
              })}
            </ul>
          </section>
        )}
        </div>
      )}

      {customPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-cert-preview-title"
          data-testid="custom-certificate-preview-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCustomPreview();
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-ap-xl bg-elevated shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-separator px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                {customPreview.doc.organizerLogoUrl && !brokenLogos[`modal-${customPreview.doc.documentId}`] && (
                  <img
                    src={customPreview.doc.organizerLogoUrl}
                    alt={customPreview.doc.organizerName || "Logo Ban tổ chức"}
                    onError={() =>
                      setBrokenLogos((prev) => ({ ...prev, [`modal-${customPreview.doc.documentId}`]: true }))
                    }
                    className="h-11 w-11 shrink-0 rounded-lg border border-separator bg-white object-contain p-1"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 id="custom-cert-preview-title" className="truncate text-base font-bold text-label">
                      {customPreview.doc.fileName}
                    </h3>
                    {customPreview.doc.achievementLabel && (
                      <span className="inline-flex rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        {customPreview.doc.achievementLabel}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-label-secondary">
                    {customPreview.doc.organizerName ? `Ban tổ chức: ${customPreview.doc.organizerName}` : ""}
                    {customPreview.doc.organizerName && customPreview.doc.competitionTitle ? " · " : ""}
                    {customPreview.doc.competitionTitle ? `Giải: ${customPreview.doc.competitionTitle}` : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCustomPreview}
                aria-label="Đóng xem trước"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary hover:text-label"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-auto bg-canvas-secondary p-4 sm:p-6">
              {customPreview.loading ? (
                <div className="flex items-center gap-2 py-16 text-sm text-label-secondary">
                  <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                  Đang tải giấy chứng nhận...
                </div>
              ) : customPreview.error ? (
                <div className="flex items-center gap-2 rounded-ap-md bg-ap-danger/10 px-4 py-3 text-sm text-ap-danger">
                  <AlertCircle size={16} aria-hidden="true" />
                  {customPreview.error}
                </div>
              ) : customPreview.blobUrl && customPreview.doc.contentType.startsWith("image/") ? (
                <img
                  src={customPreview.blobUrl}
                  alt={customPreview.doc.fileName}
                  className="max-h-[70vh] w-auto max-w-full rounded-lg bg-white object-contain shadow-md"
                />
              ) : customPreview.blobUrl && customPreview.doc.contentType === "application/pdf" ? (
                <iframe
                  src={customPreview.blobUrl}
                  title={customPreview.doc.fileName}
                  className="h-[70vh] w-full rounded-lg border border-separator bg-white"
                />
              ) : (
                <div className="space-y-3 py-10 text-center">
                  <p className="text-sm text-label-secondary">
                    Định dạng tệp ({customPreview.doc.contentType}) không hỗ trợ xem trực tiếp. Hãy bấm Tải xuống để mở.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-separator px-5 py-3">
              <span className="text-xs text-label-secondary">
                Ngày phát hành: {formatShortDateVi(customPreview.doc.publishedAt || customPreview.doc.uploadedAt)}
                {customPreview.doc.note ? ` · ${customPreview.doc.note}` : ""}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadCustomAttachment(customPreview.tournamentId, customPreview.doc)}
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-accent px-4 text-xs font-medium text-accent-contrast hover:bg-accent-hover"
                >
                  <Download size={14} aria-hidden="true" /> Tải xuống
                </button>
                <button
                  type="button"
                  onClick={closeCustomPreview}
                  className="inline-flex min-h-9 cursor-pointer items-center rounded-ap-pill bg-canvas-secondary px-4 text-xs font-medium text-label hover:text-accent"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default MyCertificatesPage;

