import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Download,
  FileText,
  Image as ImageIcon,
  Info,
  Loader2,
  Lock,
  Printer,
  RotateCcw,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import competitionApi from "../../../../api/competitionApi";
import AppToast from "../../../../components/common/AppToast";
import type { CompetitionDetail, CompetitionDocumentDto } from "../../../../types";
import { DOCUMENT_ACCEPT, formatBytes, validateDocumentFile } from "../../../../utils/competitionReview";
import { formatLocalDateTime } from "../../../../utils/competitionTime";
import ConfirmSheet from "../../shared/ConfirmSheet";
import { errorMessage, fieldClass, primaryBtn, secondaryBtn, surface } from "../../shared/organizerUi";

interface Props {
  competition: CompetitionDetail;
}

type TemplateId = "classic-gold" | "royal-navy" | "modern-minimal";

interface CertificateTheme {
  id: TemplateId;
  label: string;
  bg: string;
  outerBorder: string;
  innerBorder: string;
  accent: string;
  accentSoft: string;
  headingColor: string;
  recipientColor: string;
  bodyColor: string;
  mutedColor: string;
  badgeBg: string;
  badgeText: string;
}

const THEMES: Record<TemplateId, CertificateTheme> = {
  "classic-gold": {
    id: "classic-gold",
    label: "Cổ điển Vàng Kim",
    bg: "#FFFDF7",
    outerBorder: "#B4832C",
    innerBorder: "#E5C98B",
    accent: "#9A6B1E",
    accentSoft: "#FBF3DF",
    headingColor: "#2B2111",
    recipientColor: "#8A5A10",
    bodyColor: "#4A3F2E",
    mutedColor: "#7C6F5B",
    badgeBg: "#F7E9C6",
    badgeText: "#7C5210",
  },
  "royal-navy": {
    id: "royal-navy",
    label: "Hoàng gia Xanh Navy",
    bg: "#F8FAFF",
    outerBorder: "#1E3A8A",
    innerBorder: "#93C5FD",
    accent: "#1D4ED8",
    accentSoft: "#EFF6FF",
    headingColor: "#0F172A",
    recipientColor: "#1E3A8A",
    bodyColor: "#334155",
    mutedColor: "#64748B",
    badgeBg: "#DBEAFE",
    badgeText: "#1E40AF",
  },
  "modern-minimal": {
    id: "modern-minimal",
    label: "Tối giản Hiện đại",
    bg: "#FFFFFF",
    outerBorder: "#0F766E",
    innerBorder: "#99F6E4",
    accent: "#0D9488",
    accentSoft: "#F0FDFA",
    headingColor: "#111827",
    recipientColor: "#0F766E",
    bodyColor: "#374151",
    mutedColor: "#6B7280",
    badgeBg: "#CCFBF1",
    badgeText: "#115E59",
  },
};

const AWARD_PRESETS = [
  "QUÁN QUÂN (GIẢI NHẤT)",
  "Á QUÂN (GIẢI NHÌ)",
  "GIẢI BA",
  "THÍ SINH XUẤT SẮC NHẤT",
];

const MAX_CERT_FILES = 5;
const MAX_CERT_BYTES = 10 * 1024 * 1024;

function toDateInputValue(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatVietnameseDate(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  return `Ngày ${Number(d)} tháng ${Number(m)} năm ${y}`;
}

function defaultCertificateCode(competitionId: number, dateStr: string): string {
  const compact = dateStr.replace(/-/g, "");
  return `ADPP-${competitionId}-${compact || "CHAMP"}`;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isImageContentType(contentType?: string): boolean {
  return Boolean(contentType && contentType.toLowerCase().startsWith("image/"));
}

/** Tab "Giấy chứng nhận": tải lên giấy chứng nhận riêng (khi giải đã hoàn thành và có nhà vô địch) hoặc thiết kế trực tiếp. */
const CertificateTab: React.FC<Props> = ({ competition }) => {
  const id = competition.competitionId;
  const initialDate = useMemo(
    () => toDateInputValue(competition.completedAt || competition.endDate),
    [competition.completedAt, competition.endDate]
  );

  const isTeam = competition.competitionType === "TEAM";
  const isCompleted = String(competition.status) === "Completed";

  // Also check bracket to reliably resolve champion name even if CompetitionDetail doesn't include it
  const [resolvedChampionName, setResolvedChampionName] = useState<string>(competition.championName?.trim() || "");
  useEffect(() => {
    let cancelled = false;
    if (competition.championName?.trim()) {
      setResolvedChampionName(competition.championName.trim());
    }
    competitionApi
      .getBracket(id)
      .then((res) => {
        if (cancelled) return;
        const bracketChampion = res?.success ? res.data?.champion?.displayName?.trim() : "";
        if (bracketChampion) {
          setResolvedChampionName(bracketChampion);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, competition.championName]);

  const hasChampion = Boolean(resolvedChampionName);
  const canUploadCertificate = isCompleted && hasChampion;

  // ── Uploaded certificates (persisted on server) ──
  const [uploadedCerts, setUploadedCerts] = useState<CompetitionDocumentDto[]>([]);
  const [certsLoading, setCertsLoading] = useState(true);
  const [certsError, setCertsError] = useState("");
  const [previewUrls, setPreviewUrls] = useState<Record<number, string>>({});
  const previewUrlsRef = useRef<Record<number, string>>({});

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadFileError, setUploadFileError] = useState("");
  const [uploadNote, setUploadNote] = useState("");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CompetitionDocumentDto | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadUploadedCerts = useCallback(async () => {
    setCertsLoading(true);
    setCertsError("");
    try {
      const res = await competitionApi.getChampionCertificates(id);
      if (res?.success && Array.isArray(res.data)) {
        setUploadedCerts(res.data);
      } else {
        setUploadedCerts([]);
      }
    } catch (err) {
      setCertsError(errorMessage(err, "Không tải được danh sách giấy chứng nhận đã tải lên."));
    } finally {
      setCertsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadUploadedCerts();
  }, [loadUploadedCerts]);

  // Load blob preview URLs for image certificates
  useEffect(() => {
    let cancelled = false;
    const imageDocs = uploadedCerts.filter((d) => isImageContentType(d.contentType));
    const currentIds = new Set(imageDocs.map((d) => d.documentId));

    // Revoke URLs for removed docs
    Object.entries(previewUrlsRef.current).forEach(([docIdStr, url]) => {
      const docId = Number(docIdStr);
      if (!currentIds.has(docId)) {
        URL.revokeObjectURL(url);
        delete previewUrlsRef.current[docId];
      }
    });

    imageDocs.forEach((doc) => {
      if (previewUrlsRef.current[doc.documentId]) return;
      competitionApi
        .downloadChampionCertificate(id, doc.documentId)
        .then((blob) => {
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          previewUrlsRef.current[doc.documentId] = url;
          setPreviewUrls({ ...previewUrlsRef.current });
        })
        .catch(() => {});
    });

    setPreviewUrls({ ...previewUrlsRef.current });

    return () => {
      cancelled = true;
    };
  }, [id, uploadedCerts]);

  useEffect(() => {
    return () => {
      Object.values(previewUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      previewUrlsRef.current = {};
    };
  }, []);

  const pickUploadFile = (f: File | null | undefined) => {
    if (!f) return;
    setUploadFile(f);
    setUploadFileError(validateDocumentFile(f, MAX_CERT_BYTES) ?? "");
  };

  const clearUploadFile = () => {
    setUploadFile(null);
    setUploadFileError("");
    setUploadProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleUploadCertificate = async () => {
    if (!uploadFile || uploadFileError || uploadProgress !== null || !canUploadCertificate) return;
    const invalid = validateDocumentFile(uploadFile, MAX_CERT_BYTES);
    if (invalid) return setUploadFileError(invalid);

    setUploadProgress(0);
    setUploadFileError("");
    try {
      await competitionApi.uploadChampionCertificate(id, uploadFile, uploadNote, setUploadProgress);
      clearUploadFile();
      setUploadNote("");
      setToast("Đã tải lên giấy chứng nhận nhà vô địch");
      await loadUploadedCerts();
    } catch (err) {
      setUploadFileError(errorMessage(err, "Không tải được file giấy chứng nhận."));
      setUploadProgress(null);
    }
  };

  const handleDownloadUploaded = async (doc: CompetitionDocumentDto) => {
    setDownloadingId(doc.documentId);
    try {
      const blob = await competitionApi.downloadChampionCertificate(id, doc.documentId);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = doc.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      setToast(errorMessage(err, "Không tải được file giấy chứng nhận."));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await competitionApi.deleteChampionCertificate(id, deleteTarget.documentId);
      setDeleteTarget(null);
      setToast("Đã xóa giấy chứng nhận");
      await loadUploadedCerts();
    } catch (err) {
      setDeleteError(errorMessage(err, "Không xóa được giấy chứng nhận."));
    } finally {
      setDeleteBusy(false);
    }
  };

  // ── Built-in Certificate Designer ──
  const [template, setTemplate] = useState<TemplateId>("classic-gold");
  const [recipientName, setRecipientName] = useState(resolvedChampionName);
  const [awardTitle, setAwardTitle] = useState(AWARD_PRESETS[0]);
  const [competitionTitle, setCompetitionTitle] = useState(competition.title);
  const [organizationName, setOrganizationName] = useState(
    competition.createdByName ? `Ban Tổ Chức · ${competition.createdByName}` : "Ban Tổ Chức Giải Tranh Biện"
  );
  const [citation, setCitation] = useState(
    `Đã thể hiện xuất sắc bản lĩnh tranh biện, tư duy phản biện sắc bén và giành danh hiệu cao nhất tại giải đấu.`
  );
  const [signerName, setSignerName] = useState(competition.createdByName || "Đại diện Ban Tổ Chức");
  const [signerRole, setSignerRole] = useState("Trưởng Ban Tổ Chức");
  const [issueDate, setIssueDate] = useState(initialDate);
  const [certificateCode, setCertificateCode] = useState(() =>
    defaultCertificateCode(competition.competitionId, initialDate)
  );
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (resolvedChampionName && !recipientName.trim()) {
      setRecipientName(resolvedChampionName);
    }
  }, [resolvedChampionName, recipientName]);

  const theme = THEMES[template];
  const displayRecipient = recipientName.trim() || (isTeam ? "[Tên đội vô địch]" : "[Tên thí sinh vô địch]");
  const displayDate = formatVietnameseDate(issueDate);
  const uploadFull = uploadedCerts.length >= MAX_CERT_FILES;
  const uploading = uploadProgress !== null;

  const resetDefaults = () => {
    setTemplate("classic-gold");
    setRecipientName(resolvedChampionName);
    setAwardTitle(AWARD_PRESETS[0]);
    setCompetitionTitle(competition.title);
    setOrganizationName(
      competition.createdByName ? `Ban Tổ Chức · ${competition.createdByName}` : "Ban Tổ Chức Giải Tranh Biện"
    );
    setCitation(
      `Đã thể hiện xuất sắc bản lĩnh tranh biện, tư duy phản biện sắc bén và giành danh hiệu cao nhất tại giải đấu.`
    );
    setSignerName(competition.createdByName || "Đại diện Ban Tổ Chức");
    setSignerRole("Trưởng Ban Tổ Chức");
    setIssueDate(initialDate);
    setCertificateCode(defaultCertificateCode(competition.competitionId, initialDate));
    setToast("Đã khôi phục nội dung mặc định");
  };

  const downloadPng = () => {
    const width = 1754;
    const height = 1240;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = theme.accentSoft;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(260, 0);
    ctx.lineTo(0, 260);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(width, height);
    ctx.lineTo(width - 260, height);
    ctx.lineTo(width, height - 260);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = theme.outerBorder;
    ctx.lineWidth = 10;
    ctx.strokeRect(48, 48, width - 96, height - 96);

    ctx.strokeStyle = theme.innerBorder;
    ctx.lineWidth = 3;
    ctx.strokeRect(72, 72, width - 144, height - 144);

    ctx.textAlign = "center";
    ctx.fillStyle = theme.mutedColor;
    ctx.font = "600 24px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(organizationName.toUpperCase(), width / 2, 155);

    ctx.fillStyle = theme.badgeBg;
    ctx.beginPath();
    ctx.arc(width / 2, 232, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.outerBorder;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.font = "700 38px Georgia, serif";
    ctx.fillText("★", width / 2, 246);

    ctx.fillStyle = theme.headingColor;
    ctx.font = "700 68px Georgia, 'Times New Roman', serif";
    ctx.fillText("GIẤY CHỨNG NHẬN", width / 2, 352);

    ctx.fillStyle = theme.mutedColor;
    ctx.font = "600 22px 'Segoe UI', Arial, sans-serif";
    ctx.fillText("CERTIFICATE OF ACHIEVEMENT", width / 2, 392);

    ctx.fillStyle = theme.bodyColor;
    ctx.font = "italic 28px Georgia, 'Times New Roman', serif";
    ctx.fillText(isTeam ? "Trân trọng trao tặng cho đội thi" : "Trân trọng trao tặng cho thí sinh", width / 2, 466);

    ctx.fillStyle = theme.recipientColor;
    ctx.font = "700 64px Georgia, 'Times New Roman', serif";
    const recipientLines = wrapCanvasText(ctx, displayRecipient, width - 320);
    let y = 552;
    recipientLines.slice(0, 2).forEach((line) => {
      ctx.fillText(line, width / 2, y);
      y += 72;
    });

    const dividerY = y - 34;
    ctx.strokeStyle = theme.innerBorder;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 280, dividerY);
    ctx.lineTo(width / 2 + 280, dividerY);
    ctx.stroke();

    const badgeY = dividerY + 26;
    ctx.font = "700 28px 'Segoe UI', Arial, sans-serif";
    const badgeLabel = awardTitle.trim() || "QUÁN QUÂN";
    const badgeW = Math.min(width - 300, Math.max(360, ctx.measureText(badgeLabel).width + 88));
    const badgeH = 58;
    const badgeX = width / 2 - badgeW / 2;
    ctx.fillStyle = theme.badgeBg;
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 29);
    ctx.fill();
    ctx.fillStyle = theme.badgeText;
    ctx.fillText(badgeLabel, width / 2, badgeY + 39);

    ctx.fillStyle = theme.headingColor;
    ctx.font = "700 34px 'Segoe UI', Arial, sans-serif";
    const compLines = wrapCanvasText(ctx, competitionTitle.trim() || competition.title, width - 340);
    let compY = badgeY + 114;
    compLines.slice(0, 2).forEach((line) => {
      ctx.fillText(line, width / 2, compY);
      compY += 44;
    });

    ctx.fillStyle = theme.bodyColor;
    ctx.font = "400 24px 'Segoe UI', Arial, sans-serif";
    const citationLines = wrapCanvasText(ctx, citation, width - 420);
    let citY = compY + 14;
    citationLines.slice(0, 3).forEach((line) => {
      ctx.fillText(line, width / 2, citY);
      citY += 36;
    });

    const footerBaseY = height - 180;

    ctx.textAlign = "left";
    ctx.fillStyle = theme.bodyColor;
    ctx.font = "500 22px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(displayDate, 140, footerBaseY);
    ctx.fillStyle = theme.mutedColor;
    ctx.font = "500 20px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(`Mã chứng nhận: ${certificateCode.trim() || "—"}`, 140, footerBaseY + 36);
    ctx.fillText("AI Debate Practice Platform (ADPP)", 140, footerBaseY + 68);

    ctx.textAlign = "center";
    const sigCenterX = width - 340;
    ctx.fillStyle = theme.mutedColor;
    ctx.font = "600 22px 'Segoe UI', Arial, sans-serif";
    ctx.fillText(signerRole.trim() || "Trưởng Ban Tổ Chức", sigCenterX, footerBaseY - 12);

    ctx.strokeStyle = theme.innerBorder;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sigCenterX - 180, footerBaseY + 48);
    ctx.lineTo(sigCenterX + 180, footerBaseY + 48);
    ctx.stroke();

    ctx.fillStyle = theme.headingColor;
    ctx.font = "700 26px Georgia, 'Times New Roman', serif";
    ctx.fillText(signerName.trim() || "Đại diện Ban Tổ Chức", sigCenterX, footerBaseY + 84);

    const link = document.createElement("a");
    const safeName = (recipientName.trim() || `competition-${competition.competitionId}`)
      .replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]+/g, "_")
      .slice(0, 48);
    link.download = `Giay_Chung_Nhan_${safeName}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    setToast("Đã tải giấy chứng nhận (PNG)");
  };

  const printCertificate = () => {
    const win = window.open("", "_blank", "width=1120,height=790");
    if (!win) {
      setToast("Trình duyệt đang chặn cửa sổ in. Hãy cho phép popup và thử lại.");
      return;
    }

    const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Giấy chứng nhận - ${escapeHtml(displayRecipient)}</title>
  <style>
    @page { size: A4 landscape; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #e5e7eb;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      font-family: "Segoe UI", Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 297mm;
      height: 210mm;
      background: ${theme.bg};
      position: relative;
      padding: 14mm;
      overflow: hidden;
    }
    .outer {
      width: 100%;
      height: 100%;
      border: 3px solid ${theme.outerBorder};
      padding: 5mm;
      display: flex;
    }
    .inner {
      flex: 1;
      border: 1.5px solid ${theme.innerBorder};
      padding: 12mm 18mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
    }
    .org { font-size: 11pt; font-weight: 600; letter-spacing: 0.14em; color: ${theme.mutedColor}; text-transform: uppercase; }
    .seal {
      width: 44px; height: 44px; margin: 10px auto 6px; border-radius: 999px;
      background: ${theme.badgeBg}; border: 2px solid ${theme.outerBorder};
      color: ${theme.accent}; font-size: 20px; line-height: 40px; font-family: Georgia, serif;
    }
    .title { font-family: Georgia, "Times New Roman", serif; font-size: 34pt; font-weight: 700; color: ${theme.headingColor}; margin: 4px 0 2px; }
    .en { font-size: 10pt; font-weight: 600; letter-spacing: 0.24em; color: ${theme.mutedColor}; }
    .sub { font-family: Georgia, serif; font-style: italic; font-size: 13pt; color: ${theme.bodyColor}; margin: 14px 0 6px; }
    .recipient {
      font-family: Georgia, "Times New Roman", serif; font-size: 30pt; font-weight: 700; color: ${theme.recipientColor};
      padding-bottom: 8px; border-bottom: 1.5px solid ${theme.innerBorder}; display: inline-block; min-width: 56%;
    }
    .award {
      display: inline-block; margin-top: 14px; padding: 7px 24px; border-radius: 999px;
      background: ${theme.badgeBg}; color: ${theme.badgeText}; font-size: 13pt; font-weight: 700; letter-spacing: 0.06em;
    }
    .comp { font-size: 16pt; font-weight: 700; color: ${theme.headingColor}; margin: 14px 0 6px; }
    .citation { font-size: 11.5pt; line-height: 1.5; color: ${theme.bodyColor}; max-width: 82%; margin: 0 auto; }
    .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 12px; }
    .meta { text-align: left; font-size: 10pt; color: ${theme.mutedColor}; line-height: 1.6; }
    .meta strong { color: ${theme.bodyColor}; font-weight: 600; }
    .sig { text-align: center; min-width: 64mm; }
    .sig-role { font-size: 10pt; font-weight: 600; color: ${theme.mutedColor}; margin-bottom: 14mm; }
    .sig-name { border-top: 1px solid ${theme.innerBorder}; padding-top: 6px; font-family: Georgia, serif; font-size: 13pt; font-weight: 700; color: ${theme.headingColor}; }
    @media print { body { background: #fff; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="outer">
      <div class="inner">
        <div>
          <div class="org">${escapeHtml(organizationName)}</div>
          <div class="seal">★</div>
          <div class="title">GIẤY CHỨNG NHẬN</div>
          <div class="en">CERTIFICATE OF ACHIEVEMENT</div>
        </div>
        <div>
          <div class="sub">${isTeam ? "Trân trọng trao tặng cho đội thi" : "Trân trọng trao tặng cho thí sinh"}</div>
          <div class="recipient">${escapeHtml(displayRecipient)}</div>
          <div><span class="award">${escapeHtml(awardTitle.trim() || "QUÁN QUÂN")}</span></div>
          <div class="comp">${escapeHtml(competitionTitle.trim() || competition.title)}</div>
          <p class="citation">${escapeHtml(citation)}</p>
        </div>
        <div class="footer">
          <div class="meta">
            <div><strong>${escapeHtml(displayDate)}</strong></div>
            <div>Mã chứng nhận: ${escapeHtml(certificateCode.trim() || "—")}</div>
            <div>AI Debate Practice Platform (ADPP)</div>
          </div>
          <div class="sig">
            <div class="sig-role">${escapeHtml(signerRole.trim() || "Trưởng Ban Tổ Chức")}</div>
            <div class="sig-name">${escapeHtml(signerName.trim() || "Đại diện Ban Tổ Chức")}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <div className="space-y-(--s-5)">
      {!hasChampion ? (
        <div role="note" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-accent-soft p-(--s-3) text-(length:--text-callout) text-label">
          <Info size={16} className="shrink-0 text-accent" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            Giải đấu chưa hoàn thành hoặc chưa có kết quả vô địch chính thức. Bạn vẫn có thể thiết kế trước mẫu giấy chứng nhận bên dưới; mục tải lên file/ảnh giấy chứng nhận sẽ tự động mở khi giải hoàn thành và có nhà vô địch.
          </span>
        </div>
      ) : (
        <div role="status" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-success/10 p-(--s-3) text-(length:--text-callout) text-label">
          <CheckCircle2 size={16} className="shrink-0 text-ap-success" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            Nhà vô địch giải đấu: <strong className="font-semibold">{resolvedChampionName}</strong>
            {!isCompleted && (
              <span className="text-label-secondary"> (Hãy bấm &ldquo;Kết thúc giải&rdquo; ở tab Tổng quan để mở tính năng tải lên giấy chứng nhận chính thức)</span>
            )}
          </span>
        </div>
      )}

      {/* Phần 1: Ban tổ chức tự tải lên ảnh / file giấy chứng nhận (chỉ mở khi giải hoàn thành & có nhà vô địch) */}
      <section className={`${surface} space-y-(--s-4) p-(--s-5)`} aria-labelledby="cert-upload-title">
        <div className="flex flex-wrap items-baseline justify-between gap-(--s-2)">
          <div>
            <h2 id="cert-upload-title" className="flex items-center gap-(--s-2) text-(length:--text-headline) font-semibold">
              <UploadCloud size={18} className="text-accent" aria-hidden="true" />
              Tải lên giấy chứng nhận của Ban tổ chức (Ảnh / File)
            </h2>
            <p className="mt-1 text-(length:--text-caption) text-label-secondary">
              Nếu Ban tổ chức đã thiết kế sẵn giấy chứng nhận riêng (ảnh PNG/JPG hoặc file PDF/DOC/DOCX), bạn có thể tải lên lưu trữ tại đây sau khi giải đấu hoàn thành và có nhà vô địch.
            </p>
          </div>
          <span className="text-(length:--text-caption) text-label-secondary tabular-nums">
            {uploadedCerts.length}/{MAX_CERT_FILES}
          </span>
        </div>

        {certsError && (
          <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
            <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
            {certsError}
          </div>
        )}

        {certsLoading ? (
          <div role="status" className="flex items-center gap-(--s-2) py-(--s-3) text-(length:--text-callout) text-label-secondary">
            <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Đang tải danh sách giấy chứng nhận...
          </div>
        ) : uploadedCerts.length > 0 ? (
          <div className="grid gap-(--s-3) sm:grid-cols-2">
            {uploadedCerts.map((doc) => {
              const isImg = isImageContentType(doc.contentType);
              const thumbUrl = previewUrls[doc.documentId];
              return (
                <div
                  key={doc.documentId}
                  className="flex flex-col overflow-hidden rounded-ap-lg border border-separator bg-canvas-secondary/60"
                >
                  {isImg && thumbUrl ? (
                    <div className="flex max-h-52 items-center justify-center overflow-hidden border-b border-separator bg-canvas-secondary p-2">
                      <img
                        src={thumbUrl}
                        alt={doc.fileName}
                        className="max-h-48 w-auto rounded object-contain"
                      />
                    </div>
                  ) : null}
                  <div className="flex items-start justify-between gap-(--s-3) p-(--s-3)">
                    <div className="flex min-w-0 items-start gap-(--s-2)">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-ap-md bg-accent-soft text-accent">
                        {isImg ? <ImageIcon size={16} aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-(length:--text-callout) font-medium text-label" title={doc.fileName}>
                          {doc.fileName}
                        </p>
                        <p className="text-(length:--text-caption) text-label-secondary">
                          {formatBytes(doc.sizeBytes)} · {formatLocalDateTime(doc.uploadedAt)}
                        </p>
                        {doc.note && (
                          <p className="mt-1 text-(length:--text-caption) text-label-secondary">{doc.note}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDownloadUploaded(doc)}
                        disabled={downloadingId === doc.documentId}
                        title="Tải xuống"
                        aria-label={`Tải xuống ${doc.fileName}`}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-ap-md text-label-secondary transition-colors hover:bg-canvas-secondary hover:text-accent disabled:opacity-50"
                      >
                        {downloadingId === doc.documentId ? (
                          <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Download size={15} aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteTarget(doc);
                        }}
                        title="Xóa"
                        aria-label={`Xóa ${doc.fileName}`}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-ap-md text-label-secondary transition-colors hover:bg-ap-danger/10 hover:text-ap-danger"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-(length:--text-callout) text-label-secondary">
            Chưa có tệp giấy chứng nhận nào được tải lên.
          </p>
        )}

        {!canUploadCertificate ? (
          <div className="flex items-center gap-(--s-2) rounded-ap-lg border border-dashed border-separator bg-canvas-secondary/70 p-(--s-4) text-(length:--text-callout) text-label-secondary">
            <Lock size={16} className="shrink-0 text-label-tertiary" aria-hidden="true" />
            <span>
              Tính năng tải lên giấy chứng nhận chỉ mở khi giải đấu ở trạng thái <strong>Đã hoàn thành</strong> và đã xác định <strong>nhà vô địch</strong>.
            </span>
          </div>
        ) : uploadFull ? (
          <p className="text-(length:--text-callout) text-label-secondary">
            Đã đạt giới hạn tối đa {MAX_CERT_FILES} tệp giấy chứng nhận. Hãy xóa bớt nếu muốn tải tệp mới.
          </p>
        ) : (
          <div className="space-y-(--s-3) border-t border-separator pt-(--s-4)">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                pickUploadFile(e.dataTransfer.files?.[0]);
              }}
              className={`flex flex-col items-center gap-(--s-2) rounded-ap-lg border-2 border-dashed p-(--s-5) text-center transition-colors duration-(--t-fast) ${
                dragging ? "border-accent bg-accent-soft" : "border-separator bg-canvas-secondary"
              }`}
            >
              <UploadCloud size={22} className="text-accent" aria-hidden="true" />
              <p className="text-(length:--text-callout) text-label-secondary">
                Kéo thả ảnh hoặc file giấy chứng nhận vào đây, hoặc
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className={secondaryBtn}
              >
                Chọn ảnh / file
              </button>
              <p className="text-(length:--text-caption) text-label-tertiary">
                PNG, JPG, PDF, DOC, DOCX · tối đa {formatBytes(MAX_CERT_BYTES)}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept={DOCUMENT_ACCEPT}
                aria-label="Chọn ảnh hoặc file giấy chứng nhận"
                className="sr-only"
                onChange={(e) => pickUploadFile(e.target.files?.[0])}
              />
            </div>

            {uploadFile && (
              <div className="space-y-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4)">
                <div className="flex items-center justify-between gap-(--s-3)">
                  <p className="min-w-0 truncate text-(length:--text-callout) font-medium">
                    {uploadFile.name}{" "}
                    <span className="font-normal text-label-secondary">· {formatBytes(uploadFile.size)}</span>
                  </p>
                  <button
                    type="button"
                    onClick={clearUploadFile}
                    disabled={uploading}
                    className="cursor-pointer text-(length:--text-caption) font-medium text-accent hover:underline disabled:opacity-50"
                  >
                    Bỏ chọn
                  </button>
                </div>

                {uploadFileError && (
                  <p role="alert" className="text-(length:--text-caption) text-ap-danger">
                    {uploadFileError}
                  </p>
                )}

                <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
                  Ghi chú (không bắt buộc — ví dụ: Giấy chứng nhận Quán quân, bản có dấu đỏ...)
                  <input
                    value={uploadNote}
                    onChange={(e) => setUploadNote(e.target.value)}
                    maxLength={500}
                    disabled={uploading}
                    placeholder={`Giấy chứng nhận nhà vô địch - ${resolvedChampionName}`}
                    className={fieldClass}
                  />
                </label>

                {uploading && (
                  <div
                    role="progressbar"
                    aria-label="Đang tải giấy chứng nhận lên"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={uploadProgress ?? 0}
                    className="h-1.5 overflow-hidden rounded-full bg-separator"
                  >
                    <div
                      className="h-full rounded-full bg-accent transition-[width] duration-(--t-fast)"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleUploadCertificate()}
                  disabled={uploading || Boolean(uploadFileError)}
                  className={primaryBtn}
                >
                  {uploading && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                  {uploading ? `Đang tải ${uploadProgress}%` : "Tải lên giấy chứng nhận"}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Phần 2: Công cụ tạo nhanh mẫu giấy chứng nhận trực tiếp */}
      <div className="grid gap-(--s-5) lg:grid-cols-12">
        <section className={`${surface} space-y-(--s-4) p-(--s-5) lg:col-span-5`} aria-labelledby="cert-config-title">
          <div className="flex items-center justify-between gap-(--s-2)">
            <h2 id="cert-config-title" className="flex items-center gap-(--s-2) text-(length:--text-headline) font-semibold">
              <Award size={18} className="text-accent" aria-hidden="true" />
              Tạo nhanh giấy chứng nhận
            </h2>
            <button
              type="button"
              onClick={resetDefaults}
              className="inline-flex cursor-pointer items-center gap-1 text-(length:--text-caption) font-medium text-accent hover:underline"
            >
              <RotateCcw size={13} aria-hidden="true" /> Mặc định
            </button>
          </div>

          <div className="space-y-1.5">
            <span className="block text-(length:--text-caption) font-medium text-label-secondary">Mẫu thiết kế</span>
            <div className="grid grid-cols-3 gap-(--s-2)">
              {(Object.values(THEMES) as CertificateTheme[]).map((t) => {
                const active = template === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTemplate(t.id)}
                    className={`cursor-pointer rounded-ap-md border px-2 py-2 text-center text-(length:--text-caption) font-medium transition-colors ${
                      active
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-separator bg-canvas-secondary text-label-secondary hover:text-label"
                    }`}
                  >
                    <span
                      className="mx-auto mb-1 block h-2.5 w-8 rounded-full"
                      style={{ backgroundColor: t.outerBorder }}
                      aria-hidden="true"
                    />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
            {isTeam ? "Tên đội vô địch / người nhận" : "Họ tên người vô địch / người nhận"}
            <input
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder={isTeam ? "Nhập tên đội vô địch..." : "Nhập họ tên thí sinh vô địch..."}
              className={fieldClass}
            />
          </label>

          <div className="space-y-1.5">
            <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
              Danh hiệu trao tặng
              <input
                value={awardTitle}
                onChange={(e) => setAwardTitle(e.target.value)}
                className={fieldClass}
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {AWARD_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAwardTitle(preset)}
                  className="cursor-pointer rounded-full border border-separator bg-canvas-secondary px-2.5 py-0.5 text-[11px] font-medium text-label-secondary transition-colors hover:border-accent hover:text-accent"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
            Tên giải đấu
            <input
              value={competitionTitle}
              onChange={(e) => setCompetitionTitle(e.target.value)}
              className={fieldClass}
            />
          </label>

          <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
            Đơn vị tổ chức
            <input
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              className={fieldClass}
            />
          </label>

          <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
            Lời ghi nhận
            <textarea
              rows={2}
              value={citation}
              onChange={(e) => setCitation(e.target.value)}
              className={`${fieldClass} h-auto py-2`}
            />
          </label>

          <div className="grid gap-(--s-3) sm:grid-cols-2">
            <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
              Người ký
              <input
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
              Chức danh người ký
              <input
                value={signerRole}
                onChange={(e) => setSignerRole(e.target.value)}
                className={fieldClass}
              />
            </label>
          </div>

          <div className="grid gap-(--s-3) sm:grid-cols-2">
            <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
              Ngày cấp
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
              Mã chứng nhận
              <input
                value={certificateCode}
                onChange={(e) => setCertificateCode(e.target.value)}
                className={fieldClass}
              />
            </label>
          </div>
        </section>

        <section className={`${surface} flex flex-col justify-between space-y-(--s-4) p-(--s-5) lg:col-span-7`} aria-labelledby="cert-preview-title">
          <div className="space-y-(--s-4)">
            <div className="flex flex-wrap items-center justify-between gap-(--s-2)">
              <h2 id="cert-preview-title" className="flex items-center gap-(--s-2) text-(length:--text-headline) font-semibold">
                <Sparkles size={18} className="text-accent" aria-hidden="true" />
                Xem trước giấy chứng nhận (A4 ngang)
              </h2>
              <div className="flex flex-wrap gap-(--s-2)">
                <button type="button" onClick={printCertificate} className={secondaryBtn}>
                  <Printer size={15} aria-hidden="true" />
                  In / Lưu PDF
                </button>
                <button type="button" onClick={downloadPng} className={primaryBtn}>
                  <Download size={15} aria-hidden="true" />
                  Tải ảnh PNG
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-ap-lg border border-separator bg-canvas-secondary p-3 shadow-ap-sm sm:p-4">
              <div
                data-testid="certificate-preview"
                className="relative mx-auto aspect-[297/210] w-full overflow-hidden rounded-sm shadow-md"
                style={{ backgroundColor: theme.bg }}
              >
                <div
                  className="pointer-events-none absolute left-0 top-0 h-20 w-20"
                  style={{ background: `linear-gradient(135deg, ${theme.accentSoft} 50%, transparent 50%)` }}
                />
                <div
                  className="pointer-events-none absolute bottom-0 right-0 h-20 w-20"
                  style={{ background: `linear-gradient(315deg, ${theme.accentSoft} 50%, transparent 50%)` }}
                />

                <div className="relative flex h-full w-full p-3 sm:p-4">
                  <div
                    className="flex h-full w-full p-1.5 sm:p-2"
                    style={{ border: `2.5px solid ${theme.outerBorder}` }}
                  >
                    <div
                      className="flex h-full w-full flex-col justify-between px-4 py-3 text-center sm:px-8 sm:py-5"
                      style={{ border: `1px solid ${theme.innerBorder}` }}
                    >
                      <div className="space-y-1">
                        <p
                          className="truncate text-[9px] font-semibold uppercase tracking-[0.18em] sm:text-[11px]"
                          style={{ color: theme.mutedColor }}
                        >
                          {organizationName}
                        </p>
                        <div
                          className="mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold sm:h-9 sm:w-9 sm:text-base"
                          style={{
                            backgroundColor: theme.badgeBg,
                            border: `1.5px solid ${theme.outerBorder}`,
                            color: theme.accent,
                          }}
                        >
                          ★
                        </div>
                        <h3
                          className="font-serif text-lg font-bold tracking-wide sm:text-3xl"
                          style={{ color: theme.headingColor }}
                        >
                          GIẤY CHỨNG NHẬN
                        </h3>
                        <p
                          className="text-[8px] font-semibold uppercase tracking-[0.25em] sm:text-[10px]"
                          style={{ color: theme.mutedColor }}
                        >
                          CERTIFICATE OF ACHIEVEMENT
                        </p>
                      </div>

                      <div className="space-y-1.5 sm:space-y-2">
                        <p className="font-serif text-[10px] italic sm:text-sm" style={{ color: theme.bodyColor }}>
                          {isTeam ? "Trân trọng trao tặng cho đội thi" : "Trân trọng trao tặng cho thí sinh"}
                        </p>
                        <p
                          className="mx-auto inline-block max-w-[90%] truncate border-b px-4 pb-1 font-serif text-base font-bold sm:text-2xl"
                          style={{ color: theme.recipientColor, borderColor: theme.innerBorder }}
                        >
                          {displayRecipient}
                        </p>
                        <div>
                          <span
                            className="inline-block rounded-full px-3 py-0.5 text-[9px] font-bold tracking-wider sm:px-4 sm:py-1 sm:text-xs"
                            style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
                          >
                            {awardTitle.trim() || "QUÁN QUÂN"}
                          </span>
                        </div>
                        <p
                          className="line-clamp-1 text-xs font-bold sm:text-base"
                          style={{ color: theme.headingColor }}
                        >
                          {competitionTitle.trim() || competition.title}
                        </p>
                        <p
                          className="mx-auto line-clamp-2 max-w-[85%] text-[9px] leading-relaxed sm:text-xs"
                          style={{ color: theme.bodyColor }}
                        >
                          {citation}
                        </p>
                      </div>

                      <div className="flex items-end justify-between gap-2 pt-1 text-[8px] sm:text-[10px]">
                        <div className="text-left leading-snug" style={{ color: theme.mutedColor }}>
                          <p className="font-semibold" style={{ color: theme.bodyColor }}>
                            {displayDate}
                          </p>
                          <p>Mã: {certificateCode.trim() || "—"}</p>
                          <p>AI Debate Practice Platform (ADPP)</p>
                        </div>
                        <div className="min-w-[110px] text-center sm:min-w-[160px]">
                          <p className="mb-4 font-semibold sm:mb-6" style={{ color: theme.mutedColor }}>
                            {signerRole.trim() || "Trưởng Ban Tổ Chức"}
                          </p>
                          <p
                            className="border-t pt-1 font-serif text-[10px] font-bold sm:text-xs"
                            style={{ borderColor: theme.innerBorder, color: theme.headingColor }}
                          >
                            {signerName.trim() || "Đại diện Ban Tổ Chức"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="text-(length:--text-caption) text-label-tertiary">
            Mẹo: Dùng <strong>Tải ảnh PNG</strong> để lưu về máy (rồi tải lên phần trên nếu muốn lưu trên hệ thống), hoặc bấm <strong>In / Lưu PDF</strong> để xuất khổ A4 ngang.
          </p>
        </section>
      </div>

      {deleteTarget && (
        <ConfirmSheet
          title="Xóa giấy chứng nhận?"
          message={`Xóa "${deleteTarget.fileName}"? Thao tác này không hoàn tác được.`}
          confirmLabel="Xóa"
          destructive
          busy={deleteBusy}
          error={deleteError}
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default CertificateTab;
