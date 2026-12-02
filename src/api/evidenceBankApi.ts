import axiosClient from "./axiosClient";
import {
  ApiResponse,
  EvidenceFact,
  EvidenceFactPage,
  EvidenceFactQuery,
  EvidenceSuggestions,
  EvidenceBankTopic,
} from "../types";

/** Drops empty values so the Backend never sees `topic=` or `q=`. */
const clean = (params: Record<string, string | number | undefined | null>) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));

/** "Ngân hàng dẫn chứng": facts with their sources, saved by each learner. */
const evidenceBankApi = {
  getTopics: (): Promise<ApiResponse<EvidenceBankTopic[]>> => axiosClient.get("/evidence-bank/topics"),

  /** mode=semantic needs `q` (400 without it). */
  getFacts: (query: EvidenceFactQuery = {}): Promise<ApiResponse<EvidenceFactPage>> =>
    axiosClient.get("/evidence-bank/facts", { params: clean({ ...query }) }),

  getSaved: (query: { topic?: string; page?: number; pageSize?: number } = {}): Promise<ApiResponse<EvidenceFactPage>> =>
    axiosClient.get("/evidence-bank/saved", { params: clean({ ...query }) }),

  /** 409 SAVED_LIMIT_REACHED (500 at most), 404 NOT_FOUND; saving again is a 200. */
  save: (factId: number): Promise<ApiResponse<EvidenceFact>> => axiosClient.post("/evidence-bank/saved", { factId }),

  /** 404 when it was not saved. */
  unsave: (factId: number): Promise<ApiResponse<object>> => axiosClient.delete(`/evidence-bank/saved/${factId}`),

  /** 403 EVIDENCE_NOT_ALLOWED_IN_COMPETITION / NOT_PARTICIPANT, 404. */
  getSessionSuggestions: (
    sessionId: number | string,
    query: { q?: string; limit?: number } = {}
  ): Promise<ApiResponse<EvidenceSuggestions>> =>
    axiosClient.get(`/evidence-bank/sessions/${sessionId}/suggestions`, { params: clean({ limit: 8, ...query }) }),
};

export default evidenceBankApi;
