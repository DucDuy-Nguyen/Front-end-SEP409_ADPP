import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import VerifyCertificatePage from "../pages/public/VerifyCertificate/VerifyCertificatePage";
import CertificateCardPreview from "../components/competition/certificate/CertificateCardPreview";
import { getCertificateVerifyUrl } from "../utils/certificateExport";
import certificateApi from "../api/certificateApi";

vi.mock("../api/certificateApi", () => ({
  default: {
    verifyByCode: vi.fn(),
  },
}));

vi.mock("qrcode", () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,fakeqr"),
  },
}));

describe("Tournament Certificate Verification & Preview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("generates dynamic verification URL without hardcoding localhost", () => {
    const url = getCertificateVerifyUrl("ADPP-2026-A8F92C71");
    expect(url).toContain("/verify-certificate/ADPP-2026-A8F92C71");
  });

  it("renders Valid certificate on public verify route", async () => {
    vi.mocked(certificateApi.verifyByCode).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        verificationStatus: "Valid",
        certificateCode: "ADPP-2026-A8F92C71",
        recipientName: "Trần Minh Quân",
        tournamentName: "Giải Tranh Biện Mùa Thu 2026",
        achievement: "Champion",
        achievementLabel: "Quán quân",
        tournamentStartDate: "2026-11-01T00:00:00Z",
        tournamentEndDate: "2026-11-05T00:00:00Z",
        issuedAt: "2026-11-06T00:00:00Z",
        organizerName: "Câu Lạc Bộ Tranh Biện FPT",
        status: "Valid",
      },
    });

    render(
      <MemoryRouter initialEntries={["/verify-certificate/ADPP-2026-A8F92C71"]}>
        <Routes>
          <Route path="/verify-certificate/:certificateCode" element={<VerifyCertificatePage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Giấy chứng nhận hợp lệ")).toBeInTheDocument();
    });
    expect(screen.getByText("Trần Minh Quân")).toBeInTheDocument();
    expect(screen.getByText("ADPP-2026-A8F92C71")).toBeInTheDocument();
    expect(screen.getByText("Giải Tranh Biện Mùa Thu 2026")).toBeInTheDocument();
    expect(screen.getByText("Câu Lạc Bộ Tranh Biện FPT")).toBeInTheDocument();
  });

  it("renders Revoked certificate with revocation reason", async () => {
    vi.mocked(certificateApi.verifyByCode).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        verificationStatus: "Revoked",
        certificateCode: "ADPP-2026-REVOKED1",
        recipientName: "Nguyễn Thị Lan",
        tournamentName: "Giải Tranh Biện Toàn Quốc",
        achievement: "Runner-up",
        achievementLabel: "Á quân",
        tournamentStartDate: "2026-10-01T00:00:00Z",
        tournamentEndDate: "2026-10-03T00:00:00Z",
        issuedAt: "2026-10-04T00:00:00Z",
        organizerName: "BTC Quốc Gia",
        status: "Revoked",
        revokedAt: "2026-10-05T00:00:00Z",
        revocationReason: "Điều chỉnh kết quả sau phúc khảo",
      },
    });

    render(
      <MemoryRouter initialEntries={["/verify-certificate/ADPP-2026-REVOKED1"]}>
        <Routes>
          <Route path="/verify-certificate/:certificateCode" element={<VerifyCertificatePage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Giấy chứng nhận đã bị thu hồi")).toBeInTheDocument();
    });
    expect(screen.getByText(/Điều chỉnh kết quả sau phúc khảo/)).toBeInTheDocument();
  });

  it("renders NotFound state for unknown certificate code", async () => {
    vi.mocked(certificateApi.verifyByCode).mockResolvedValue({
      success: true,
      message: "OK",
      data: {
        verificationStatus: "NotFound",
        certificateCode: "ADPP-2026-UNKNOWN0",
      },
    });

    render(
      <MemoryRouter initialEntries={["/verify-certificate/ADPP-2026-UNKNOWN0"]}>
        <Routes>
          <Route path="/verify-certificate/:certificateCode" element={<VerifyCertificatePage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Không tìm thấy giấy chứng nhận")).toBeInTheDocument();
    });
  });

  it("renders Vietnamese title, long recipient name, and QR instructions cleanly in preview", async () => {
    render(
      <CertificateCardPreview
        data={{
          certificateCode: "ADPP-2026-A8F92C71",
          recipientName: "Nguyễn Hoàng Bảo Ngọc Phương Thảo Trâm Anh",
          tournamentName: "Giải Vô Địch Tranh Biện Sinh Viên Toàn Quốc Mở Rộng Lần Thứ XII",
          organizerName: "Trường Đại Học FPT Thành Phố Hồ Chí Minh",
          representativeName: "TS. Nguyễn Văn Đại Diện",
          representativeTitle: "TRƯỞNG BAN TỔ CHỨC",
          achievement: "Champion",
          achievementLabel: "Quán quân",
          citation: "Đã xuất sắc giành danh hiệu Quán quân của giải đấu.",
          tournamentStartDate: "2026-11-01T00:00:00Z",
          tournamentEndDate: "2026-11-05T00:00:00Z",
          issuedAt: "2026-11-06T00:00:00Z",
          status: "Valid",
        }}
      />
    );

    expect(screen.getByText("GIẤY CHỨNG NHẬN")).toBeInTheDocument();
    expect(screen.getByText("CERTIFICATE OF ACHIEVEMENT")).toBeInTheDocument();
    expect(screen.getByText("Trân trọng trao tặng thí sinh")).toBeInTheDocument();
    expect(screen.getByText("Nguyễn Hoàng Bảo Ngọc Phương Thảo Trâm Anh")).toBeInTheDocument();
    expect(screen.getByText("Quét mã để xác thực chứng nhận")).toBeInTheDocument();
    expect(screen.getByText("Scan to verify certificate")).toBeInTheDocument();
    expect(screen.getByText("TRƯỞNG BAN TỔ CHỨC")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByAltText("QR xác thực chứng nhận")).toBeInTheDocument();
    });
  });
});

