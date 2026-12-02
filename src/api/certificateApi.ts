import axiosClient from "./axiosClient";
import type { ApiResponse } from "../types";
import type {
  AdminCertificateListResponse,
  BatchIssueCertificatesRequest,
  BatchIssueCertificatesResponse,
  CertificateDto,
  IssueCertificateRequest,
  PublicCertificateVerificationDto,
  TournamentCertificatesOverviewDto,
} from "../types/certificate.types";

const certificateApi = {
  getTournamentOverview: (tournamentId: number | string): Promise<ApiResponse<TournamentCertificatesOverviewDto>> =>
    axiosClient.get(`/certificates/tournament/${tournamentId}`),

  issue: (request: IssueCertificateRequest): Promise<ApiResponse<CertificateDto>> =>
    axiosClient.post("/certificates/issue", request),

  issueBatch: (request: BatchIssueCertificatesRequest): Promise<ApiResponse<BatchIssueCertificatesResponse>> =>
    axiosClient.post("/certificates/issue-batch", request),

  getMyCertificates: (): Promise<ApiResponse<CertificateDto[]>> =>
    axiosClient.get("/certificates/my-certificates"),

  getById: (id: number | string): Promise<ApiResponse<CertificateDto>> =>
    axiosClient.get(`/certificates/${id}`),

  getDownloadPayload: (id: number | string): Promise<ApiResponse<CertificateDto>> =>
    axiosClient.get(`/certificates/${id}/download`),

  verifyByCode: (certificateCode: string): Promise<ApiResponse<PublicCertificateVerificationDto>> =>
    axiosClient.get(`/certificates/verify/${encodeURIComponent(certificateCode.trim())}`),

  revoke: (id: number | string, reason: string): Promise<ApiResponse<CertificateDto>> =>
    axiosClient.patch(`/certificates/${id}/revoke`, { reason }),

  listForAdmin: (params?: {
    search?: string;
    status?: string;
    tournamentId?: number;
    page?: number;
    pageSize?: number;
  }): Promise<ApiResponse<AdminCertificateListResponse>> =>
    axiosClient.get("/certificates/admin", { params }),
};

export default certificateApi;

