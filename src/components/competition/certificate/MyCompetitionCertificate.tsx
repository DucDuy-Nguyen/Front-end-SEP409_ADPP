import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Award, ChevronDown, Download, Loader2, Printer } from "lucide-react";
import certificateApi from "../../../api/certificateApi";
import type { CertificateDto } from "../../../types/certificate.types";
import CertificateCardPreview from "./CertificateCardPreview";
import { exportCertificatePng, printCertificatePdf, toCertificateRenderData } from "../../../utils/certificateExport";

interface Props {
  competitionId: number;
  /** I took part: without a certificate yet, say it is not issued (others see nothing). */
  participated: boolean;
}

/** My certificate of this competition (the valid one first), from GET /certificates/my-certificates. */
export const pickMyCertificate = (certs: CertificateDto[], competitionId: number): CertificateDto | null => {
  const mine = certs.filter((c) => Number(c.tournamentId) === Number(competitionId));
  return mine.find((c) => c.status !== "Revoked") ?? mine[0] ?? null;
};

const btn =
  "inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-colors duration-(--t-fast) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60";

/** "Chứng nhận của bạn" on a completed competition: view, download PNG, print / PDF. */
const MyCompetitionCertificate: React.FC<Props> = ({ competitionId, participated }) => {
  const [cert, setCert] = useState<CertificateDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<"png" | "pdf" | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    certificateApi
      .getMyCertificates()
      .then((res) => {
        if (cancelled) return;
        if (res?.success && Array.isArray(res.data)) setCert(pickMyCertificate(res.data, competitionId));
        else setLoadError(true);
      })
      .catch(() => {
        if (!cancelled) {
          setCert(null);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [competitionId, reloadKey]);

  const revoked = cert?.status === "Revoked";

  const payloadOf = async (c: CertificateDto) => {
    const verified = await certificateApi.getDownloadPayload(c.id);
    return verified?.success && verified.data ? verified.data : c;
  };

  const downloadPng = async () => {
    if (!cert) return;
    setBusy("png");
    setMessage("");
    try {
      await exportCertificatePng(toCertificateRenderData(await payloadOf(cert)));
      setMessage("Đã tải giấy chứng nhận (PNG).");
    } catch {
      setMessage("Không tải được ảnh PNG. Vui lòng thử lại.");
    } finally {
      setBusy(null);
    }
  };

  const printPdf = async () => {
    if (!cert) return;
    setBusy("pdf");
    setMessage("");
    try {
      const ok = await printCertificatePdf(toCertificateRenderData(await payloadOf(cert)));
      if (!ok) setMessage("Trình duyệt đang chặn cửa sổ in. Hãy cho phép popup và thử lại.");
    } catch {
      setMessage("Không xuất được PDF. Vui lòng thử lại.");
    } finally {
      setBusy(null);
    }
  };

  if (loading || (!cert && !participated)) return null;
  if (loadError) {
    return (
      <section role="alert" data-testid="my-competition-certificate" className="flex flex-wrap items-center justify-between gap-(--s-3) rounded-ap-xl bg-elevated p-(--s-5) shadow-ap-sm">
        <p className="text-(length:--text-callout) text-label-secondary">Không tải được chứng nhận của bạn.</p>
        <button type="button" onClick={() => setReloadKey((k) => k + 1)} className={`${btn} bg-canvas-secondary text-accent`}>
          Thử lại
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="my-cert-title" data-testid="my-competition-certificate" className="space-y-(--s-3) rounded-ap-xl bg-elevated p-(--s-5) shadow-ap-sm">
      <div className="flex flex-wrap items-start justify-between gap-(--s-3)">
        <div className="flex min-w-0 items-start gap-(--s-3)">
          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Award size={20} />
          </span>
          <div className="min-w-0 space-y-0.5">
            <h2 id="my-cert-title" className="text-(length:--text-headline) font-semibold">
              Chứng nhận của bạn
            </h2>
            {cert ? (
              <p className="text-(length:--text-callout) text-label-secondary">
                {cert.achievementLabel || cert.achievement} · Mã <span className="font-mono">{cert.certificateCode}</span>
                {revoked && <span className="font-medium text-ap-danger"> · Đã bị thu hồi, không còn hiệu lực</span>}
              </p>
            ) : (
              <p className="text-(length:--text-callout) text-label-secondary">Ban tổ chức chưa cấp chứng nhận cho bạn. Chứng nhận sẽ hiện ở đây khi được cấp.</p>
            )}
          </div>
        </div>
        {cert && !revoked && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls={open ? "my-cert-preview" : undefined}
            className={`${btn} bg-accent text-accent-contrast hover:bg-accent-hover`}
          >
            {open ? "Ẩn chứng nhận" : "Xem chứng nhận"}
            <ChevronDown size={16} className={`transition-transform duration-(--t-fast) motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        )}
      </div>

      {cert && !revoked && open && (
        <div id="my-cert-preview" className="space-y-(--s-3)">
          <div className="overflow-x-auto rounded-ap-lg">
            <CertificateCardPreview data={toCertificateRenderData(cert)} />
          </div>
          <div className="flex flex-wrap items-center gap-(--s-2)">
            <button type="button" onClick={() => void downloadPng()} disabled={busy !== null} className={`${btn} bg-canvas-secondary text-label hover:text-accent`}>
              {busy === "png" ? <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download size={15} aria-hidden="true" />}
              Tải PNG
            </button>
            <button type="button" onClick={() => void printPdf()} disabled={busy !== null} className={`${btn} bg-canvas-secondary text-label hover:text-accent`}>
              {busy === "pdf" ? <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Printer size={15} aria-hidden="true" />}
              In / PDF
            </button>
            <Link to="/debater/certificates" className={`${btn} text-accent hover:underline`}>
              Tất cả chứng nhận
            </Link>
          </div>
        </div>
      )}
      {message && (
        <p role="status" className="text-(length:--text-callout) text-label-secondary">
          {message}
        </p>
      )}
    </section>
  );
};

export default MyCompetitionCertificate;
