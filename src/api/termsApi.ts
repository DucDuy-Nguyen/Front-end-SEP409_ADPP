import axiosClient from "./axiosClient";
import type { ApiResponse, TermsDocument, TermsMe, TermsType } from "../types";

const termsApi = {
  /** Public: no sign-in needed */
  getTerms: (type: TermsType): Promise<ApiResponse<TermsDocument>> => axiosClient.get(`/terms/${type}`),

  getMine: (): Promise<ApiResponse<TermsMe>> => axiosClient.get("/terms/me"),

  /** `version` must be the one the person just read */
  acceptOrganizer: (version: string): Promise<ApiResponse<object>> => axiosClient.post("/terms/organizer/accept", { version }),

  /** A participant agrees per competition */
  acceptParticipant: (version: string, competitionId: number | string): Promise<ApiResponse<object>> =>
    axiosClient.post("/terms/participant/accept", { version, competitionId: Number(competitionId) }),
};

export default termsApi;
