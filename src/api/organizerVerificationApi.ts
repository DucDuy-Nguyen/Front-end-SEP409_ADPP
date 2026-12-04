import axiosClient from "./axiosClient";
import type { ApiResponse } from "../types";
import type {
  AdminOrganizerVerificationListResponse,
  MyOrganizerVerificationOverviewResponse,
  OrganizerVerificationRequestDto,
} from "../types/organizerVerification.types";

const organizerVerificationApi = {
  getMine: (): Promise<ApiResponse<MyOrganizerVerificationOverviewResponse>> =>
    axiosClient.get("/organizer/verification"),

  submit: (formData: FormData): Promise<ApiResponse<OrganizerVerificationRequestDto>> =>
    axiosClient.post("/organizer/verification", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  fetchMyDocumentBlob: (documentId: number): Promise<Blob> =>
    axiosClient.get(`/organizer/verification/documents/${documentId}`, {
      responseType: "blob",
    }) as unknown as Promise<Blob>,

  // Admin endpoints
  adminList: (params?: {
    status?: string;
    keyword?: string;
    page?: number;
    pageSize?: number;
  }): Promise<ApiResponse<AdminOrganizerVerificationListResponse>> =>
    axiosClient.get("/admin/organizer-verifications", { params }),

  adminDetail: (requestId: number): Promise<ApiResponse<OrganizerVerificationRequestDto>> =>
    axiosClient.get(`/admin/organizer-verifications/${requestId}`),

  adminFetchDocumentBlob: (requestId: number, documentId: number): Promise<Blob> =>
    axiosClient.get(`/admin/organizer-verifications/${requestId}/documents/${documentId}`, {
      responseType: "blob",
    }) as unknown as Promise<Blob>,

  adminApprove: (
    requestId: number,
    payload: { approveJudgingAuthority: boolean; note?: string }
  ): Promise<ApiResponse<OrganizerVerificationRequestDto>> =>
    axiosClient.post(`/admin/organizer-verifications/${requestId}/approve`, payload),

  adminRequestRevision: (
    requestId: number,
    note: string
  ): Promise<ApiResponse<OrganizerVerificationRequestDto>> =>
    axiosClient.post(`/admin/organizer-verifications/${requestId}/request-revision`, { note }),

  adminReject: (
    requestId: number,
    note: string
  ): Promise<ApiResponse<OrganizerVerificationRequestDto>> =>
    axiosClient.post(`/admin/organizer-verifications/${requestId}/reject`, { note }),

  adminRevokeUser: (userId: number, reason: string): Promise<ApiResponse<object>> =>
    axiosClient.post(`/admin/organizer-verifications/users/${userId}/revoke`, { reason }),
};

export default organizerVerificationApi;

