import axiosClient from "./axiosClient";
import {
  ApiResponse,
  Bracket,
  AssignMatchJudgeRequest,
  CompetitionDetail,
  CompetitionImageResult,
  CompetitionCriteriaWeights,
  UpdateCriteriaWeightsRequest,
  CompetitionDocumentDto,
  CompetitionReviewResponse,
  CompetitionTopicDto,
  CompetitionTopicInput,
  CompetitionTopicSet,
  CompetitionJudge,
  CompetitionListItem,
  CompetitionQueryFilter,
  CompetitionRegistration,
  CompetitionTeam,
  CompetitionTeamDetail,
  CompetitionTeamRequest,
  CreateCompetitionDto,
  InvitationCandidate,
  PendingTeamInvitation,
  FinalizeMatchRequest,
  MatchCheckInResponse,
  MatchDetailResponse,
  MatchResult,
  MatchTimingRequest,
  MatchTimingResponse,
  MatchReviewResponse,
  MyCompetition,
  MyCompetitionScope,
  PatchCompetitionDto,
  PrepareDebateRequest,
  PrepareDebateResponse,
  TournamentBracketResponse,
} from "../types";

/** Where the bytes of a document come from (the JWT is needed: ask axios for a blob). */
export const documentContentPath = (competitionId: number | string, documentId: number | string) =>
  `/competitions/${competitionId}/documents/${documentId}/content`;

const competitionApi = {
  // ── Approval (organizer) ─────────────────────────────────────
  getReview: (id: number | string): Promise<ApiResponse<CompetitionReviewResponse>> =>
    axiosClient.get(`/competitions/${id}/review`),

  /** multipart: file, documentType, note?. The Content-Type is the File.type the browser gave. */
  uploadDocument: (
    id: number | string,
    file: File,
    documentType: string,
    note?: string,
    onProgress?: (percent: number) => void
  ): Promise<ApiResponse<CompetitionDocumentDto>> => {
    const form = new FormData();
    form.append("file", file, file.name);
    form.append("documentType", documentType);
    if (note?.trim()) form.append("note", note.trim());
    return axiosClient.post(`/competitions/${id}/documents`, form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 5 * 60_000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
      },
    });
  },

  // ── Cover image ──────────────────────────────────────────────
  /** PUT multipart, field "file" (PNG/JPG/WebP, ≤ 50 MB). Owner only. 400 bad file, 403 not the owner, 409 locked. */
  uploadImage: (
    id: number | string,
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<ApiResponse<CompetitionImageResult>> => {
    const form = new FormData();
    form.append("file", file, file.name);
    return axiosClient.put(`/competitions/${id}/image`, form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 5 * 60_000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
      },
    });
  },

  /** Owner or admin; data.imageUrl is null afterwards. */
  deleteImage: (id: number | string): Promise<ApiResponse<CompetitionImageResult>> =>
    axiosClient.delete(`/competitions/${id}/image`),

  // ── Scoring criteria weights ─────────────────────────────────
  /** Anyone; the creator also sees a Draft competition. */
  getCriteriaWeights: (id: number | string): Promise<ApiResponse<CompetitionCriteriaWeights>> =>
    axiosClient.get(`/competitions/${id}/criteria-weights`),

  /** Every criterion of the GET once, 0–100 with ≤ 2 decimals, total exactly 100. 400 invalid, 403 not the owner, 409 locked or started. */
  updateCriteriaWeights: (id: number | string, body: UpdateCriteriaWeightsRequest): Promise<ApiResponse<CompetitionCriteriaWeights>> =>
    axiosClient.put(`/competitions/${id}/criteria-weights`, body),

  /** Back to the system default. */
  resetCriteriaWeights: (id: number | string): Promise<ApiResponse<CompetitionCriteriaWeights>> =>
    axiosClient.delete(`/competitions/${id}/criteria-weights`),

  deleteDocument: (id: number | string, documentId: number | string): Promise<ApiResponse<object>> =>
    axiosClient.delete(`/competitions/${id}/documents/${documentId}`),

  /** The file as a Blob (organizer, judge or admin). */
  downloadDocument: (id: number | string, documentId: number | string): Promise<Blob> =>
    axiosClient.get(documentContentPath(id, documentId), { responseType: "blob" }) as unknown as Promise<Blob>,

  // ── Champion Certificates (organizer upload after completion) ─
  getChampionCertificates: (id: number | string): Promise<ApiResponse<CompetitionDocumentDto[]>> =>
    axiosClient.get(`/competitions/${id}/champion-certificates`),

  uploadChampionCertificate: (
    id: number | string,
    file: File,
    note?: string,
    onProgress?: (percent: number) => void,
    recipientUserId?: number | null,
    achievement?: string | null
  ): Promise<ApiResponse<CompetitionDocumentDto>> => {
    const form = new FormData();
    form.append("file", file, file.name);
    if (note?.trim()) form.append("note", note.trim());
    if (recipientUserId != null) form.append("recipientUserId", String(recipientUserId));
    if (achievement?.trim()) form.append("achievement", achievement.trim());
    return axiosClient.post(`/competitions/${id}/champion-certificates`, form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 5 * 60_000,
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
      },
    });
  },

  publishChampionCertificate: (
    id: number | string,
    documentId: number | string,
    body?: { recipientUserId?: number | null; achievement?: string | null }
  ): Promise<ApiResponse<CompetitionDocumentDto>> =>
    axiosClient.post(`/competitions/${id}/champion-certificates/${documentId}/publish`, body ?? {}),

  getMyCustomCertificates: (): Promise<ApiResponse<CompetitionDocumentDto[]>> =>
    axiosClient.get(`/competitions/my-custom-certificates`),

  deleteChampionCertificate: (id: number | string, documentId: number | string): Promise<ApiResponse<object>> =>
    axiosClient.delete(`/competitions/${id}/champion-certificates/${documentId}`),

  downloadChampionCertificate: (id: number | string, documentId: number | string): Promise<Blob> =>
    axiosClient.get(`/competitions/${id}/champion-certificates/${documentId}/content`, {
      responseType: "blob",
    }) as unknown as Promise<Blob>,

  // ── The competition's own set of topics ──
  getTopics: (id: number | string): Promise<ApiResponse<CompetitionTopicSet>> => axiosClient.get(`/competitions/${id}/topics`),

  createTopic: (id: number | string, data: CompetitionTopicInput): Promise<ApiResponse<CompetitionTopicDto>> =>
    axiosClient.post(`/competitions/${id}/topics`, data),

  updateTopic: (id: number | string, topicId: number | string, data: CompetitionTopicInput): Promise<ApiResponse<CompetitionTopicDto>> =>
    axiosClient.put(`/competitions/${id}/topics/${topicId}`, data),

  deleteTopic: (id: number | string, topicId: number | string): Promise<ApiResponse<object>> =>
    axiosClient.delete(`/competitions/${id}/topics/${topicId}`),

  submitReview: (id: number | string, note?: string): Promise<ApiResponse<CompetitionReviewResponse>> =>
    axiosClient.post(`/competitions/${id}/submit-review`, { note: note?.trim() || undefined }),

  withdrawReview: (id: number | string): Promise<ApiResponse<CompetitionReviewResponse>> =>
    axiosClient.post(`/competitions/${id}/withdraw-review`),


  // ── Competition Management ───────────────────────────────────
  getCompetitions: (
    params?: CompetitionQueryFilter
  ): Promise<ApiResponse<CompetitionListItem[]>> =>
    axiosClient.get("/competitions", { params }),

  // Alias for backward compatibility
  getAllCompetitions: (
    params?: CompetitionQueryFilter
  ): Promise<ApiResponse<CompetitionListItem[]>> =>
    axiosClient.get("/competitions", { params }),

  /** Competitions I take part in: active ones or my history. */
  getMyCompetitions: (scope: MyCompetitionScope): Promise<ApiResponse<MyCompetition[]>> =>
    axiosClient.get("/me/competitions", { params: { scope } }),

  /** POST check-in: "I am here" for my match. */
  checkInMatch: (competitionId: number | string, matchId: number | string): Promise<ApiResponse<MatchCheckInResponse>> =>
    axiosClient.post(`/competitions/${competitionId}/matches/${matchId}/check-in`),

  /** PUT the match's own preparation / turn time (null = competition default). 409 once the topic is revealed. */
  setMatchTiming: (
    competitionId: number | string,
    matchId: number | string,
    data: MatchTimingRequest
  ): Promise<ApiResponse<MatchTimingResponse>> =>
    axiosClient.put(`/competitions/${competitionId}/matches/${matchId}/timing`, data),

  /** POST forfeit: the judge declares a side absent. */
  forfeitMatch: (
    competitionId: number | string,
    matchId: number | string,
    data: { forfeitSide: "PRO" | "CON"; reason: string }
  ): Promise<ApiResponse<object>> => axiosClient.post(`/competitions/${competitionId}/matches/${matchId}/forfeit`, data),

  getCompetitionById: (
    id: number | string
  ): Promise<ApiResponse<CompetitionDetail>> =>
    axiosClient.get(`/competitions/${id}`),

  createCompetition: (
    data: CreateCompetitionDto
  ): Promise<ApiResponse<CompetitionDetail>> =>
    axiosClient.post("/competitions", data),

  patchCompetition: (
    id: number | string,
    data: PatchCompetitionDto
  ): Promise<ApiResponse<CompetitionDetail>> =>
    axiosClient.patch(`/competitions/${id}`, data),

  deleteCompetition: (id: number | string): Promise<ApiResponse<void>> =>
    axiosClient.post(`/competitions/${id}/cancel`),

  // Lifecycle status transition endpoints
  openRegistration: (id: number | string): Promise<ApiResponse<object>> =>
    axiosClient.post(`/competitions/${id}/open-registration`),

  closeRegistration: (id: number | string): Promise<ApiResponse<object>> =>
    axiosClient.post(`/competitions/${id}/close-registration`),

  startCompetition: (id: number | string): Promise<ApiResponse<object>> =>
    axiosClient.post(`/competitions/${id}/start`),

  completeCompetition: (id: number | string): Promise<ApiResponse<object>> =>
    axiosClient.post(`/competitions/${id}/complete`),

  cancelCompetition: (id: number | string): Promise<ApiResponse<object>> =>
    axiosClient.post(`/competitions/${id}/cancel`),

  /** Owner only: a Draft never submitted or rejected by the admins. Refunds its organizer right. 409 otherwise. */
  deleteDraftCompetition: (id: number | string): Promise<ApiResponse<{ competitionId: number; refundedRights: number }>> =>
    axiosClient.delete(`/competitions/${id}`),

  // ── Registrations (INDIVIDUAL Competitions) ───────────────────
  getRegistrations: (
    competitionId: number | string,
    status?: string
  ): Promise<ApiResponse<CompetitionRegistration[]>> =>
    axiosClient.get(`/competitions/${competitionId}/registrations`, {
      params: status ? { status } : undefined,
    }),

  getRegistrationById: (
    competitionId: number | string,
    registrationId: number | string
  ): Promise<ApiResponse<CompetitionRegistration>> =>
    axiosClient.get(`/competitions/${competitionId}/registrations/${registrationId}`),

  getMyRegistration: async (
    competitionId: number | string,
    userId?: number
  ): Promise<ApiResponse<CompetitionRegistration | null>> => {
    if (!userId) return { success: true, message: "", data: null };
    try {
      const listRes = await axiosClient.get<ApiResponse<CompetitionRegistration[]>>(
        `/competitions/${competitionId}/registrations`
      );
      const list = (listRes as unknown as ApiResponse<CompetitionRegistration[]>).data || [];
      const found = list.find((r) => r.userId === userId);
      return {
        success: true,
        message: "",
        data: found || null,
      };
    } catch (err: unknown) {
      const e = err as { message?: string };
      return {
        success: false,
        message: e.message || "Không thể tải trạng thái đăng ký",
        data: null,
      };
    }
  },

  registerIndividual: (
    competitionId: number | string
  ): Promise<ApiResponse<CompetitionRegistration>> =>
    axiosClient.post(`/competitions/${competitionId}/registrations`),

  approveRegistration: (
    competitionId: number | string,
    registrationId: number | string
  ): Promise<ApiResponse<CompetitionRegistration>> =>
    axiosClient.put(`/competitions/${competitionId}/registrations/${registrationId}/approve`),

  rejectRegistration: (
    competitionId: number | string,
    registrationId: number | string,
    reason: string
  ): Promise<ApiResponse<CompetitionRegistration>> =>
    axiosClient.put(`/competitions/${competitionId}/registrations/${registrationId}/reject`, {
      reason,
    }),

  updateRegistrationStatus: (
    competitionId: number | string,
    registrationId: number | string,
    reason: string
  ): Promise<ApiResponse<CompetitionRegistration>> =>
    axiosClient.put(`/competitions/${competitionId}/registrations/${registrationId}/status`, {
      reason,
    }),

  removeParticipant: async (
    competitionId: number | string,
    registrationId: number | string,
    reason: string
  ): Promise<ApiResponse<CompetitionRegistration | void>> => {
    try {
      return await axiosClient.put(
        `/competitions/${competitionId}/registrations/${registrationId}/status`,
        { reason }
      );
    } catch {
      return await axiosClient.delete(
        `/competitions/${competitionId}/registrations/${registrationId}`,
        { data: { reason } }
      );
    }
  },

  cancelMyRegistration: (
    competitionId: number | string,
    reason: string = "User requested cancellation"
  ): Promise<ApiResponse<object>> =>
    axiosClient.delete(`/competitions/${competitionId}/registrations/me`, {
      data: { reason },
    }),

  // ── Teams (TEAM Competitions) ─────────────────────────────────
  getTeams: (
    competitionId: number | string
  ): Promise<ApiResponse<CompetitionTeam[]>> =>
    axiosClient.get(`/competitions/${competitionId}/teams`),

  getTeamById: (
    competitionId: number | string,
    teamId: number | string
  ): Promise<ApiResponse<CompetitionTeamDetail>> =>
    axiosClient.get(`/competitions/${competitionId}/teams/${teamId}`),

  createTeam: (
    competitionId: number | string,
    data: { teamName: string }
  ): Promise<ApiResponse<CompetitionTeam>> =>
    axiosClient.post(`/competitions/${competitionId}/teams`, data),

  deleteTeam: (
    competitionId: number | string,
    teamId: number | string
  ): Promise<ApiResponse<void>> =>
    axiosClient.delete(`/competitions/${competitionId}/teams/${teamId}`),

  withdrawTeam: (
    competitionId: number | string,
    teamId: number | string
  ): Promise<ApiResponse<object>> =>
    axiosClient.post(`/competitions/${competitionId}/teams/${teamId}/withdraw`),

  leaveTeam: (
    competitionId: number | string,
    teamId: number | string
  ): Promise<ApiResponse<object>> =>
    axiosClient.delete(`/competitions/${competitionId}/teams/${teamId}/members/me`),

  removeTeamMember: (
    competitionId: number | string,
    teamId: number | string,
    userId: number | string
  ): Promise<ApiResponse<object>> =>
    axiosClient.delete(`/competitions/${competitionId}/teams/${teamId}/members/${userId}`),

  // ── Team Invitations (Captain -> User) ───────────────────────
  /** Learners the captain may invite, by name or id (at most 10). */
  getInvitationCandidates: (
    competitionId: number | string,
    teamId: number | string,
    q: string
  ): Promise<ApiResponse<InvitationCandidate[]>> =>
    axiosClient.get(`/competitions/${competitionId}/teams/${teamId}/invitation-candidates`, { params: { q } }),

  /** The team's invitation still waiting for an answer, or null (a team has at most one). */
  getPendingInvitation: (
    competitionId: number | string,
    teamId: number | string
  ): Promise<ApiResponse<PendingTeamInvitation | null>> =>
    axiosClient.get(`/competitions/${competitionId}/teams/${teamId}/invitations/pending`),

  /** The captain takes back the pending invitation, so another learner can be invited. */
  cancelTeamInvitation: (
    competitionId: number | string,
    teamId: number | string,
    requestId: number | string
  ): Promise<ApiResponse<object>> =>
    axiosClient.post(`/competitions/${competitionId}/teams/${teamId}/invitations/${requestId}/cancel`),

  sendTeamInvitation: (
    competitionId: number | string,
    teamId: number | string,
    /** The invited learner's public ID ("47th5"). */
    data: { userCode: string }
  ): Promise<ApiResponse<CompetitionTeamRequest>> =>
    axiosClient.post(`/competitions/${competitionId}/teams/${teamId}/invitations`, data),

  getMyInvitations: (
    competitionId: number | string
  ): Promise<ApiResponse<CompetitionTeamRequest[]>> =>
    axiosClient.get(`/competitions/${competitionId}/teams/invitations/me`),

  acceptInvitation: (
    competitionId: number | string,
    invitationId: number | string
  ): Promise<ApiResponse<object>> =>
    axiosClient.post(
      `/competitions/${competitionId}/teams/invitations/${invitationId}/accept`
    ),

  rejectInvitation: (
    competitionId: number | string,
    invitationId: number | string,
    reason?: string
  ): Promise<ApiResponse<object>> =>
    axiosClient.post(
      `/competitions/${competitionId}/teams/invitations/${invitationId}/reject`,
      { reason }
    ),

  // ── Team registration (captain → organizer) ──────────────────
  /** The captain sends the team's registration (a full team: captain + 1 teammate): Forming/Rejected → Pending. */
  submitTeam: (competitionId: number | string, teamId: number | string): Promise<ApiResponse<CompetitionTeam>> =>
    axiosClient.post(`/competitions/${competitionId}/teams/${teamId}/submit`),

  /** The organizer removes a team from the competition (Forming, Pending, Active or Rejected → Removed). */
  removeTeam: (competitionId: number | string, teamId: number | string): Promise<ApiResponse<CompetitionTeam>> =>
    axiosClient.put(`/competitions/${competitionId}/teams/${teamId}/remove`),

  /** The organizer accepts a pending team: Pending → Active. */
  approveTeam: (competitionId: number | string, teamId: number | string): Promise<ApiResponse<CompetitionTeam>> =>
    axiosClient.put(`/competitions/${competitionId}/teams/${teamId}/approve`),

  /** The organizer turns a pending team down: Pending → Rejected (the captain may change the teammate and resend). */
  rejectTeam: (competitionId: number | string, teamId: number | string): Promise<ApiResponse<CompetitionTeam>> =>
    axiosClient.put(`/competitions/${competitionId}/teams/${teamId}/reject`),

  // ── Judges ───────────────────────────────────────────────────
  getJudges: (
    competitionId: number | string
  ): Promise<ApiResponse<CompetitionJudge[]>> =>
    axiosClient.get(`/competitions/${competitionId}/judges`),

  addJudge: (
    competitionId: number | string,
    /** Typed by a person: the public ID ("47th5") or an email, never the numeric userId. */
    data: { userCode: string } | { email: string }
  ): Promise<ApiResponse<CompetitionJudge | object>> =>
    axiosClient.post(`/competitions/${competitionId}/judges`, data),

  // ── Tournament Bracket & Matches ──────────────────────────────
  /**
   * POST /api/competitions/{competitionId}/bracket [Authorized - Creator]
   * Generates single-elimination tournament bracket for the competition.
   */
  generateBracket: (
    competitionId: number | string,
    /** Manual seating; without it the server draws. */
    data?: { seats: ({ teamId: number } | { userId: number } | null)[] }
  ): Promise<ApiResponse<TournamentBracketResponse>> =>
    data
      ? axiosClient.post(`/competitions/${competitionId}/bracket`, data)
      : axiosClient.post(`/competitions/${competitionId}/bracket`),

  /** DELETE /api/competitions/{id}/bracket: undo the draw (409 once a match has started). */
  deleteBracket: (competitionId: number | string): Promise<ApiResponse<object>> =>
    axiosClient.delete(`/competitions/${competitionId}/bracket`),

  /**
   * GET /api/competitions/{competitionId}/bracket
   * Retrieves tournament bracket rounds, matches, and champion if determined.
   */
  getBracket: (
    competitionId: number | string,
    preview = false
  ): Promise<ApiResponse<Bracket>> =>
    axiosClient.get(`/competitions/${competitionId}/bracket`, { params: preview ? { preview: true } : undefined }),

  /**
   * PUT /api/competitions/{competitionId}/matches/{matchId}/judge [Authorized - Creator]
   * Assigns a judge to a scheduled/ready match.
   */
  assignMatchJudge: (
    competitionId: number | string,
    matchId: number | string,
    data: AssignMatchJudgeRequest
  ): Promise<ApiResponse<object>> =>
    axiosClient.put(
      `/competitions/${competitionId}/matches/${matchId}/judge`,
      data
    ),

  /**
   * POST /api/Competitions/matches/{matchId}/prepare-debate [Authorized - Creator / Assigned Judge]
   * Prepares debate session for a ready match using active topic from catalog.
   */
  prepareDebate: (
    matchId: number | string,
    data: PrepareDebateRequest
  ): Promise<ApiResponse<PrepareDebateResponse>> =>
    axiosClient.post(`/competitions/matches/${matchId}/prepare-debate`, data),

  /**
   * GET /api/competitions/{competitionId}/matches/{matchId}/review [Authorized - Creator / Assigned Judge]
   * Retrieves review dossier for a completed debate match including criteria and AI suggestions.
   */
  getMatchReview: (
    competitionId: number | string,
    matchId: number | string
  ): Promise<ApiResponse<MatchReviewResponse>> =>
    axiosClient.get(
      `/competitions/${competitionId}/matches/${matchId}/review`
    ),

  /** GET the published result of a match, for players (409 until the organizer confirms it). */
  getMatchResult: (competitionId: number | string, matchId: number | string): Promise<ApiResponse<MatchResult>> =>
    axiosClient.get(`/competitions/${competitionId}/matches/${matchId}/result`),

  /**
   * GET /api/competitions/{competitionId}/matches/{matchId}
   * Retrieves detailed match information including participants, judge, topic, and status.
   */
  getMatchDetail: (
    competitionId: number | string,
    matchId: number | string
  ): Promise<ApiResponse<MatchDetailResponse>> =>
    axiosClient.get(`/competitions/${competitionId}/matches/${matchId}`),

  /**
   * GET /api/competitions/{competitionId}/sessions
   * Retrieves all debate sessions created for matches in the competition.
   */
  getCompetitionSessions: (
    competitionId: number | string
  ): Promise<ApiResponse<unknown[]>> =>
    axiosClient.get(`/competitions/${competitionId}/sessions`),

  /**
   * POST /api/competitions/{competitionId}/matches/{matchId}/finalize [Authorized - Assigned Judge]
   * Submits official judge scoring and finalizes match result.
   */
  finalizeMatch: (
    competitionId: number | string,
    matchId: number | string,
    data: FinalizeMatchRequest
  ): Promise<ApiResponse<object>> =>
    axiosClient.post(
      `/competitions/${competitionId}/matches/${matchId}/finalize`,
      data
    ),
};

export default competitionApi;
