import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Award, Download, Eye, FileText, Image as ImageIcon, Loader2, X } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import type { CompetitionDocumentDto } from "../../../types";
import { canPreview, documentKind, formatBytes } from "../../../utils/competitionReview";
import { formatLocalDateTime } from "../../../utils/competitionTime";

interface Props {
  competitionId: number;
  championName?: string | null;
  isChampion?: boolean;
}

function isImage(contentType?: string): boolean {
  return Boolean(contentType && contentType.toLowerCase().startsWith("image/"));
}

/** Shows the official champion certificate(s) uploaded by the organizer on a completed competition page. */
const ChampionCertificateViewer: React.FC<Props> = ({ competitionId, championName, isChampion }) => {
  const [certs, setCerts] = useState<CompetitionDocumentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const thumbsRef = useRef<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [preview, setPreview] = useState<{ doc: CompetitionDocumentDto; url: string; ownUrl: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    competitionApi
      .getChampionCertificates(competitionId)
      .then((res) => {
        if (!cancelled && res?.success && Array.isArray(res.data)) {
          setCerts(res.data);
        }
      })
      .catch(() => {
        if (!cancelled) setCerts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [competitionId]);

  useEffect(() => {
    let cancelled = false;
    const imageDocs = certs.filter((d) => isImage(d.contentType));
    imageDocs.forEach((doc) => {
      if (thumbsRef.current[doc.documentId]) return;
      competitionApi
        .downloadChampionCertificate(competitionId, doc.documentId)
        .then((blob) => {
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          thumbsRef.current[doc.documentId] = url;
          setThumbs({ ...thumbsRef.current });
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
  }, [competitionId, certs]);

  useEffect(() => {
    return () => {
      Object.values(thumbsRef.current).forEach((u) => URL.revokeObjectURL(u));
      thumbsRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreview(null);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (preview.ownUrl) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const fetchTypedBlob = async (doc: CompetitionDocumentDto) => {
    const blob = await competitionApi.downloadChampionCertificate(competitionId, doc.documentId);
    const kind = documentKind(doc.fileName, doc.contentType);
    const ext = doc.fileName.split(".").pop()?.toLowerCase();
    const type =
      kind === "pdf"
        ? "application/pdf"
        : kind === "image"
          ? ext === "png"
            ? "image/png"
            : "image/jpeg"
          : "application/octet-stream";
    return new Blob([blob], { type });
  };

  const handleDownload = async (doc: CompetitionDocumentDto) => {
    setBusyId(doc.documentId);
    try {
      const blob = await fetchTypedBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } finally {
      setBusyId(null);
    }
  };

  const handlePreview = async (doc: CompetitionDocumentDto) => {
    const existingThumb = thumbsRef.current[doc.documentId];
    if (isImage(doc.contentType) && existingThumb) {
      setPreview({ doc, url: existingThumb, ownUrl: false });
      return;
    }
    setBusyId(doc.documentId);
    try {
      const blob = await fetchTypedBlob(doc);
      const url = URL.createObjectURL(blob);
      setPreview({ doc, url, ownUrl: true });
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return null;

  if (certs.length === 0) {
    if (!isChampion) return null;
    return (
      <div className="flex items-center gap-(--s-3) rounded-ap-xl border border-separator bg-elevated p-(--s-4) shadow-ap-sm">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ap-md bg-amber-500/15 text-amber-600">
          <Award size={20} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-(length:--text-callout) font-semibold text-label">Giấy chứng nhận nhà vô địch</p>
          <p className="text-(length:--text-caption) text-label-secondary">
            Chúc mừng bạn đã vô địch! Bạn có thể xem giấy chứng nhận chính thức tại mục Chứng nhận của tôi ngay khi Ban tổ chức phát hành.
          </p>
        </div>
        <Link
          to="/debater/certificates"
          className="inline-flex min-h-9 shrink-0 items-center rounded-ap-pill bg-accent px-4 text-(length:--text-caption) font-medium text-accent-contrast hover:bg-accent-hover"
        >
          Xem chứng nhận của tôi
        </Link>
      </div>
    );
  }

  return (
    <>
      <section
        aria-labelledby="champion-certs-title"
        className="space-y-(--s-4) rounded-ap-xl border border-amber-300/60 bg-elevated p-(--s-5) shadow-ap-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-(--s-2)">
          <div className="flex items-center gap-(--s-2)">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-ap-md bg-amber-500/15 text-amber-600">
              <Award size={19} aria-hidden="true" />
            </span>
            <div>
              <h2 id="champion-certs-title" className="text-(length:--text-headline) font-semibold text-label">
                Giấy chứng nhận nhà vô địch
              </h2>
              {championName && (
                <p className="text-(length:--text-caption) text-label-secondary">
                  Trao tặng cho <strong className="font-semibold text-label">{championName}</strong>
                </p>
              )}
            </div>
          </div>
        </div>

        <div className={`grid gap-(--s-4) ${certs.length > 1 ? "sm:grid-cols-2" : "grid-cols-1"}`}>
          {certs.map((doc) => {
            const img = isImage(doc.contentType);
            const thumbUrl = thumbs[doc.documentId];
            const busy = busyId === doc.documentId;
            return (
              <div
                key={doc.documentId}
                className="overflow-hidden rounded-ap-lg border border-separator bg-canvas-secondary/60"
              >
                {img && thumbUrl && (
                  <button
                    type="button"
                    onClick={() => void handlePreview(doc)}
                    className="block w-full cursor-pointer overflow-hidden border-b border-separator bg-canvas-secondary p-3 transition-opacity hover:opacity-95"
                  >
                    <img
                      src={thumbUrl}
                      alt={doc.fileName}
                      className="mx-auto max-h-72 w-auto rounded object-contain shadow-xs"
                    />
                  </button>
                )}

                <div className="flex flex-wrap items-center justify-between gap-(--s-3) p-(--s-3)">
                  <div className="flex min-w-0 items-start gap-(--s-2)">
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-ap-md bg-accent-soft text-accent">
                      {img ? <ImageIcon size={17} aria-hidden="true" /> : <FileText size={17} aria-hidden="true" />}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-(length:--text-callout) font-medium text-label" title={doc.fileName}>
                        {doc.fileName}
                      </p>
                      <p className="text-(length:--text-caption) text-label-secondary">
                        {formatBytes(doc.sizeBytes)} · {formatLocalDateTime(doc.uploadedAt)}
                      </p>
                      {doc.note && (
                        <p className="mt-0.5 text-(length:--text-caption) text-label-secondary">{doc.note}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-(--s-2)">
                    {canPreview(doc.fileName, doc.contentType) && (
                      <button
                        type="button"
                        onClick={() => void handlePreview(doc)}
                        disabled={busy}
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-elevated px-3 text-(length:--text-caption) font-medium text-label shadow-xs transition-colors hover:text-accent disabled:opacity-50"
                      >
                        <Eye size={14} aria-hidden="true" />
                        Xem
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDownload(doc)}
                      disabled={busy}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-ap-pill bg-accent px-3.5 text-(length:--text-caption) font-medium text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
                    >
                      {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
                      Tải xuống
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem ${preview.doc.fileName}`}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-(--scrim) p-4 backdrop-blur-sm animate-fade-in motion-reduce:animate-none"
          onClick={(e) => e.target === e.currentTarget && setPreview(null)}
        >
          <div className="flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-ap-xl bg-elevated shadow-ap-lg">
            <div className="flex items-center justify-between gap-(--s-3) border-b border-separator px-(--s-5) py-(--s-3)">
              <p className="truncate text-(length:--text-callout) font-medium text-label">{preview.doc.fileName}</p>
              <button
                type="button"
                onClick={() => setPreview(null)}
                aria-label="Đóng"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary hover:text-label"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 bg-canvas-secondary p-2">
              {documentKind(preview.doc.fileName, preview.doc.contentType) === "image" ? (
                <img src={preview.url} alt={preview.doc.fileName} className="h-full w-full object-contain" />
              ) : (
                <iframe title={preview.doc.fileName} src={preview.url} className="h-full w-full border-0" />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ChampionCertificateViewer;

