import QRCode from "qrcode";
import type { CertificateDto, CertificateRenderData } from "../types/certificate.types";

/**
 * Resolves the public Frontend Base URL for QR verification links.
 * Uses VITE_FRONTEND_BASE_URL when configured (recommended for production),
 * otherwise falls back dynamically to window.location.origin (never hardcodes localhost).
 */
export function getFrontendBaseUrl(): string {
  const configured = (import.meta.env.VITE_FRONTEND_BASE_URL as string | undefined)?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, "");
  }
  return "";
}

export function getCertificateVerifyUrl(certificateCode: string): string {
  const base = getFrontendBaseUrl();
  const safeCode = encodeURIComponent(certificateCode.trim());
  return `${base}/verify-certificate/${safeCode}`;
}

export function formatShortDateVi(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function formatLongDateVi(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `Ngày ${d.getDate()} tháng ${d.getMonth() + 1} năm ${d.getFullYear()}`;
}

export function formatTournamentPeriodVi(startIso?: string | null, endIso?: string | null): string {
  const start = formatShortDateVi(startIso);
  const end = formatShortDateVi(endIso);
  if (start === end) return `Ngày ${start}`;
  return `Từ ${start} đến ${end}`;
}

export function toCertificateRenderData(cert: CertificateDto): CertificateRenderData {
  return {
    certificateCode: cert.certificateCode,
    recipientName: cert.recipientName,
    tournamentName: cert.tournamentName,
    organizerName: cert.organizerName,
    representativeName: cert.representativeName,
    representativeTitle: cert.representativeTitle || "TRƯỞNG BAN TỔ CHỨC",
    achievement: cert.achievement,
    achievementLabel: cert.achievementLabel,
    citation: cert.citation,
    organizerLogoUrl: cert.organizerLogoUrl,
    signatureUrl: cert.signatureUrl,
    tournamentStartDate: cert.tournamentStartDate,
    tournamentEndDate: cert.tournamentEndDate,
    issuedAt: cert.issuedAt,
    status: cert.status,
    isPreview: false,
  };
}

export async function generateQrDataUrl(text: string, width = 260): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 1,
    errorCorrectionLevel: "M",
    color: {
      dark: "#2B2111",
      light: "#FFFDF7",
    },
  });
}

async function ensureFontsReady(): Promise<void> {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  try {
    await Promise.all([
      document.fonts.load('700 84px "Playfair Display"'),
      document.fonts.load('600 32px "Be Vietnam Pro"'),
      document.fonts.load('400 28px "Be Vietnam Pro"'),
      document.fonts.ready,
    ]);
  } catch {
    // Fallback gracefully if custom fonts fail to load offline
  }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function fitSingleLineFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  fontBuilder: (size: number) => string
): number {
  let size = maxSize;
  while (size > minSize) {
    ctx.font = fontBuilder(size);
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return minSize;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Exports a crisp 2480x1754 (300-DPI A4 Landscape) PNG certificate with full Vietnamese Unicode fonts & QR Code.
 */
export async function exportCertificatePng(data: CertificateRenderData): Promise<void> {
  await ensureFontsReady();

  const verifyUrl = getCertificateVerifyUrl(data.certificateCode);
  const qrDataUrl = await generateQrDataUrl(verifyUrl, 300);

  const [adppLogo, orgLogo, sigImg, qrImg] = await Promise.all([
    loadImage("/favicon.png"),
    data.organizerLogoUrl ? loadImage(data.organizerLogoUrl) : Promise.resolve(null),
    data.signatureUrl ? loadImage(data.signatureUrl) : Promise.resolve(null),
    loadImage(qrDataUrl),
  ]);

  const W = 2480;
  const H = 1754;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const SERIF = '"Playfair Display", "Times New Roman", Georgia, serif';
  const SANS = '"Be Vietnam Pro", "Segoe UI", Arial, sans-serif';

  // Cream-white background with subtle warm radial glow
  ctx.fillStyle = "#FFFDF7";
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 1300);
  grad.addColorStop(0, "rgba(251, 243, 223, 0.32)");
  grad.addColorStop(1, "rgba(255, 253, 247, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Ornamental gold corners
  ctx.fillStyle = "#F7EBD0";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(310, 0);
  ctx.lineTo(0, 310);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W - 310, 0);
  ctx.lineTo(W, 310);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(310, H);
  ctx.lineTo(0, H - 310);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(W, H);
  ctx.lineTo(W - 310, H);
  ctx.lineTo(W, H - 310);
  ctx.closePath();
  ctx.fill();

  // Double bronze-gold borders
  ctx.strokeStyle = "#A97926";
  ctx.lineWidth = 12;
  ctx.strokeRect(64, 64, W - 128, H - 128);

  ctx.strokeStyle = "#DFC180";
  ctx.lineWidth = 4;
  ctx.strokeRect(94, 94, W - 188, H - 188);

  // Corner diamonds
  const drawDiamond = (cx: number, cy: number, r: number) => {
    ctx.fillStyle = "#A97926";
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();
  };
  drawDiamond(94, 94, 14);
  drawDiamond(W - 94, 94, 14);
  drawDiamond(94, H - 94, 14);
  drawDiamond(W - 94, H - 94, 14);

  // ── HEADER: Logos + Organizer Name + Title ──
  const logoY = 140;
  const logoH = 74;
  if (adppLogo && orgLogo) {
    const adppW = (adppLogo.width / adppLogo.height) * logoH;
    const orgW = (orgLogo.width / orgLogo.height) * logoH;
    const gap = 44;
    const totalW = adppW + gap + orgW;
    const startX = W / 2 - totalW / 2;
    ctx.drawImage(adppLogo, startX, logoY, adppW, logoH);
    ctx.strokeStyle = "#DFC180";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(startX + adppW + gap / 2, logoY + 10);
    ctx.lineTo(startX + adppW + gap / 2, logoY + logoH - 10);
    ctx.stroke();
    ctx.drawImage(orgLogo, startX + adppW + gap, logoY, orgW, logoH);
  } else if (adppLogo) {
    const adppW = (adppLogo.width / adppLogo.height) * logoH;
    ctx.drawImage(adppLogo, W / 2 - adppW / 2, logoY, adppW, logoH);
  } else if (orgLogo) {
    const orgW = (orgLogo.width / orgLogo.height) * logoH;
    ctx.drawImage(orgLogo, W / 2 - orgW / 2, logoY, orgW, logoH);
  }

  ctx.textAlign = "center";
  const orgHeaderSize = fitSingleLineFontSize(
    ctx,
    data.organizerName.toUpperCase(),
    W - 420,
    30,
    20,
    (s) => `600 ${s}px ${SANS}`
  );
  ctx.font = `600 ${orgHeaderSize}px ${SANS}`;
  ctx.fillStyle = "#7C6438";
  ctx.fillText(data.organizerName.toUpperCase(), W / 2, 266);

  // Main Vietnamese Title (Playfair Display renders Vietnamese diacritics crisply)
  ctx.font = `700 96px ${SERIF}`;
  ctx.fillStyle = "#2B2111";
  ctx.fillText("GIẤY CHỨNG NHẬN", W / 2, 384);

  ctx.font = `600 28px ${SANS}`;
  ctx.fillStyle = "#9A6B1E";
  ctx.fillText("C E R T I F I C A T E   O F   A C H I E V E M E N T", W / 2, 434);

  // Decorative gold rule
  ctx.strokeStyle = "#DFC180";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 260, 466);
  ctx.lineTo(W / 2 + 260, 466);
  ctx.stroke();
  drawDiamond(W / 2, 466, 9);

  // ── MAIN CONTENT ──
  ctx.font = `italic 36px ${SERIF}`;
  ctx.fillStyle = "#5C4D34";
  ctx.fillText("Trân trọng trao tặng thí sinh", W / 2, 540);

  // Recipient Full Name (auto-scaled so long names never overflow)
  const recipientFontSize = fitSingleLineFontSize(
    ctx,
    data.recipientName,
    W - 380,
    92,
    46,
    (s) => `700 ${s}px ${SERIF}`
  );
  ctx.font = `700 ${recipientFontSize}px ${SERIF}`;
  ctx.fillStyle = "#8A5A10";
  ctx.fillText(data.recipientName, W / 2, 650);

  // Underline under recipient name
  const nameUnderlineW = Math.min(920, Math.max(460, ctx.measureText(data.recipientName).width + 80));
  ctx.strokeStyle = "#DFC180";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - nameUnderlineW / 2, 678);
  ctx.lineTo(W / 2 + nameUnderlineW / 2, 678);
  ctx.stroke();

  // Achievement badge
  const achievementDisplay = `${data.achievementLabel.toUpperCase()}  ·  ${data.achievement.toUpperCase()}`;
  const achSize = fitSingleLineFontSize(ctx, achievementDisplay, W - 460, 34, 22, (s) => `700 ${s}px ${SANS}`);
  ctx.font = `700 ${achSize}px ${SANS}`;
  const pillW = Math.min(W - 360, ctx.measureText(achievementDisplay).width + 110);
  const pillH = 74;
  const pillX = W / 2 - pillW / 2;
  const pillY = 716;
  ctx.fillStyle = "#F6E7C1";
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, 37);
  ctx.fill();
  ctx.strokeStyle = "#C79A43";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = "#734B0B";
  ctx.fillText(achievementDisplay, W / 2, pillY + 49);

  // Tournament Name (up to 2 wrapped lines)
  ctx.fillStyle = "#2B2111";
  const compFontSize = fitSingleLineFontSize(ctx, data.tournamentName, W - 420, 48, 34, (s) => `700 ${s}px ${SANS}`);
  ctx.font = `700 ${compFontSize}px ${SANS}`;
  const compLines = wrapText(ctx, data.tournamentName, W - 420).slice(0, 2);
  let y = 864;
  for (const line of compLines) {
    ctx.fillText(line, W / 2, y);
    y += compFontSize + 14;
  }

  // Tournament period
  ctx.font = `600 28px ${SANS}`;
  ctx.fillStyle = "#7C6438";
  ctx.fillText(
    `Thời gian tổ chức: ${formatTournamentPeriodVi(data.tournamentStartDate, data.tournamentEndDate)}`,
    W / 2,
    y + 8
  );
  y += 58;

  // Citation (up to 2 wrapped lines)
  ctx.font = `400 29px ${SANS}`;
  ctx.fillStyle = "#4A3F2E";
  const citLines = wrapText(ctx, data.citation, W - 520).slice(0, 2);
  for (const line of citLines) {
    ctx.fillText(line, W / 2, y);
    y += 42;
  }

  // ── FOOTER (3 balanced columns: Left info | Center QR | Right Representative) ──
  const footerTop = 1230;
  ctx.strokeStyle = "rgba(223, 193, 128, 0.7)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(160, footerTop - 36);
  ctx.lineTo(W - 160, footerTop - 36);
  ctx.stroke();

  // LEFT COLUMN
  const leftX = 170;
  ctx.textAlign = "left";
  ctx.fillStyle = "#2B2111";
  ctx.font = `600 28px ${SANS}`;
  ctx.fillText(formatLongDateVi(data.issuedAt), leftX, footerTop + 42);

  ctx.fillStyle = "#7C6438";
  ctx.font = `600 26px ${SANS}`;
  ctx.fillText(`Mã chứng nhận: ${data.certificateCode}`, leftX, footerTop + 92);

  ctx.fillStyle = "#5C4D34";
  ctx.font = `500 24px ${SANS}`;
  ctx.fillText("Hệ thống: AI Debate Practice Platform (ADPP)", leftX, footerTop + 140);

  ctx.fillStyle = "#7C6F5B";
  ctx.font = `400 21px ${SANS}`;
  const urlLines = wrapText(ctx, `Xác thực: ${verifyUrl}`, 740).slice(0, 2);
  let urlY = footerTop + 186;
  for (const ul of urlLines) {
    ctx.fillText(ul, leftX, urlY);
    urlY += 30;
  }

  // CENTER COLUMN (QR Code)
  const centerX = W / 2;
  const qrSize = 216;
  if (qrImg) {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(centerX - qrSize / 2 - 12, footerTop - 6, qrSize + 24, qrSize + 24);
    ctx.strokeStyle = "#DFC180";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(centerX - qrSize / 2 - 12, footerTop - 6, qrSize + 24, qrSize + 24);
    ctx.drawImage(qrImg, centerX - qrSize / 2, footerTop + 6, qrSize, qrSize);
  }
  ctx.textAlign = "center";
  ctx.fillStyle = "#4A3F2E";
  ctx.font = `600 21px ${SANS}`;
  ctx.fillText("Quét mã để xác thực chứng nhận", centerX, footerTop + qrSize + 44);
  ctx.fillStyle = "#7C6F5B";
  ctx.font = `400 19px ${SANS}`;
  ctx.fillText("Scan to verify certificate", centerX, footerTop + qrSize + 72);

  // RIGHT COLUMN (Representative — NO fake signature or stamp)
  const rightCenterX = W - 490;
  ctx.textAlign = "center";
  ctx.fillStyle = "#7C6438";
  ctx.font = `700 26px ${SANS}`;
  ctx.fillText((data.representativeTitle || "TRƯỞNG BAN TỔ CHỨC").toUpperCase(), rightCenterX, footerTop + 34);

  if (sigImg) {
    const maxSigH = 110;
    const maxSigW = 340;
    const scale = Math.min(maxSigW / sigImg.width, maxSigH / sigImg.height, 1);
    const sw = sigImg.width * scale;
    const sh = sigImg.height * scale;
    ctx.drawImage(sigImg, rightCenterX - sw / 2, footerTop + 56, sw, sh);
  }

  ctx.strokeStyle = "#DFC180";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(rightCenterX - 240, footerTop + 186);
  ctx.lineTo(rightCenterX + 240, footerTop + 186);
  ctx.stroke();

  const repFontSize = fitSingleLineFontSize(ctx, data.representativeName, 540, 34, 22, (s) => `700 ${s}px ${SERIF}`);
  ctx.fillStyle = "#2B2111";
  ctx.font = `700 ${repFontSize}px ${SERIF}`;
  ctx.fillText(data.representativeName, rightCenterX, footerTop + 232);

  const orgFootSize = fitSingleLineFontSize(ctx, data.organizerName, 560, 23, 17, (s) => `500 ${s}px ${SANS}`);
  ctx.fillStyle = "#6B5B3E";
  ctx.font = `500 ${orgFootSize}px ${SANS}`;
  ctx.fillText(data.organizerName, rightCenterX, footerTop + 268);

  // Revoked watermark if exporting a revoked certificate
  if (data.status === "Revoked") {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 8);
    ctx.font = `700 180px ${SANS}`;
    ctx.fillStyle = "rgba(185, 28, 28, 0.16)";
    ctx.textAlign = "center";
    ctx.fillText("ĐÃ THU HỒI / REVOKED", 0, 0);
    ctx.restore();
  }

  const safeCode = data.certificateCode.replace(/[^A-Za-z0-9_-]+/g, "_");
  const link = document.createElement("a");
  link.download = `ADPP_Certificate_${safeCode}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

/**
 * Opens a crisp A4 Landscape print/PDF window with embedded Google Fonts & QR code.
 */
export async function printCertificatePdf(data: CertificateRenderData): Promise<boolean> {
  const win = window.open("", "_blank", "width=1180,height=820");
  if (!win) return false;

  const verifyUrl = getCertificateVerifyUrl(data.certificateCode);
  const qrDataUrl = await generateQrDataUrl(verifyUrl, 240);
  const period = formatTournamentPeriodVi(data.tournamentStartDate, data.tournamentEndDate);
  const issuedDate = formatLongDateVi(data.issuedAt);
  const achievementDisplay = `${data.achievementLabel.toUpperCase()} · ${data.achievement.toUpperCase()}`;

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Giấy chứng nhận - ${escapeHtml(data.recipientName)} (${escapeHtml(data.certificateCode)})</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Playfair+Display:ital,wght@0,600;0,700;1,400&display=swap" rel="stylesheet" />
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
      font-family: "Be Vietnam Pro", "Segoe UI", Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 297mm;
      height: 210mm;
      background: #FFFDF7;
      position: relative;
      padding: 10mm;
      overflow: hidden;
    }
    .outer {
      width: 100%;
      height: 100%;
      border: 3px solid #A97926;
      padding: 4mm;
      display: flex;
      position: relative;
    }
    .inner {
      flex: 1;
      border: 1.25px solid #DFC180;
      padding: 9mm 14mm 8mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      text-align: center;
      position: relative;
    }
    .logos { display: flex; align-items: center; justify-content: center; gap: 14px; margin-bottom: 4px; }
    .logos img { height: 34px; width: auto; object-fit: contain; }
    .logo-sep { width: 1px; height: 24px; background: #DFC180; }
    .org-top { font-size: 9.5pt; font-weight: 600; letter-spacing: 0.14em; color: #7C6438; text-transform: uppercase; margin: 0 0 4px; }
    .title { font-family: "Playfair Display", "Times New Roman", serif; font-size: 32pt; font-weight: 700; color: #2B2111; margin: 0; line-height: 1.15; }
    .subtitle { font-size: 9pt; font-weight: 600; letter-spacing: 0.24em; color: #9A6B1E; margin-top: 3px; }
    .rule { width: 130px; height: 1.5px; background: #DFC180; margin: 8px auto 0; }
    .main { margin: 4px 0; }
    .intro { font-family: "Playfair Display", serif; font-style: italic; font-size: 12.5pt; color: #5C4D34; margin: 0 0 6px; }
    .recipient {
      font-family: "Playfair Display", "Times New Roman", serif;
      font-size: 28pt;
      font-weight: 700;
      color: #8A5A10;
      padding: 0 18px 6px;
      border-bottom: 1.5px solid #DFC180;
      display: inline-block;
      max-width: 92%;
      word-break: break-word;
    }
    .award {
      display: inline-block;
      margin-top: 10px;
      padding: 6px 24px;
      border-radius: 999px;
      background: #F6E7C1;
      border: 1px solid #C79A43;
      color: #734B0B;
      font-size: 11.5pt;
      font-weight: 700;
      letter-spacing: 0.06em;
    }
    .tournament { font-size: 15.5pt; font-weight: 700; color: #2B2111; margin: 10px auto 4px; max-width: 88%; line-height: 1.3; }
    .period { font-size: 10pt; font-weight: 600; color: #7C6438; margin: 0 0 6px; }
    .citation { font-size: 10.5pt; line-height: 1.5; color: #4A3F2E; max-width: 82%; margin: 0 auto; }
    .footer {
      border-top: 1px solid rgba(223, 193, 128, 0.75);
      padding-top: 8px;
      display: grid;
      grid-template-columns: 1.25fr 0.9fr 1.15fr;
      align-items: end;
      gap: 12px;
    }
    .foot-left { text-align: left; font-size: 8.8pt; color: #5C4D34; line-height: 1.55; }
    .foot-left .date { font-size: 9.5pt; font-weight: 600; color: #2B2111; }
    .foot-left .code { font-weight: 600; color: #7C6438; }
    .foot-left .url { font-size: 7.8pt; color: #7C6F5B; word-break: break-all; }
    .foot-center { text-align: center; }
    .foot-center img { width: 74px; height: 74px; padding: 3px; background: #fff; border: 1px solid #DFC180; display: block; margin: 0 auto 3px; }
    .foot-center .qr-vi { font-size: 7.8pt; font-weight: 600; color: #4A3F2E; }
    .foot-center .qr-en { font-size: 7pt; color: #7C6F5B; }
    .foot-right { text-align: center; }
    .rep-title { font-size: 8.8pt; font-weight: 700; color: #7C6438; letter-spacing: 0.06em; text-transform: uppercase; }
    .sig-box { height: 38px; display: flex; align-items: center; justify-content: center; margin: 4px 0; }
    .sig-box img { max-height: 36px; max-width: 130px; object-fit: contain; }
    .rep-name { border-top: 1px solid #DFC180; padding-top: 5px; font-family: "Playfair Display", serif; font-size: 12pt; font-weight: 700; color: #2B2111; }
    .rep-org { font-size: 8.3pt; color: #6B5B3E; margin-top: 2px; }
    .revoked-stamp {
      position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
      pointer-events: none; font-size: 56pt; font-weight: 700; color: rgba(185, 28, 28, 0.16);
      transform: rotate(-20deg);
    }
    @media print { body { background: #fff; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="outer">
      <div class="inner">
        ${data.status === "Revoked" ? '<div class="revoked-stamp">ĐÃ THU HỒI / REVOKED</div>' : ""}
        <div>
          <div class="logos">
            <img src="/favicon.png" alt="ADPP Logo" />
            ${data.organizerLogoUrl ? `<span class="logo-sep"></span><img src="${escapeHtml(data.organizerLogoUrl)}" alt="Organizer Logo" />` : ""}
          </div>
          <p class="org-top">${escapeHtml(data.organizerName)}</p>
          <h1 class="title">GIẤY CHỨNG NHẬN</h1>
          <div class="subtitle">CERTIFICATE OF ACHIEVEMENT</div>
          <div class="rule"></div>
        </div>

        <div class="main">
          <p class="intro">Trân trọng trao tặng thí sinh</p>
          <div class="recipient">${escapeHtml(data.recipientName)}</div>
          <div><span class="award">${escapeHtml(achievementDisplay)}</span></div>
          <div class="tournament">${escapeHtml(data.tournamentName)}</div>
          <p class="period">Thời gian tổ chức: ${escapeHtml(period)}</p>
          <p class="citation">${escapeHtml(data.citation)}</p>
        </div>

        <div class="footer">
          <div class="foot-left">
            <div class="date">${escapeHtml(issuedDate)}</div>
            <div class="code">Mã chứng nhận: ${escapeHtml(data.certificateCode)}</div>
            <div>AI Debate Practice Platform (ADPP)</div>
            <div class="url">Xác thực: ${escapeHtml(verifyUrl)}</div>
          </div>
          <div class="foot-center">
            <img src="${qrDataUrl}" alt="QR xác thực chứng nhận" />
            <div class="qr-vi">Quét mã để xác thực chứng nhận</div>
            <div class="qr-en">Scan to verify certificate</div>
          </div>
          <div class="foot-right">
            <div class="rep-title">${escapeHtml(data.representativeTitle || "TRƯỞNG BAN TỔ CHỨC")}</div>
            <div class="sig-box">
              ${data.signatureUrl ? `<img src="${escapeHtml(data.signatureUrl)}" alt="Chữ ký đại diện" />` : ""}
            </div>
            <div class="rep-name">${escapeHtml(data.representativeName)}</div>
            <div class="rep-org">${escapeHtml(data.organizerName)}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <script>
    (async function () {
      if (document.fonts && document.fonts.ready) {
        try { await document.fonts.ready; } catch (e) {}
      }
      setTimeout(function () { window.print(); }, 250);
    })();
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

