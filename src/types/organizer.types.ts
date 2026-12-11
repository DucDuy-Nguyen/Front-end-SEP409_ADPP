import type { CompetitionLifecycleStatus, CompetitionType, MatchCheckIn } from "./competition.types";

/** My role in a competition: the owner, or a judge someone added. */
export type OrganizerRole = "Owner" | "Judge" | string;

/** GET /api/organizer/competitions */
export interface OrganizerCompetitionItem {
  competitionId: number;
  title: string;
  /** The spec calls it "type"; some responses use competitionType. */
  type?: CompetitionType | string;
  competitionType?: CompetitionType | string;
  status: CompetitionLifecycleStatus | string;
  myRole: OrganizerRole;
  pendingRegistrations?: number;
  participants?: number;
  maxParticipants?: number | null;
  judgeCount?: number;
  matchesAwaitingReview?: number;
  /** Planned times and the real ones (UTC ISO). */
  startDate?: string | null;
  endDate?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  approvalStatus?: "NotSubmitted" | "Pending" | "Approved" | "Rejected";
  expectedReviewBy?: string | null;
  /** Cover image: a relative "/api/competitions/{id}/image?v=…" (use resolveImageUrl), null when none. */
  imageUrl?: string | null;
}

/** GET /api/organizer/matches */
export interface OrganizerMatchItem {
  matchId: number;
  competitionId: number;
  competitionTitle?: string;
  roundName?: string;
  proName?: string | null;
  conName?: string | null;
  status: string;
  evaluationStatus?: string | null;
  /** FORFEIT when a side was declared absent. */
  decisionType?: string | null;
  assignedJudgeName?: string | null;
  /** null = no judge yet (the owner cannot finalize: a judge must be assigned first). */
  assignedJudgeUserId?: number | null;
  myRole?: OrganizerRole;
  canFinalize?: boolean;
  /** Planned time (UTC ISO). */
  scheduledAt?: string | null;
  debateSessionId?: number | null;
  debateSessionStatus?: string | null;
  /** The owner may start it now (Ready + session Waiting + both sides here). */
  canStart?: boolean;
  /** The room can be watched now (open "Quan sát" with debateSessionId). */
  canWatch?: boolean;
  checkIn?: MatchCheckIn | null;
  /** The judge may declare a forfeit. */
  canForfeit?: boolean;
  /** Once Completed (history of graded matches). */
  completedAt?: string | null;
  winnerSide?: "PRO" | "CON" | null;
  proScore?: number | null;
  conScore?: number | null;
}

export type ForfeitSide = "PRO" | "CON";

export interface OrganizerMatchFilter {
  competitionId?: number;
  status?: string;
}

/** GET /api/competitions/:id/candidates?purpose=participant|judge&keyword= */
export interface CompetitionCandidate {
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
}

export type CandidatePurpose = "participant" | "judge";

/** POST /api/competitions/:id/participants and /judges: by userId or by email. */
export interface AddCompetitionMemberRequest {
  userId?: number;
  /** Typed by the organizer: the public 5-character ID. */
  userCode?: string;
  email?: string;
  note?: string;
}

/** One row of POST /api/competitions/:id/judges/invite. fullName is only required for an email without an account. */
export interface JudgeInviteRow {
  email: string;
  fullName?: string;
}

export interface InviteJudgesRequest {
  judges: JudgeInviteRow[];
  /** Where the BE points the "set your password" link: window.location.origin. */
  frontendOrigin: string;
}

export type JudgeInviteOutcome = "AccountCreated" | "Added" | "AlreadyJudge" | "Failed";

export interface JudgeInviteResult {
  /** The Excel row this result is for (invite-excel only). */
  row?: number | null;
  email: string;
  outcome: JudgeInviteOutcome;
  message?: string | null;
  userId?: number | null;
  fullName?: string | null;
  setupLinkSent?: boolean;
}

export interface InviteJudgesResponse {
  results: JudgeInviteResult[];
}

/** A competition the judge was invited to, as the setup page lists it. */
export interface JudgeSetupCompetition {
  competitionId: number;
  title: string;
  status: string;
  startDate?: string | null;
  endDate?: string | null;
  organizerName?: string | null;
}

/** GET /api/judge-accounts/setup?token= (public). */
export interface JudgeSetupInfo {
  fullName: string;
  email: string;
  /** Sorted by start date by the BE. */
  competitions?: JudgeSetupCompetition[] | null;
}

/** POST /api/judge-accounts/setup (public). */
export interface JudgeSetupRequest {
  token: string;
  newPassword: string;
}

/** One AI rubric score (FLAT list from the BE): one round × one side × one criterion. */
export interface RoundRubricRow {
  roundId: number;
  roundNumber: number;
  stage: "opening" | "rebuttal" | "closing" | string;
  matchParticipantId: number;
  side: "PRO" | "CON";
  criteriaId: number;
  criterionCode: string;
  criteriaName: string;
  /** 1–5 */
  aiScore: number;
  aiFeedback?: string | null;
}

export type EvaluationStatus = "Pending" | "Processing" | "Completed" | "Failed" | "TimedOut" | string;

export interface ReviewParticipant {
  matchParticipantId: number;
  side: "PRO" | "CON" | string;
  userId?: number | null;
  teamId?: number | null;
  finalScore?: number | null;
  displayName?: string | null;
  teamName?: string | null;
  isWinner?: boolean | null;
}

export interface ReviewCriterion {
  criteriaId: number;
  name: string;
  maxScore: number;
  weight: number;
  criterionCode?: string | null;
}

/** GET /api/competitions/:id/matches/:mid/review */
export interface MatchReviewDossier {
  matchId: number;
  status?: string | null;
  assignedJudgeUserId?: number | null;
  debateSessionId?: number | null;
  aiSuggestedWinnerSide?: "PRO" | "CON" | string | null;
  aiScorePro?: number | null;
  aiScoreCon?: number | null;
  participants: ReviewParticipant[];
  criteria: ReviewCriterion[];
  evaluationStatus?: EvaluationStatus | null;
  evaluationError?: string | null;
  aiSummary?: string | null;
  aiOverallFeedback?: string | null;
  /** 0–1 */
  aiConfidenceScore?: number | null;
  roundRubrics?: RoundRubricRow[];
  decisionType?: string | null;
  decisionReason?: string | null;
  finalizedByUserId?: number | null;
  /** The totals "Đồng ý với AI" would finalize with (weighted, like the BE). */
  acceptScorePro?: number | null;
  acceptScoreCon?: number | null;
  /** Those totals are within closeScoreMargin of each other: ACCEPT would be refused. */
  acceptTooClose?: boolean;
  /** Totals this close (or equal) cannot be finalized; 0.5 today. */
  closeScoreMargin?: number;
}

export type FinalizeDecisionType = "ACCEPT" | "OVERRIDE" | "MANUAL_FINALIZE";

export interface FinalizeScore {
  roundId: number;
  matchParticipantId: number;
  criteriaId: number;
  score: number;
  feedback?: string;
}

export type FinalizeDecisionRequest =
  | { decisionType: "ACCEPT" }
  | {
      decisionType: "OVERRIDE" | "MANUAL_FINALIZE";
      decisionReason: string;
      /** Every round × side × criterion; the BE works out the winner from the weighted totals (≤ 0.5 apart answers 400 SCORES_TOO_CLOSE). */
      scores: FinalizeScore[];
    };

/** A player of one side in the sessions board. */
export interface MatchSessionPlayer {
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  fullName: string;
  avatarUrl?: string | null;
  /** In the room now. */
  online: boolean;
  /** Pressed "Tôi đã sẵn sàng". */
  ready: boolean;
  readyAt?: string | null;
}

/** One side (PRO or CON) of a match in the sessions board. */
export interface MatchSessionSide {
  side: "PRO" | "CON";
  displayName: string;
  teamId?: number | null;
  ready: boolean;
  online: boolean;
  /** The match is Completed and this side won. */
  isWinner?: boolean;
  /** Official total once Completed (null for a forfeit). */
  finalScore?: number | null;
  players: MatchSessionPlayer[];
}

/** GET /api/organizer/competitions/{id}/sessions → matches[] */
export interface MatchSession {
  matchId: number;
  evaluationStatus?: string | null;
  roundNumber: number;
  roundName: string;
  bracketPosition: number;
  status: string;
  scheduledAt?: string | null;
  checkInOpensAt?: string | null;
  checkInDeadline?: string | null;
  debateSessionId?: number | null;
  debateSessionStatus?: string | null;
  assignedJudgeUserId?: number | null;
  assignedJudgeName?: string | null;
  /** The assigned judge's public ID ("47th5"). */
  assignedJudgeUserCode?: string | null;
  decisionType?: string | null;
  pro?: MatchSessionSide | null;
  con?: MatchSessionSide | null;
  bothReady: boolean;
  bothOnline: boolean;
  canPrepare: boolean;
  canStart: boolean;
  canForfeit: boolean;
  canWatch: boolean;
}

/** GET /api/organizer/competitions/{id}/sessions */
export interface CompetitionSessionsBoard {
  competitionId: number;
  title: string;
  status: string;
  forfeitAfterMinutes?: number | null;
  myRole?: OrganizerRole | null;
  /** UTC ISO: the server clock when the answer was built. */
  serverTime?: string | null;
  matches: MatchSession[];
}

// ── "Quản lý đội" of a TEAM competition (GET /api/organizer/competitions/{id}/teams) ──
export type OrganizerTeamStatus = "Forming" | "Pending" | "Active" | "Rejected" | "Withdrawn" | "Removed";

/** One player of a team, as the organizer sees it. */
export interface OrganizerTeamPlayer {
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown. */
  userCode?: string | null;
  fullName: string;
  email?: string | null;
  avatarUrl?: string | null;
  /** False: the account is locked ("Tài khoản bị khoá"). */
  isActive?: boolean;
  isCaptain?: boolean;
}

export interface OrganizerTeam {
  teamId: number;
  teamName: string;
  status: OrganizerTeamStatus | string;
  captain?: OrganizerTeamPlayer | null;
  /** The teammate, or null while the captain has none. */
  member?: OrganizerTeamPlayer | null;
  /** Same players as a list (isCaptain marks the captain), when the Backend sends them this way. */
  members?: OrganizerTeamPlayer[] | null;
  /** Invited and not answered yet (no teammate). */
  invitedUser?: { userId?: number; fullName: string; userCode?: string | null } | null;
  createdAt?: string | null;
}

export interface OrganizerTeamsResponse {
  /** Teams the competition takes (maxParticipants); null = no limit. */
  capacity: number | null;
  approvedCount: number;
  /** Teams per status (Forming, Pending, Active, Rejected, Withdrawn, Removed). */
  counts: Partial<Record<OrganizerTeamStatus, number>>;
  /** May approve / reject pending teams (the competition's owner). */
  canReview: boolean;
  /** May remove a team from the competition. */
  canRemove: boolean;
  teams: OrganizerTeam[];
}
