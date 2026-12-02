import React, { useEffect, useState } from "react";
import type { CertificateRenderData } from "../../../types/certificate.types";
import {
  formatLongDateVi,
  formatTournamentPeriodVi,
  generateQrDataUrl,
  getCertificateVerifyUrl,
} from "../../../utils/certificateExport";

interface Props {
  data: CertificateRenderData;
}

/**
 * Formal A4 Landscape cream-white & bronze-gold certificate preview.
 * Mirrors the high-DPI PNG & PDF export 1-to-1, including real QR Code and Vietnamese typography.
 */
const CertificateCardPreview: React.FC<Props> = ({ data }) => {
  const [qrUrl, setQrUrl] = useState<string>("");
  const verifyUrl = getCertificateVerifyUrl(data.certificateCode);

  useEffect(() => {
    let cancelled = false;
    generateQrDataUrl(verifyUrl, 180)
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [verifyUrl]);

  const achievementDisplay = `${data.achievementLabel.toUpperCase()} · ${data.achievement.toUpperCase()}`;
  const period = formatTournamentPeriodVi(data.tournamentStartDate, data.tournamentEndDate);
  const issuedDate = formatLongDateVi(data.issuedAt);
  const isRevoked = data.status === "Revoked";

  return (
    <div className="w-full overflow-x-auto">
      <div
        data-testid="certificate-preview"
        className="relative mx-auto aspect-[297/210] w-full min-w-[540px] max-w-[920px] overflow-hidden rounded-sm shadow-md"
        style={{ backgroundColor: "#FFFDF7", fontFamily: '"Be Vietnam Pro", "Segoe UI", Arial, sans-serif' }}
      >
        {/* Subtle gold corner accents */}
        <div
          className="pointer-events-none absolute left-0 top-0 h-16 w-16 sm:h-20 sm:w-20"
          style={{ background: "linear-gradient(135deg, #F7EBD0 50%, transparent 50%)" }}
        />
        <div
          className="pointer-events-none absolute right-0 top-0 h-16 w-16 sm:h-20 sm:w-20"
          style={{ background: "linear-gradient(225deg, #F7EBD0 50%, transparent 50%)" }}
        />
        <div
          className="pointer-events-none absolute bottom-0 left-0 h-16 w-16 sm:h-20 sm:w-20"
          style={{ background: "linear-gradient(45deg, #F7EBD0 50%, transparent 50%)" }}
        />
        <div
          className="pointer-events-none absolute bottom-0 right-0 h-16 w-16 sm:h-20 sm:w-20"
          style={{ background: "linear-gradient(315deg, #F7EBD0 50%, transparent 50%)" }}
        />

        {isRevoked && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <span className="-rotate-12 select-none text-3xl font-extrabold tracking-widest text-red-700/20 sm:text-5xl">
              ĐÃ THU HỒI / REVOKED
            </span>
          </div>
        )}

        <div className="relative z-10 flex h-full w-full p-2.5 sm:p-4">
          <div className="flex h-full w-full p-1.5 sm:p-2" style={{ border: "2.5px solid #A97926" }}>
            <div
              className="flex h-full w-full flex-col justify-between px-4 py-3 text-center sm:px-8 sm:py-5"
              style={{ border: "1px solid #DFC180" }}
            >
              {/* HEADER */}
              <div className="space-y-0.5 sm:space-y-1">
                <div className="flex items-center justify-center gap-2.5">
                  <img src="/favicon.png" alt="ADPP Logo" className="h-5 w-auto object-contain sm:h-7" />
                  {data.organizerLogoUrl && (
                    <>
                      <span className="h-4 w-px bg-[#DFC180]" aria-hidden="true" />
                      <img
                        src={data.organizerLogoUrl}
                        alt="Logo đơn vị tổ chức"
                        className="h-5 w-auto max-w-[80px] object-contain sm:h-7"
                      />
                    </>
                  )}
                </div>
                <p
                  className="mx-auto max-w-[90%] truncate text-[9px] font-semibold uppercase tracking-[0.14em] sm:text-[11px]"
                  style={{ color: "#7C6438" }}
                >
                  {data.organizerName}
                </p>
                <h3
                  className="text-lg font-bold leading-tight tracking-wide sm:text-3xl"
                  style={{ color: "#2B2111", fontFamily: '"Playfair Display", "Times New Roman", serif' }}
                >
                  GIẤY CHỨNG NHẬN
                </h3>
                <p
                  className="text-[7px] font-semibold uppercase tracking-[0.24em] sm:text-[9px]"
                  style={{ color: "#9A6B1E" }}
                >
                  CERTIFICATE OF ACHIEVEMENT
                </p>
                <div className="mx-auto h-px w-28 bg-[#DFC180]" />
              </div>

              {/* MAIN CONTENT */}
              <div className="space-y-1 sm:space-y-1.5">
                <p
                  className="text-[10px] italic sm:text-xs"
                  style={{ color: "#5C4D34", fontFamily: '"Playfair Display", serif' }}
                >
                  Trân trọng trao tặng thí sinh
                </p>
                <p
                  className="mx-auto inline-block max-w-[92%] truncate border-b px-4 pb-0.5 text-base font-bold sm:text-2xl"
                  style={{
                    color: "#8A5A10",
                    borderColor: "#DFC180",
                    fontFamily: '"Playfair Display", "Times New Roman", serif',
                  }}
                  title={data.recipientName}
                >
                  {data.recipientName}
                </p>
                <div>
                  <span
                    className="inline-block max-w-[92%] truncate rounded-full border px-3 py-0.5 text-[9px] font-bold tracking-wider sm:px-4 sm:py-1 sm:text-[11px]"
                    style={{ backgroundColor: "#F6E7C1", borderColor: "#C79A43", color: "#734B0B" }}
                  >
                    {achievementDisplay}
                  </span>
                </div>
                <p
                  className="mx-auto line-clamp-2 max-w-[88%] text-xs font-bold leading-snug sm:text-base"
                  style={{ color: "#2B2111" }}
                  title={data.tournamentName}
                >
                  {data.tournamentName}
                </p>
                <p className="text-[9px] font-semibold sm:text-[11px]" style={{ color: "#7C6438" }}>
                  Thời gian tổ chức: {period}
                </p>
                <p
                  className="mx-auto line-clamp-2 max-w-[84%] text-[9px] leading-snug sm:text-[11px]"
                  style={{ color: "#4A3F2E" }}
                >
                  {data.citation}
                </p>
              </div>

              {/* FOOTER (3 balanced zones) */}
              <div
                className="grid grid-cols-12 items-end gap-2 border-t pt-2 text-[8px] sm:pt-2.5 sm:text-[10px]"
                style={{ borderColor: "rgba(223, 193, 128, 0.75)" }}
              >
                {/* Left */}
                <div className="col-span-5 text-left leading-snug" style={{ color: "#5C4D34" }}>
                  <p className="font-semibold" style={{ color: "#2B2111" }}>
                    {issuedDate}
                  </p>
                  <p className="font-semibold" style={{ color: "#7C6438" }}>
                    Mã: {data.certificateCode}
                  </p>
                  <p className="truncate">AI Debate Practice Platform (ADPP)</p>
                  <p className="truncate text-[7px] sm:text-[8.5px]" style={{ color: "#7C6F5B" }} title={verifyUrl}>
                    {verifyUrl}
                  </p>
                </div>

                {/* Center: QR Code */}
                <div className="col-span-3 flex flex-col items-center">
                  {qrUrl ? (
                    <img
                      src={qrUrl}
                      alt="QR xác thực chứng nhận"
                      className="h-12 w-12 border bg-white p-0.5 sm:h-16 sm:w-16"
                      style={{ borderColor: "#DFC180" }}
                    />
                  ) : (
                    <div
                      className="flex h-12 w-12 items-center justify-center border bg-white text-[8px] text-neutral-400 sm:h-16 sm:w-16"
                      style={{ borderColor: "#DFC180" }}
                    >
                      QR
                    </div>
                  )}
                  <p className="mt-0.5 text-[7px] font-semibold leading-tight sm:text-[8px]" style={{ color: "#4A3F2E" }}>
                    Quét mã để xác thực chứng nhận
                  </p>
                  <p className="text-[6.5px] leading-tight sm:text-[7.5px]" style={{ color: "#7C6F5B" }}>
                    Scan to verify certificate
                  </p>
                </div>

                {/* Right: Representative (no fake signature or stamp) */}
                <div className="col-span-4 text-center leading-snug">
                  <p className="text-[7.5px] font-bold uppercase tracking-wide sm:text-[9px]" style={{ color: "#7C6438" }}>
                    {data.representativeTitle || "TRƯỞNG BAN TỔ CHỨC"}
                  </p>
                  <div className="my-1 flex h-6 items-center justify-center sm:h-9">
                    {data.signatureUrl && (
                      <img
                        src={data.signatureUrl}
                        alt="Chữ ký người đại diện"
                        className="max-h-full max-w-[110px] object-contain"
                      />
                    )}
                  </div>
                  <p
                    className="truncate border-t pt-0.5 text-[9.5px] font-bold sm:text-xs"
                    style={{
                      borderColor: "#DFC180",
                      color: "#2B2111",
                      fontFamily: '"Playfair Display", serif',
                    }}
                    title={data.representativeName}
                  >
                    {data.representativeName}
                  </p>
                  <p className="truncate text-[7.5px] sm:text-[8.5px]" style={{ color: "#6B5B3E" }} title={data.organizerName}>
                    {data.organizerName}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CertificateCardPreview;

