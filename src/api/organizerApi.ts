import axiosClient from "./axiosClient";
import {
  AddCompetitionMemberRequest,
  ApiResponse,
  CandidatePurpose,
  CompetitionCandidate,
  CompetitionSessionsBoard,
  FinalizeDecisionRequest,
  InviteJudgesRequest,
  InviteJudgesResponse,
  JudgeSetupInfo,
  JudgeSetupRequest,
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

  /** Invite judges by email (up to 50): an unknown email gets an account and a "set your password" link. */
  inviteJudges: (competitionId: number | string, data: InviteJudgesRequest): Promise<ApiResponse<InviteJudgesResponse>> =>
    axiosClient.post(`/competitions/${competitionId}/judges/invite`, data),

  /** POST /competitions/{id}/judges/invite-excel: multipart "file" (.xlsx) and "frontendOrigin"; same results as inviteJudges, with the Excel row. */
  inviteJudgesExcel: (competitionId: number | string, file: File, frontendOrigin: string): Promise<ApiResponse<InviteJudgesResponse>> => {
    const form = new FormData();
    form.append("file", file);
    form.append("frontendOrigin", frontendOrigin);
    return axiosClient.post(`/competitions/${competitionId}/judges/invite-excel`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  /** GET /competitions/judges/invite-template: the .xlsx template (Họ tên, Email), saved as mau-moi-giam-khao.xlsx. */
  downloadJudgeInviteTemplate: async (): Promise<void> => {
    const blob = (await axiosClient.get("/competitions/judges/invite-template", { responseType: "blob" })) as unknown as Blob;
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mau-moi-giam-khao.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  },

  removeJudge: (competitionId: number | string, userId: number | string): Promise<ApiResponse<object>> =>
    axiosClient.delete(`/competitions/${competitionId}/judges/${userId}`),

  /** Picking the owner (or null) unassigns the match: it then has no judge until one is assigned. */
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

/** Public (no sign-in): the judge account created by an invitation sets its password. */
export const judgeAccountApi = {
  getSetup: (token: string): Promise<ApiResponse<JudgeSetupInfo>> =>
    axiosClient.get("/judge-accounts/setup", { params: { token } }),

  completeSetup: (data: JudgeSetupRequest): Promise<ApiResponse<object>> =>
    axiosClient.post("/judge-accounts/setup", data),
};

export default organizerApi;
