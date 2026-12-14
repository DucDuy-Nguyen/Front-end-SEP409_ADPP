import axiosClient from "./axiosClient";
import type {
  ApiResponse,
  BatchFactCardStatusRequest,
  BatchFactCardStatusResponse,
  CreateKnowledgeSourceRequest,
  CreateKnowledgeSourceResponse,
  DeleteKnowledgeSourceResponse,
  FactCardFilterParams,
  FactCardItem,
  FactCardListResponse,
  FactCardStatus,
  KnowledgeBaseReviewer,
  KnowledgeBaseStats,
  KnowledgeSourceFilterParams,
  KnowledgeSourceListResponse,
  UpdateFactCardRequest,
  UploadKnowledgeSourceRequest,
  UploadKnowledgeSourceResponse,
} from "../types";

const knowledgeBaseApi = {
  getStats: (): Promise<ApiResponse<KnowledgeBaseStats>> =>
    axiosClient.get("/knowledge-base/stats"),

  getSources: (
    params?: KnowledgeSourceFilterParams
  ): Promise<ApiResponse<KnowledgeSourceListResponse>> =>
    axiosClient.get("/knowledge-base/sources", {
      params: {
        topic: params?.topic || undefined,
        page: params?.page ?? 1,
        pageSize: params?.pageSize ?? 20,
      },
    }),

  createSource: (
    data: CreateKnowledgeSourceRequest,
    onUploadProgress?: (percent: number) => void
  ): Promise<ApiResponse<CreateKnowledgeSourceResponse>> =>
    axiosClient.post("/knowledge-base/sources", data, {
      onUploadProgress: onUploadProgress
        ? (evt) => {
            if (evt.total && evt.total > 0) {
              onUploadProgress(Math.min(100, Math.round((evt.loaded * 100) / evt.total)));
            }
          }
        : undefined,
    }),

  uploadSourceFile: (
    data: UploadKnowledgeSourceRequest,
    onUploadProgress?: (percent: number) => void
  ): Promise<ApiResponse<UploadKnowledgeSourceResponse>> => {
    const formData = new FormData();
    formData.append("file", data.file);
    if (data.topic) formData.append("topic", data.topic);
    if (data.title) formData.append("title", data.title);
    if (data.url) formData.append("url", data.url);
    if (data.citation) formData.append("citation", data.citation);
    if (data.publishedDate) formData.append("publishedDate", data.publishedDate);
    formData.append("autoApprove", String(Boolean(data.autoApprove)));
    if (data.chunkSentences != null) formData.append("chunkSentences", String(data.chunkSentences));
    if (data.chunkOverlap != null) formData.append("chunkOverlap", String(data.chunkOverlap));
    return axiosClient.post("/knowledge-base/sources/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: onUploadProgress
        ? (evt) => {
            if (evt.total && evt.total > 0) {
              onUploadProgress(Math.min(100, Math.round((evt.loaded * 100) / evt.total)));
            }
          }
        : undefined,
    });
  },

  downloadTemplate: async (): Promise<void> => {
    const blob = (await axiosClient.get("/knowledge-base/template", {
      responseType: "blob",
    })) as unknown as Blob;
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "knowledge_base_template.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  deleteSource: (sourceId: string): Promise<ApiResponse<DeleteKnowledgeSourceResponse>> =>
    axiosClient.delete(`/knowledge-base/sources/${sourceId}`),

  getReviewers: (): Promise<ApiResponse<KnowledgeBaseReviewer[]>> =>
    axiosClient.get("/knowledge-base/reviewers"),

  getFacts: (
    params?: FactCardFilterParams
  ): Promise<ApiResponse<FactCardListResponse>> =>
    axiosClient.get("/knowledge-base/facts", {
      params: {
        topic: params?.topic || undefined,
        status: params?.status || undefined,
        sourceId: params?.sourceId || undefined,
        q: params?.q?.trim() || undefined,
        createdByUserId: params?.createdByUserId ?? undefined,
        reviewedByUserId: params?.reviewedByUserId ?? undefined,
        page: params?.page ?? 1,
        pageSize: params?.pageSize ?? 20,
      },
    }),

  updateFact: (
    factId: string,
    data: UpdateFactCardRequest
  ): Promise<ApiResponse<FactCardItem>> =>
    axiosClient.patch(`/knowledge-base/facts/${factId}`, data),

  updateFactStatus: (
    factId: string,
    status: FactCardStatus
  ): Promise<ApiResponse<FactCardItem>> =>
    axiosClient.patch(`/knowledge-base/facts/${factId}/status`, { status }),

  batchUpdateFactStatus: (
    data: BatchFactCardStatusRequest
  ): Promise<ApiResponse<BatchFactCardStatusResponse>> =>
    axiosClient.post("/knowledge-base/facts/batch-status", data),

  deleteFact: (factId: string): Promise<ApiResponse<{ deleted?: boolean }>> =>
    axiosClient.delete(`/knowledge-base/facts/${factId}`),
};

export default knowledgeBaseApi;
