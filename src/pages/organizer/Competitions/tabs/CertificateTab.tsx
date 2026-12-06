import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  ExternalLink,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import certificateApi from "../../../../api/certificateApi";
import competitionApi from "../../../../api/competitionApi";
import AppToast from "../../../../components/common/AppToast";
import CertificateCardPreview from "../../../../components/competition/certificate/CertificateCardPreview";
import { useCompetitionUpdated } from "../../../../hooks/useCompetitionStarted";
import { useNotificationCreated } from "../../../../hooks/useNotificationCreated";
import type { CompetitionDetail, CompetitionDocumentDto } from "../../../../types";
import type {
  CertificateDto,
  CertificateRenderData,
  EligibleCertificateRecipientDto,
  TournamentCertificatesOverviewDto,
} from "../../../../types/certificate.types";
import {
  exportCertificatePng,
  getCertificateVerifyUrl,
  printCertificatePdf,
  toCertificateRenderData,
} from "../../../../utils/certificateExport";
import { DOCUMENT_ACCEPT, formatBytes, validateDocumentFile } from "../../../../utils/competitionReview";
import { formatLocalDateTime } from "../../../../utils/competitionTime";
import ConfirmSheet from "../../shared/ConfirmSheet";
import { errorMessage, fieldClass, primaryBtn, secondaryBtn, surface } from "../../shared/organizerUi";

interface Props {
  competition: CompetitionDetail;
}

const MAX_CERT_FILES = 5;
const MAX_CERT_BYTES = 10 * 1024 * 1024;

/** Tab "Giấy chứng nhận" cho Ban tổ chức: xem người đủ điều kiện, xem trước, phát hành chính thức (đơn lẻ & hàng loạt) và tải PNG/PDF. */
const CertificateTab: React.FC<Props> = ({ competition }) => {
  const id = competition.competitionId;

  const [overview, setOverview] = useState<TournamentCertificatesOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Optional issuer presentation metadata (snapshotted at issuance time)
  const [organizerName, setOrganizerName] = useState("");
  const [representativeName, setRepresentativeName] = useState("");
  const [organizerLogoUrl, setOrganizerLogoUrl] = useState("");
  const [signatureUrl, setSignatureUrl] = useState("");

  // Preview & issuance states
  const [previewData, setPreviewData] = useState<CertificateRenderData | null>(null);
  const previewSectionRef = useRef<HTMLElement | null>(null);
  const [issuingKey, setIssuingKey] = useState<string | null>(null);
  const [batchIssuing, setBatchIssuing] = useState(false);
  const [selectedIssueKeys, setSelectedIssueKeys] = useState<Set<string>>(() => new Set());
  const selectionInitializedRef = useRef(false);
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const [exportingPng, setExportingPng] = useState(false);

  // Optional custom uploaded files (preserved feature, now with recipient + explicit publish)
  const [uploadedCerts, setUploadedCerts] = useState<CompetitionDocumentDto[]>([]);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadFileError, setUploadFileError] = useState("");
  const [uploadNote, setUploadNote] = useState("");
  const [uploadTargetKey, setUploadTargetKey] = useState("");
  const [rowTargetKeys, setRowTargetKeys] = useState<Record<number, string>>({});
  const [publishingDocId, setPublishingDocId] = useState<number | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CompetitionDocumentDto | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [customPreview, setCustomPreview] = useState<{
    doc: CompetitionDocumentDto;
    blobUrl: string | null;
    loading: boolean;
    error: string;
  } | null>(null);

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

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        const [ovRes, docsRes] = await Promise.all([
          certificateApi.getTournamentOverview(id),
          competitionApi.getChampionCertificates(id).catch(() => null),
        ]);

        if (ovRes?.success && ovRes.data) {
          setOverview(ovRes.data);
          setOrganizerName((prev) => prev || ovRes.data!.organizerName);
          setRepresentativeName((prev) => prev || ovRes.data!.representativeName);

          const pendingKeys = ovRes.data.eligibleRecipients
            .filter((e) => !e.alreadyIssued)
            .map((e) => `${e.userId}:${e.achievement}`);
          setSelectedIssueKeys((prev) => {
            if (!selectionInitializedRef.current) {
              selectionInitializedRef.current = true;
              return new Set(pendingKeys);
            }
            const valid = new Set(pendingKeys);
            const next = new Set<string>();
            prev.forEach((k) => {
              if (valid.has(k)) next.add(k);
            });
            return next;
          });

          // Auto-select first issued certificate or first eligible recipient for preview
          setPreviewData((current) => {
            if (current) return current;
            if (ovRes.data!.issuedCertificates.length > 0) {
              return toCertificateRenderData(ovRes.data!.issuedCertificates[0]);
            }
            if (ovRes.data!.eligibleRecipients.length > 0) {
              const first = ovRes.data!.eligibleRecipients[0];
              return {
                certificateCode: "ADPP-PREVIEW-CODE",
                recipientName: first.recipientName,
                tournamentName: ovRes.data!.tournamentName,
                organizerName: ovRes.data!.organizerName,
                representativeName: ovRes.data!.representativeName,
                representativeTitle: "TRƯỞNG BAN TỔ CHỨC",
                achievement: first.achievement,
                achievementLabel: first.achievementLabel,
                citation: first.citation,
                tournamentStartDate: ovRes.data!.tournamentStartDate,
                tournamentEndDate: ovRes.data!.tournamentEndDate,
                issuedAt: new Date().toISOString(),
                status: "Valid",
                isPreview: true,
              };
            }
            return null;
          });
        } else {
          setError(ovRes?.message || "Không tải được dữ liệu giấy chứng nhận.");
        }

        if (docsRes?.success && Array.isArray(docsRes.data)) {
          setUploadedCerts(docsRes.data);
        }
      } catch (err) {
        setError(errorMessage(err, "Không tải được dữ liệu giấy chứng nhận."));
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useNotificationCreated((n) => {
    const notifCompId = Number((n.data as { competitionId?: unknown } | null)?.competitionId);
    if (notifCompId !== id) return;
    if (
      n.type === "CERTIFICATE_ISSUED" ||
      n.type === "CERTIFICATE_REVOKED" ||
      n.type === "COMPETITION_CERTIFICATES_READY"
    ) {
      void loadData(true);
    }
  });

  useCompetitionUpdated((e) => {
    if (Number(e.competitionId) === id && e.kind === "certificates") {
      void loadData(true);
    }
  });

  const selectAndScrollToPreview = (data: CertificateRenderData) => {
    setPreviewData(data);
    requestAnimationFrame(() => {
      previewSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    });
  };

  const buildPreviewForEligible = (item: EligibleCertificateRecipientDto): CertificateRenderData => ({
    certificateCode: item.existingCertificateCode || "ADPP-PREVIEW-CODE",
    recipientName: item.recipientName,
    tournamentName: overview?.tournamentName || competition.title,
    organizerName: organizerName.trim() || overview?.organizerName || "Ban Tổ Chức ADPP",
    representativeName: representativeName.trim() || overview?.representativeName || "Đại diện Ban Tổ Chức",
    representativeTitle: "TRƯỞNG BAN TỔ CHỨC",
    achievement: item.achievement,
    achievementLabel: item.achievementLabel,
    citation: item.citation,
    organizerLogoUrl: organizerLogoUrl.trim() || null,
    signatureUrl: signatureUrl.trim() || null,
    tournamentStartDate: overview?.tournamentStartDate || competition.startDate,
    tournamentEndDate: overview?.tournamentEndDate || competition.completedAt || new Date().toISOString(),
    issuedAt: new Date().toISOString(),
    status: "Valid",
    isPreview: !item.alreadyIssued,
  });

  const handleIssueOne = async (item: EligibleCertificateRecipientDto) => {
    const key = `${item.userId}:${item.achievement}`;
    setIssuingKey(key);
    setError("");
    try {
      const res = await certificateApi.issue({
        tournamentId: id,
        userId: item.userId,
        achievement: item.achievement,
        organizerName: organizerName.trim() || undefined,
        representativeName: representativeName.trim() || undefined,
        representativeTitle: "TRƯỞNG BAN TỔ CHỨC",
        organizerLogoUrl: organizerLogoUrl.trim() || undefined,
        signatureUrl: signatureUrl.trim() || undefined,
      });
      if (res?.success && res.data) {
        setPreviewData(toCertificateRenderData(res.data));
        setToast(`Đã phát hành chứng nhận ${res.data.certificateCode} cho ${res.data.recipientName}`);
        await loadData(true);
      } else {
        setError(res?.message || "Không thể phát hành chứng nhận.");
      }
    } catch (err) {
      setError(errorMessage(err, "Không thể phát hành chứng nhận."));
    } finally {
      setIssuingKey(null);
    }
  };

  const handleBatchIssue = async () => {
    if (!overview) return;
    const targets = overview.eligibleRecipients.filter(
      (e) => !e.alreadyIssued && selectedIssueKeys.has(`${e.userId}:${e.achievement}`)
    );
    if (targets.length === 0) return;

    setBatchIssuing(true);
    setError("");
    try {
      const res = await certificateApi.issueBatch({
        tournamentId: id,
        items: targets.map((p) => ({ userId: p.userId, achievement: p.achievement })),
        organizerName: organizerName.trim() || undefined,
        representativeName: representativeName.trim() || undefined,
        representativeTitle: "TRƯỞNG BAN TỔ CHỨC",
        organizerLogoUrl: organizerLogoUrl.trim() || undefined,
        signatureUrl: signatureUrl.trim() || undefined,
      });
      if (res?.success && res.data) {
        if (res.data.issued.length > 0) {
          setPreviewData(toCertificateRenderData(res.data.issued[0]));
        }
        setToast(res.message || `Đã phát hành ${res.data.issued.length} giấy chứng nhận.`);
        await loadData(true);
      } else {
        setError(res?.message || "Không thể phát hành hàng loạt.");
      }
    } catch (err) {
      setError(errorMessage(err, "Không thể phát hành hàng loạt."));
    } finally {
      setBatchIssuing(false);
    }
  };

  const handleExportPng = async (data: CertificateRenderData) => {
    if (data.isPreview) {
      setToast("Hãy phát hành chứng nhận trước khi xuất file chính thức.");
      return;
    }
    setExportingPng(true);
    try {
      await exportCertificatePng(data);
      setToast("Đã tải xuống giấy chứng nhận (PNG độ phân giải cao)");
    } catch {
      setToast("Không thể xuất ảnh PNG. Vui lòng thử lại.");
    } finally {
      setExportingPng(false);
    }
  };

  const handlePrintPdf = async (data: CertificateRenderData) => {
    if (data.isPreview) {
      setToast("Hãy phát hành chứng nhận trước khi in / xuất PDF chính thức.");
      return;
    }
    const ok = await printCertificatePdf(data);
    if (!ok) setToast("Trình duyệt đang chặn cửa sổ in. Hãy cho phép popup và thử lại.");
  };

  const handleCopyVerifyLink = async (code: string) => {
    const url = getCertificateVerifyUrl(code);
    try {
      await navigator.clipboard.writeText(url);
      setToast("Đã sao chép đường dẫn xác thực chứng nhận");
    } catch {
      setToast(url);
    }
  };

  const parseTargetKey = (key: string): { recipientUserId: number; achievement: string } | null => {
    const idx = key.indexOf("|");
    if (idx <= 0) return null;
    const uid = Number(key.slice(0, idx));
    const ach = key.slice(idx + 1).trim();
    if (!Number.isFinite(uid) || uid <= 0 || !ach) return null;
    return { recipientUserId: uid, achievement: ach };
  };

  const handleUploadCustomFile = async () => {
    if (!uploadFile || uploadFileError || uploadProgress !== null) return;
    const target = parseTargetKey(uploadTargetKey);
    if (!target) {
      setUploadFileError("Vui lòng chọn thí sinh & danh hiệu nhận tệp chứng nhận này.");
      return;
    }
    setUploadProgress(0);
    try {
      await competitionApi.uploadChampionCertificate(
        id,
        uploadFile,
        uploadNote,
        setUploadProgress,
        target.recipientUserId,
        target.achievement
      );
      setUploadFile(null);
      setUploadNote("");
      setUploadProgress(null);
      setToast("Đã tải lên tệp bổ sung (bản nháp — bấm Phát hành để gửi tới thí sinh)");
      await loadData(true);
    } catch (err) {
      setUploadFileError(errorMessage(err, "Không tải được tệp."));
      setUploadProgress(null);
    }
  };

  const handlePublishCustomFile = async (doc: CompetitionDocumentDto) => {
    const override = parseTargetKey(rowTargetKeys[doc.documentId] ?? "");
    const recipientUserId = override?.recipientUserId ?? doc.recipientUserId ?? null;
    const achievement = override?.achievement ?? doc.achievement ?? null;
    if (!recipientUserId) {
      setError("Vui lòng chọn thí sinh nhận giấy chứng nhận bổ sung trước khi phát hành.");
      return;
    }
    setPublishingDocId(doc.documentId);
    setError("");
    try {
      const res = await competitionApi.publishChampionCertificate(id, doc.documentId, {
        recipientUserId,
        achievement,
      });
      if (res?.success) {
        setToast(res.message || "Đã phát hành thêm giấy chứng nhận bổ sung cho thí sinh.");
        await loadData(true);
      } else {
        setError(res?.message || "Không thể phát hành tệp chứng nhận.");
      }
    } catch (err) {
      setError(errorMessage(err, "Không thể phát hành tệp chứng nhận."));
    } finally {
      setPublishingDocId(null);
    }
  };

  const handleViewCustomFile = async (doc: CompetitionDocumentDto) => {
    setCustomPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return { doc, blobUrl: null, loading: true, error: "" };
    });
    try {
      const blob = await competitionApi.downloadChampionCertificate(id, doc.documentId);
      const url = URL.createObjectURL(blob);
      setCustomPreview((prev) =>
        prev && prev.doc.documentId === doc.documentId
          ? { ...prev, blobUrl: url, loading: false, error: "" }
          : (URL.revokeObjectURL(url), prev)
      );
    } catch (err) {
      setCustomPreview((prev) =>
        prev && prev.doc.documentId === doc.documentId
          ? { ...prev, loading: false, error: errorMessage(err, "Không thể tải xem trước tệp đính kèm.") }
          : prev
      );
    }
  };

  const handleDownloadCustomFile = async (doc: CompetitionDocumentDto) => {
    try {
      const blob = await competitionApi.downloadChampionCertificate(id, doc.documentId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setToast(`Đã tải xuống ${doc.fileName}`);
    } catch (err) {
      setError(errorMessage(err, "Không tải được tệp đính kèm."));
    }
  };

  const handleConfirmDeleteCustom = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await competitionApi.deleteChampionCertificate(id, deleteTarget.documentId);
      setDeleteTarget(null);
      setToast("Đã xóa tệp đính kèm");
      await loadData(true);
    } catch (err) {
      setDeleteError(errorMessage(err, "Không xóa được tệp."));
    } finally {
      setDeleteBusy(false);
    }
  };

  const canIssue = Boolean(overview?.isCompleted && overview?.hasConfirmedResults);
  const pendingRecipients = overview?.eligibleRecipients.filter((e) => !e.alreadyIssued) ?? [];
  const pendingCount = pendingRecipients.length;
  const selectedPendingCount = pendingRecipients.filter((e) => selectedIssueKeys.has(`${e.userId}:${e.achievement}`)).length;
  const allPendingSelected = pendingCount > 0 && selectedPendingCount === pendingCount;
  const somePendingSelected = selectedPendingCount > 0 && selectedPendingCount < pendingCount;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = somePendingSelected;
    }
  }, [somePendingSelected]);

  const toggleSelectAllPending = () => {
    if (allPendingSelected) {
      setSelectedIssueKeys(new Set());
    } else {
      setSelectedIssueKeys(new Set(pendingRecipients.map((e) => `${e.userId}:${e.achievement}`)));
    }
  };

  const toggleSelectOne = (key: string) => {
    setSelectedIssueKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (loading && !overview) {
    return (
      <div role="status" className={`${surface} flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
        <Loader2 size={18} className="animate-spin" aria-hidden="true" />
        Đang tải dữ liệu giấy chứng nhận...
      </div>
    );
  }

  return (
    <div className="space-y-(--s-5)">
      {error && (
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" onClick={() => void loadData()} className={secondaryBtn}>
            <RefreshCw size={14} aria-hidden="true" /> Thử lại
          </button>
        </div>
      )}

      {!canIssue ? (
        <div role="note" className="flex items-center gap-(--s-3) rounded-ap-lg bg-ap-warning/15 p-(--s-4) text-(length:--text-callout) text-label">
          <Lock size={18} className="shrink-0 text-ap-warning" aria-hidden="true" />
          <span>
            Chỉ được phát hành giấy chứng nhận khi giải đấu ở trạng thái <strong>Đã hoàn thành</strong> và kết quả chung kết đã được xác nhận.
          </span>
        </div>
      ) : (
        <div role="status" className="flex flex-wrap items-center justify-between gap-(--s-3) rounded-ap-lg bg-ap-success/10 p-(--s-4) text-(length:--text-callout)">
          <span className="flex items-center gap-(--s-2)">
            <CheckCircle2 size={18} className="shrink-0 text-ap-success" aria-hidden="true" />
            <span>
              Giải đấu đã hoàn thành và xác nhận kết quả. Có <strong>{overview?.eligibleRecipients.length ?? 0}</strong> hạng mục đủ điều kiện phát hành chứng nhận.
            </span>
          </span>
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => void handleBatchIssue()}
              disabled={batchIssuing || selectedPendingCount === 0}
              className={primaryBtn}
            >
              {batchIssuing ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
              Phát hành đã chọn ({selectedPendingCount}/{pendingCount})
            </button>
          )}
        </div>
      )}

      {/* 1. Cấu hình đơn vị tổ chức & người đại diện (lưu snapshot khi phát hành) */}
      {canIssue && (
        <section className={`${surface} space-y-(--s-4) p-(--s-5)`} aria-labelledby="cert-issuer-meta-title">
          <div>
            <h2 id="cert-issuer-meta-title" className="flex items-center gap-(--s-2) text-(length:--text-headline) font-semibold">
              <Award size={18} className="text-accent" aria-hidden="true" />
              Thông tin đơn vị phát hành (áp dụng cho chứng nhận mới)
            </h2>
            <p className="mt-0.5 text-(length:--text-caption) text-label-secondary">
              Chứng nhận đã phát hành sẽ lưu snapshot bất biến và không thể chỉnh sửa trực tiếp. Nếu có sai sót, Admin cần thu hồi và BTC phát hành lại bản mới.
            </p>
          </div>
          <div className="grid gap-(--s-3) sm:grid-cols-2">
            <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
              Tên chính thức đơn vị tổ chức
              <input value={organizerName} onChange={(e) => setOrganizerName(e.target.value)} maxLength={250} className={fieldClass} />
            </label>
            <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
              Họ tên Trưởng Ban Tổ Chức (đại diện ký)
              <input value={representativeName} onChange={(e) => setRepresentativeName(e.target.value)} maxLength={200} className={fieldClass} />
            </label>
            <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
              URL Logo đơn vị tổ chức (không bắt buộc)
              <input
                value={organizerLogoUrl}
                onChange={(e) => setOrganizerLogoUrl(e.target.value)}
                placeholder="https://..."
                maxLength={500}
                className={fieldClass}
              />
            </label>
            <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
              URL Ảnh chữ ký hợp lệ của đại diện (không bắt buộc)
              <input
                value={signatureUrl}
                onChange={(e) => setSignatureUrl(e.target.value)}
                placeholder="https://... (chỉ điền nếu có chữ ký được phép sử dụng)"
                maxLength={500}
                className={fieldClass}
              />
            </label>
          </div>
        </section>
      )}

      {/* 2. Preview trực tiếp khổ A4 ngang */}
      {previewData && (
        <section
          ref={previewSectionRef}
          className={`${surface} scroll-mt-20 space-y-(--s-4) p-(--s-5)`}
          aria-labelledby="cert-live-preview-title"
        >
          <div className="flex flex-wrap items-center justify-between gap-(--s-2)">
            <div>
              <h2 id="cert-live-preview-title" className="flex items-center gap-(--s-2) text-(length:--text-headline) font-semibold">
                <Sparkles size={18} className="text-accent" aria-hidden="true" />
                {previewData.isPreview ? "Xem trước trước khi phát hành" : `Giấy chứng nhận ${previewData.certificateCode}`}
              </h2>
              <p className="text-(length:--text-caption) text-label-secondary">
                {previewData.recipientName} · {previewData.achievementLabel}
              </p>
            </div>
            {!previewData.isPreview && (
              <div className="flex flex-wrap gap-(--s-2)">
                <button type="button" onClick={() => void handleCopyVerifyLink(previewData.certificateCode)} className={secondaryBtn}>
                  <Copy size={14} aria-hidden="true" /> Copy link xác thực
                </button>
                <button type="button" onClick={() => void handlePrintPdf(previewData)} className={secondaryBtn}>
                  <Printer size={14} aria-hidden="true" /> In / Lưu PDF
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportPng(previewData)}
                  disabled={exportingPng}
                  className={primaryBtn}
                >
                  {exportingPng ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
                  Tải PNG
                </button>
              </div>
            )}
          </div>
          <div className="rounded-ap-lg border border-separator bg-canvas-secondary p-3 sm:p-4">
            <CertificateCardPreview data={previewData} />
          </div>
        </section>
      )}

      {/* 3. Danh sách người đủ điều kiện theo kết quả thực tế */}
      {overview && overview.eligibleRecipients.length > 0 && (
        <section className={`${surface} space-y-(--s-4) p-(--s-5)`} aria-labelledby="cert-eligible-title">
          <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
            <h2 id="cert-eligible-title" className="text-(length:--text-headline) font-semibold">
              Danh sách đủ điều kiện phát hành (theo kết quả giải đấu)
            </h2>
            {canIssue && pendingCount > 0 && (
              <div className="flex flex-wrap items-center gap-(--s-3)">
                <label className="inline-flex cursor-pointer items-center gap-2 text-(length:--text-caption) font-medium text-label-secondary select-none">
                  <input
                    type="checkbox"
                    checked={allPendingSelected}
                    onChange={toggleSelectAllPending}
                    className="h-4 w-4 cursor-pointer rounded border-separator accent-accent"
                  />
                  <span>Chọn tất cả ({selectedPendingCount}/{pendingCount})</span>
                </label>
                <button
                  type="button"
                  onClick={() => void handleBatchIssue()}
                  disabled={batchIssuing || selectedPendingCount === 0}
                  className={primaryBtn}
                >
                  {batchIssuing ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Send size={14} aria-hidden="true" />}
                  Phát hành đã chọn ({selectedPendingCount})
                </button>
              </div>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-(length:--text-callout)">
              <thead>
                <tr className="border-b border-separator text-(length:--text-caption) text-label-secondary">
                  {canIssue && (
                    <th className="w-10 py-2 pr-2">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        aria-label="Chọn tất cả giấy chứng nhận chưa phát hành"
                        checked={allPendingSelected}
                        disabled={pendingCount === 0}
                        onChange={toggleSelectAllPending}
                        className="h-4 w-4 cursor-pointer rounded border-separator accent-accent disabled:cursor-not-allowed disabled:opacity-40"
                      />
                    </th>
                  )}
                  <th className="py-2 pr-3 font-semibold">Thí sinh</th>
                  <th className="py-2 pr-3 font-semibold">Danh hiệu</th>
                  <th className="py-2 pr-3 font-semibold">Trạng thái</th>
                  <th className="py-2 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-separator/70">
                {overview.eligibleRecipients.map((item) => {
                  const key = `${item.userId}:${item.achievement}`;
                  const busy = issuingKey === key;
                  const checked = !item.alreadyIssued && selectedIssueKeys.has(key);
                  return (
                    <tr key={key}>
                      {canIssue && (
                        <td className="py-3 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Chọn phát hành cho ${item.recipientName} - ${item.achievementLabel}`}
                            checked={item.alreadyIssued ? false : checked}
                            disabled={item.alreadyIssued || batchIssuing}
                            onChange={() => toggleSelectOne(key)}
                            className="h-4 w-4 cursor-pointer rounded border-separator accent-accent disabled:cursor-not-allowed disabled:opacity-40"
                          />
                        </td>
                      )}
                      <td className="py-3 pr-3 font-medium text-label">
                        {item.recipientName}
                        {item.teamName && <span className="ml-1.5 text-(length:--text-caption) text-label-secondary">({item.teamName})</span>}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex rounded-full bg-amber-500/15 px-2.5 py-0.5 text-(length:--text-caption) font-semibold text-amber-800 dark:text-amber-300">
                          {item.achievementLabel} ({item.achievement})
                        </span>
                      </td>
                      <td className="py-3 pr-3 text-(length:--text-caption)">
                        {item.alreadyIssued ? (
                          <span className="inline-flex items-center gap-1 font-medium text-ap-success">
                            <CheckCircle2 size={14} aria-hidden="true" />
                            Đã phát hành ({item.existingCertificateCode})
                          </span>
                        ) : (
                          <span className="text-label-secondary">
                            Chưa phát hành{item.revokedCount > 0 ? ` (đã thu hồi ${item.revokedCount} bản trước)` : ""}
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const existing = overview.issuedCertificates.find((c) => c.id === item.existingCertificateId);
                              selectAndScrollToPreview(
                                existing ? toCertificateRenderData(existing) : buildPreviewForEligible(item)
                              );
                            }}
                            className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-ap-pill bg-canvas-secondary px-3 text-(length:--text-caption) font-medium text-label hover:text-accent"
                          >
                            <Eye size={13} aria-hidden="true" /> Xem trước
                          </button>
                          {!item.alreadyIssued && canIssue && (
                            <button
                              type="button"
                              disabled={busy || batchIssuing}
                              onClick={() => void handleIssueOne(item)}
                              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-ap-pill bg-accent px-3.5 text-(length:--text-caption) font-medium text-accent-contrast hover:bg-accent-hover disabled:opacity-60"
                            >
                              {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Send size={13} aria-hidden="true" />}
                              Phát hành
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 4. Lịch sử chứng nhận đã phát hành của giải */}
      <section className={`${surface} space-y-(--s-4) p-(--s-5)`} aria-labelledby="cert-issued-list-title">
        <h2 id="cert-issued-list-title" className="text-(length:--text-headline) font-semibold">
          Giấy chứng nhận đã phát hành ({overview?.issuedCertificates.length ?? 0})
        </h2>
        {!overview || overview.issuedCertificates.length === 0 ? (
          <p className="text-(length:--text-callout) text-label-secondary">Chưa có giấy chứng nhận nào được phát hành cho giải đấu này.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-(length:--text-callout)">
              <thead>
                <tr className="border-b border-separator text-(length:--text-caption) text-label-secondary">
                  <th className="py-2 pr-3 font-semibold">Mã chứng nhận</th>
                  <th className="py-2 pr-3 font-semibold">Người nhận</th>
                  <th className="py-2 pr-3 font-semibold">Danh hiệu</th>
                  <th className="py-2 pr-3 font-semibold">Ngày cấp</th>
                  <th className="py-2 pr-3 font-semibold">Trạng thái</th>
                  <th className="py-2 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-separator/70">
                {overview.issuedCertificates.map((cert: CertificateDto) => {
                  const isRevoked = cert.status === "Revoked";
                  return (
                    <tr key={cert.id}>
                      <td className="py-3 pr-3 font-mono text-(length:--text-caption) font-semibold text-label">{cert.certificateCode}</td>
                      <td className="py-3 pr-3 font-medium text-label">{cert.recipientName}</td>
                      <td className="py-3 pr-3 text-(length:--text-caption) text-label-secondary">{cert.achievementLabel}</td>
                      <td className="py-3 pr-3 text-(length:--text-caption) text-label-secondary">{formatLocalDateTime(cert.issuedAt)}</td>
                      <td className="py-3 pr-3">
                        {isRevoked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-ap-danger/10 px-2.5 py-0.5 text-(length:--text-caption) font-semibold text-ap-danger" title={cert.revocationReason || ""}>
                            <ShieldAlert size={12} aria-hidden="true" /> Đã thu hồi
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-ap-success/15 px-2.5 py-0.5 text-(length:--text-caption) font-semibold text-ap-success">
                            <CheckCircle2 size={12} aria-hidden="true" /> Hợp lệ
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => selectAndScrollToPreview(toCertificateRenderData(cert))}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-ap-md bg-canvas-secondary px-2.5 text-(length:--text-caption) font-medium text-label hover:text-accent"
                          >
                            <Eye size={13} aria-hidden="true" /> Xem
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleExportPng(toCertificateRenderData(cert))}
                            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-ap-md bg-canvas-secondary px-2.5 text-(length:--text-caption) font-medium text-label hover:text-accent"
                          >
                            <Download size={13} aria-hidden="true" /> PNG
                          </button>
                          <a
                            href={getCertificateVerifyUrl(cert.certificateCode)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1 rounded-ap-md bg-canvas-secondary px-2.5 text-(length:--text-caption) font-medium text-accent hover:underline"
                          >
                            <ExternalLink size={13} aria-hidden="true" /> Xác thực
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 5. Tải lên bản ảnh / file chứng nhận bổ sung (tùy chọn của BTC) */}
      {canIssue && (
        <section className={`${surface} space-y-(--s-3) p-(--s-5)`} aria-labelledby="cert-custom-upload-title">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 id="cert-custom-upload-title" className="flex items-center gap-(--s-2) text-(length:--text-headline) font-semibold">
                <UploadCloud size={18} className="text-accent" aria-hidden="true" />
                Tệp giấy chứng nhận bổ sung của BTC (tùy chọn)
              </h2>
              <p className="text-(length:--text-caption) text-label-secondary">
                Chọn thí sinh &amp; danh hiệu để tải lên bản thiết kế / ảnh scan riêng (PNG, JPG, PDF, DOC, DOCX · tối đa {formatBytes(MAX_CERT_BYTES)}). Tệp này được <strong>phát hành thêm độc lập</strong> và chỉ hiển thị cho thí sinh được chọn sau khi bấm <strong>Phát hành</strong>.
              </p>
            </div>
            <span className="text-(length:--text-caption) text-label-secondary tabular-nums">
              {uploadedCerts.length}/{MAX_CERT_FILES}
            </span>
          </div>

          {uploadedCerts.length > 0 && (
            <ul className="divide-y divide-separator">
              {uploadedCerts.map((doc) => {
                const isPublished = Boolean(doc.isPublished);
                const busyPub = publishingDocId === doc.documentId;
                const currentRowKey =
                  rowTargetKeys[doc.documentId] ??
                  (doc.recipientUserId && doc.achievement ? `${doc.recipientUserId}|${doc.achievement}` : "");
                return (
                  <li key={doc.documentId} className="flex flex-wrap items-center justify-between gap-3 py-3 text-(length:--text-callout)">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium text-label">{doc.fileName}</p>
                        {isPublished ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-ap-success/15 px-2 py-0.5 text-[11px] font-semibold text-ap-success">
                            <CheckCircle2 size={11} aria-hidden="true" /> Đã phát hành
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                            Chưa phát hành
                          </span>
                        )}
                      </div>
                      <p className="text-(length:--text-caption) text-label-secondary">
                        {formatBytes(doc.sizeBytes)} · {formatLocalDateTime(doc.uploadedAt)}
                        {doc.recipientName ? ` · Người nhận: ${doc.recipientName}` : " · Chưa chọn người nhận"}
                        {doc.achievementLabel ? ` (${doc.achievementLabel})` : ""}
                        {doc.note ? ` · ${doc.note}` : ""}
                      </p>
                      {!isPublished && (overview?.eligibleRecipients.length ?? 0) > 0 && (
                        <div className="pt-1">
                          <select
                            aria-label={`Chọn người nhận cho ${doc.fileName}`}
                            value={currentRowKey}
                            onChange={(e) =>
                              setRowTargetKeys((prev) => ({ ...prev, [doc.documentId]: e.target.value }))
                            }
                            className={`${fieldClass} h-9 max-w-md text-(length:--text-caption)`}
                          >
                            <option value="">-- Chọn thí sinh &amp; danh hiệu nhận tệp --</option>
                            {overview?.eligibleRecipients.map((r) => (
                              <option key={`${r.userId}|${r.achievement}`} value={`${r.userId}|${r.achievement}`}>
                                {r.recipientName}
                                {r.teamName ? ` (${r.teamName})` : ""} · {r.achievementLabel}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleViewCustomFile(doc)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-ap-md bg-canvas-secondary px-2.5 text-(length:--text-caption) font-medium text-label hover:text-accent"
                        title="Xem tệp"
                      >
                        <Eye size={13} aria-hidden="true" /> Xem
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadCustomFile(doc)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-ap-md bg-canvas-secondary px-2.5 text-(length:--text-caption) font-medium text-label hover:text-accent"
                        title="Tải xuống tệp"
                      >
                        <Download size={13} aria-hidden="true" /> Tải
                      </button>
                      {!isPublished && (
                        <button
                          type="button"
                          disabled={busyPub || !currentRowKey}
                          onClick={() => void handlePublishCustomFile(doc)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-ap-md bg-accent px-3 text-(length:--text-caption) font-medium text-accent-contrast hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {busyPub ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Send size={13} aria-hidden="true" />}
                          Phát hành
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteTarget(doc);
                        }}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-ap-md text-label-secondary hover:bg-ap-danger/10 hover:text-ap-danger"
                        title="Xóa"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {uploadedCerts.length < MAX_CERT_FILES && (
            <div className="flex flex-wrap items-center gap-(--s-3) pt-1">
              <select
                aria-label="Chọn thí sinh và danh hiệu cho tệp bổ sung"
                value={uploadTargetKey}
                onChange={(e) => {
                  setUploadTargetKey(e.target.value);
                  setUploadFileError("");
                }}
                className={`${fieldClass} max-w-sm`}
              >
                <option value="">-- Chọn thí sinh &amp; danh hiệu --</option>
                {overview?.eligibleRecipients.map((r) => (
                  <option key={`${r.userId}|${r.achievement}`} value={`${r.userId}|${r.achievement}`}>
                    {r.recipientName}
                    {r.teamName ? ` (${r.teamName})` : ""} · {r.achievementLabel}
                  </option>
                ))}
              </select>
              <label className={secondaryBtn}>
                <UploadCloud size={15} aria-hidden="true" /> Chọn file bổ sung
                <input
                  type="file"
                  accept={DOCUMENT_ACCEPT}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setUploadFile(f);
                    setUploadFileError(validateDocumentFile(f, MAX_CERT_BYTES) ?? "");
                  }}
                />
              </label>
              {uploadFile && (
                <>
                  <span className="text-(length:--text-caption) font-medium text-label">{uploadFile.name}</span>
                  <input
                    value={uploadNote}
                    onChange={(e) => setUploadNote(e.target.value)}
                    placeholder="Ghi chú (tùy chọn)"
                    className={`${fieldClass} max-w-xs`}
                  />
                  <button
                    type="button"
                    disabled={uploadProgress !== null || Boolean(uploadFileError) || !uploadTargetKey}
                    onClick={() => void handleUploadCustomFile()}
                    className={primaryBtn}
                  >
                    {uploadProgress !== null ? `Đang tải ${uploadProgress}%` : "Tải lên"}
                  </button>
                </>
              )}
              {uploadFileError && <p className="w-full text-(length:--text-caption) text-ap-danger">{uploadFileError}</p>}
            </div>
          )}
        </section>
      )}

      {customPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="org-custom-cert-preview-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCustomPreview();
          }}
        >
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-ap-xl bg-elevated shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-separator px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 id="org-custom-cert-preview-title" className="truncate text-base font-bold text-label">
                    {customPreview.doc.fileName}
                  </h3>
                  {customPreview.doc.achievementLabel && (
                    <span className="inline-flex rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      {customPreview.doc.achievementLabel}
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-label-secondary">
                  {customPreview.doc.recipientName ? `Người nhận: ${customPreview.doc.recipientName}` : "Chưa chọn người nhận"}
                  {customPreview.doc.note ? ` · ${customPreview.doc.note}` : ""}
                </p>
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
                  Đang tải xem trước...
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
                <p className="py-10 text-center text-sm text-label-secondary">
                  Định dạng tệp ({customPreview.doc.contentType}) không hỗ trợ xem trực tiếp. Hãy bấm Tải xuống để mở.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-separator px-5 py-3">
              <button
                type="button"
                onClick={() => void handleDownloadCustomFile(customPreview.doc)}
                className={primaryBtn}
              >
                <Download size={14} aria-hidden="true" /> Tải xuống
              </button>
              <button type="button" onClick={closeCustomPreview} className={secondaryBtn}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <ConfirmSheet
          title="Xóa tệp đính kèm?"
          message={`Xóa "${deleteTarget.fileName}"?`}
          confirmLabel="Xóa"
          destructive
          busy={deleteBusy}
          error={deleteError}
          onConfirm={() => void handleConfirmDeleteCustom()}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default CertificateTab;
