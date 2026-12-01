import axiosClient from "./axiosClient";
import {
  AddCompetitionMemberRequest,
  ApiResponse,
  CandidatePurpose,
  CompetitionCandidate,
  CompetitionSessionsBoard,
  FinalizeDecisionRequest,
  MatchReviewDossier,
  OrganizerCompetitionItem,
  OrganizerMatchFilter,
  OrganizerMatchItem,
  OrganizerTeamsResponse,
} from "../types";

/** Organizer workspace: competitions I own or judge, and their matches. */
const organizerApi = {
  getMyCompetitions: (): Promise<ApiResponse<OrganizerCompetitionItem[]>> =>
    axiosClient.get("/organizer/competitions"),

  /** "Quản lý đội" of a TEAM competition: every team (or one status), counts and what I may do. */
  getTeams: (competitionId: number | string, status?: string): Promise<ApiResponse<OrganizerTeamsResponse>> =>
    axiosClient.get(`/organizer/competitions/${competitionId}/teams`, { params: status ? { status } : undefined }),

  getMatches: (params?: OrganizerMatchFilter): Promise<ApiResponse<OrganizerMatchItem[]>> =>
    axiosClient.get("/organizer/matches", { params }),

  getCandidates: (
    competitionId: number | string,
    purpose: CandidatePurpose,
    keyword: string
  ): Promise<ApiResponse<CompetitionCandidate[]>> =>
    axiosClient.get(`/competitions/${competitionId}/candidates`, { params: { purpose, keyword } }),

  addParticipant: (competitionId: number | string, data: AddCompetitionMemberRequest): Promise<ApiResponse<object>> =>
    axiosClient.post(`/competitions/${competitionId}/participants`, data),

  addJudge: (competitionId: number | string, data: AddCompetitionMemberRequest): Promise<ApiResponse<object>> =>
    axiosClient.post(`/competitions/${competitionId}/judges`, data),

  removeJudge: (competitionId: number | string, userId: number | string): Promise<ApiResponse<object>> =>
    axiosClient.delete(`/competitions/${competitionId}/judges/${userId}`),

  /** judgeUserId null = the owner judges the match (unassign). */
  assignMatchJudge: (
    competitionId: number | string,
    matchId: number | string,
    judgeUserId: number | null
  ): Promise<ApiResponse<object>> =>
    axiosClient.put(`/competitions/${competitionId}/matches/${matchId}/judge`, { judgeUserId }),

  /** PUT schedule: UTC ISO or null to clear. 400 = in the past, 409 = match has a result. */
  scheduleMatch: (competitionId: number | string, matchId: number | string, scheduledAt: string | null): Promise<ApiResponse<object>> =>
    axiosClient.put(`/competitions/${competitionId}/matches/${matchId}/schedule`, { scheduledAt }),

  /** Live sessions board of a competition (owner or judge; 403 otherwise). */
  getSessions: (competitionId: number | string): Promise<ApiResponse<CompetitionSessionsBoard>> =>
    axiosClient.get(`/organizer/competitions/${competitionId}/sessions`),

  getMatchReview: (competitionId: number | string, matchId: number | string): Promise<ApiResponse<MatchReviewDossier>> =>
    axiosClient.get(`/competitions/${competitionId}/matches/${matchId}/review`),

  finalizeMatch: (
    competitionId: number | string,
    matchId: number | string,
    data: FinalizeDecisionRequest
  ): Promise<ApiResponse<object>> =>
    axiosClient.post(`/competitions/${competitionId}/matches/${matchId}/finalize`, data),
};

export default organizerApi;
