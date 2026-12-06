export type CompetitionLifecycleStatus =
  | "Draft"
  | "OpenRegistration"
  | "RegistrationClosed"
  | "Ongoing"
  | "Completed"
  | "Cancelled";

export type CompetitionType = "INDIVIDUAL" | "TEAM";

export type RegistrationStatus = "Pending" | "Approved" | "Rejected" | "Cancelled";
/**
 * Forming: the captain is building the team (invites a teammate) · Pending: registration sent, the organizer decides ·
 * Active: approved, plays · Rejected: turned down (change the teammate, send again) · Withdrawn: left the competition.
 */
export type TeamStatus = "Forming" | "Pending" | "Active" | "Rejected" | "Withdrawn";
export type TeamRequestType = "Invitation" | "JoinRequest";
export type TeamRequestStatus = "Pending" | "Accepted" | "Rejected" | "Cancelled";

export interface CompetitionListItem {
  competitionId: number;
  title: string;
  competitionType: CompetitionType;
  registrationStart: string;
  registrationEnd: string;
  startDate: string;
  status: CompetitionLifecycleStatus | string;
  isPublic: boolean;
  description?: string;
  createdAt?: string;
  registrationDeadline?: string;
  registeredCount?: number;
  maxParticipants?: number;
  format?: string;
  /** Real start/end (UTC ISO); startDate/endDate are only planned. */
  startedAt?: string | null;
  completedAt?: string | null;
  /** Cover image: a relative "/api/competitions/{id}/image?v=…" (use resolveImageUrl), null when none. */
  imageUrl?: string | null;
  scale?: string | null;
  consumedEntitlementType?: string | null;
  consumedUses?: number | null;
  remainingUses?: number | null;
}

export interface CompetitionDetail {
  competitionId: number;
  title: string;
  description?: string | null;
  createdBy: number;
  createdByName?: string;
  competitionType: CompetitionType;
  formatId?: number | null;
  formatName?: string | null;
  maxParticipants?: number | null;
  registrationStart: string;
  registrationEnd: string;
  startDate: string;
  endDate?: string | null;
  status: CompetitionLifecycleStatus | string;
  isPublic: boolean;
  createdAt: string;
  updatedAt?: string | null;
  championUserId?: number | null;
  championTeamId?: number | null;
  championName?: string | null;
  /** Real start/end (UTC ISO); startDate/endDate are only planned. */
  startedAt?: string | null;
  completedAt?: string | null;
  /** A side not here this many minutes after the match time forfeits. */
  forfeitAfterMinutes?: number | null;
  /** Older competitions are all "Approved". */
  approvalStatus?: "NotSubmitted" | "Pending" | "Approved" | "Rejected";
  /** UTC ISO; null when nothing is waiting for review */
  expectedReviewBy?: string | null;
  /** Gone from the main page (the organizer still runs it) */
  isHidden?: boolean;
  /** Hidden and frozen by an admin until unblocked */
  isBlocked?: boolean;
  /** Only for the owner, the judges and admins; null for everyone else */
  blockReason?: string | null;
  /** Default preparation of every match, in seconds (60–900). */
  matchPrepSeconds?: number | null;
  /** Default time of each turn, in seconds (60–600). */
  matchTurnSeconds?: number | null;
  /** Preparation before each turn (between turns and at a new round), in seconds (0–300; 0 = speak at once). */
  matchTurnPrepSeconds?: number | null;
  /** Cover image: a relative "/api/competitions/{id}/image?v=…" (use resolveImageUrl), null when none. */
  imageUrl?: string | null;
  scale?: string | null;
  consumedEntitlementType?: string | null;
  consumedUses?: number | null;
  remainingUses?: number | null;
}

export interface CreateCompetitionDto {
  title: string;
  description?: string;
  competitionType: CompetitionType;
  /** No formatId: the Backend picks the format from competitionType (TEAM → "2 vs 2", INDIVIDUAL → "1 vs 1"). */
  maxParticipants?: number | null;
  registrationStart: string;
  registrationEnd: string;
  startDate: string;
  endDate?: string | null;
  isPublic?: boolean;
  forfeitAfterMinutes?: number;
  /** Default preparation of a match, in seconds (60–900; BE default 300). */
  matchPrepSeconds?: number;
  /** Default time of each turn, in seconds (60–600; BE default 180). */
  matchTurnSeconds?: number;
  /** Preparation before each turn, in seconds (0–300; BE default 60). */
  matchTurnPrepSeconds?: number;
}

export interface PatchCompetitionDto {
  title?: string;
  description?: string;
  maxParticipants?: number | null;
  registrationStart?: string;
  registrationEnd?: string;
  startDate?: string;
  endDate?: string | null;
  isPublic?: boolean;
  forfeitAfterMinutes?: number;
  matchPrepSeconds?: number;
  matchTurnSeconds?: number;
  matchTurnPrepSeconds?: number;
}

export interface CompetitionQueryFilter {
  /** current (default for learners): upcoming or ongoing · past: completed or cancelled · all. */
  scope?: "current" | "past" | "all";
  status?: string;
  competitionType?: string;
  isPublic?: boolean;
  keyword?: string;
}

export interface CompetitionRegistration {
  registrationId: number;
  competitionId: number;
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  userName: string;
  userEmail: string;
  status: RegistrationStatus | string;
  note?: string | null;
  registeredAt: string;
  reviewedBy?: number | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
}

export interface CompetitionTeam {
  teamId: number;
  competitionId: number;
  teamName: string;
  captainUserId: number;
  captainUserCode?: string | null;
  status: TeamStatus | string;
  createdAt: string;
}

export interface CompetitionTeamMember {
  teamMemberId: number;
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  joinedAt: string;
}

export interface CompetitionTeamDetail extends CompetitionTeam {
  captainName: string;
  members: CompetitionTeamMember[];
}

/** GET .../teams/{teamId}/invitation-candidates: someone the captain may invite. */
export interface InvitationCandidate {
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  fullName: string;
  avatarUrl?: string | null;
  /** Already invited (a request is waiting for an answer): cannot be invited again. */
  hasPendingRequest: boolean;
  /** False while the team has a pending invitation (to anyone): cancel it to invite someone else. */
  canInvite?: boolean;
}

/** GET .../teams/{teamId}/invitations/pending: the one invitation of the team still waiting for an answer. */
export interface PendingTeamInvitation {
  requestId: number;
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  userName: string;
  avatarUrl?: string | null;
  /** When it was sent. */
  createdAt?: string | null;
}

export interface CompetitionTeamRequest {
  requestId: number;
  teamId: number;
  teamName: string;
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  userName: string;
  createdByUserId: number;
  createdByName: string;
  requestType: TeamRequestType | string;
  status: TeamRequestStatus | string;
  note?: string | null;
  createdAt: string;
  respondedAt?: string | null;
  respondedByUserId?: number | null;
  respondedByName?: string | null;
}

export interface CompetitionJudge {
  competitionJudgeId: number;
  competitionId: number;
  userId: number;
  /** Public 5-character user ID (e.g. "47th5"): the only ID shown to people. */
  userCode?: string | null;
  fullName: string;
  email: string;
  assignedAt: string;
}

// Backward compatibility alias
export type Competition = CompetitionDetail;

export interface CompetitionMatchJudge {
  userId?: number;
  fullName: string;
  isCurrentUser?: boolean;
}

export interface CompetitionMatchDetail {
  matchId?: number;
  competitionId?: number;
  matchCode?: string;
  roundStage?: string;
  judges?: CompetitionMatchJudge[];
}

// ── Tournament Bracket & Matches ──────────────────────────────
export type MatchStatus =
  | "Scheduled"
  | "Ready"
  | "Ongoing"
  | "Evaluating"
  | "Completed"
  | "Bye"
  | string;

export interface MatchParticipant {
  matchParticipantId: number;
  matchId: number;
  userId?: number | null;
  userName?: string | null;
  teamId?: number | null;
  teamName?: string | null;
  side: "PRO" | "CON" | string;
  finalScore?: number | null;
  isWinner?: boolean;
}

export interface TournamentMatch {
  matchId: number;
  competitionId?: number;
  roundId?: number;
  roundNumber?: number;
  roundName?: string;
  matchNumber?: number;
  bracketPosition?: number;
  debateSessionId?: number | null;
  assignedJudgeUserId?: number | null;
  assignedJudgeName?: string | null;
  nextMatchId?: number | null;
  status: MatchStatus;
  scheduledAt?: string | null;
  proUserId?: number | null;
  proTeamId?: number | null;
  conUserId?: number | null;
  conTeamId?: number | null;
  winnerUserId?: number | null;
  winnerTeamId?: number | null;
  winnerMatchParticipantId?: number | null;
  winnerName?: string | null;
  proParticipant?: MatchParticipant | null;
  conParticipant?: MatchParticipant | null;
  proParticipantName?: string | null;
  conParticipantName?: string | null;
  participants?: MatchParticipant[];
}

/** Bounds of a match's own times (seconds), as the BE checks them. */
export const MATCH_PREP_RANGE = { min: 60, max: 900 } as const;
export const MATCH_TURN_RANGE = { min: 60, max: 600 } as const;

/** PUT /api/competitions/{id}/matches/{matchId}/timing (null = the competition default). It replaces all three: always send them. */
export interface MatchTimingRequest {
  prepSeconds: number | null;
  turnSeconds: number | null;
  turnPrepSeconds: number | null;
}

/** The times of one match: its own (null = default) and the ones that apply. */
export interface MatchTimingResponse {
  matchId: number;
  prepSeconds: number | null;
  turnSeconds: number | null;
  effectivePrepSeconds: number;
  effectiveTurnSeconds: number;
  /** The match's own preparation before each turn (null = competition default). */
  turnPrepSeconds?: number | null;
  effectiveTurnPrepSeconds?: number;
  /** The topic is revealed: the times cannot change any more. */
  locked: boolean;
}

/** GET /api/competitions/{id}/matches/{matchId} */
export interface MatchDetailResponse extends TournamentMatch {
  /** True while the topic is not revealed (topic is then null). */
  isTopicHidden?: boolean;
  topic?: unknown;
  timing?: MatchTimingResponse | null;
}

export interface TournamentRound {
  roundId?: number;
  roundNumber: number;
  roundName: string;
  matches: TournamentMatch[];
}

export interface TournamentBracketResponse {
  competitionId: number;
  rounds: TournamentRound[];
  championUserId?: number | null;
  championTeamId?: number | null;
  championName?: string | null;
}

export interface AssignMatchJudgeRequest {
  judgeUserId: number;
}

export interface PrepareDebateRequest {
  topicId: number;
}

export interface PrepareDebateResponse {
  sessionId: number;
  debateSessionId?: number;
}

export interface DebateCriteria {
  criteriaId: number;
  name: string;
  description?: string;
  maxScore: number;
  weight: number;
}

export interface MatchReviewParticipant {
  matchParticipantId: number;
  side: "PRO" | "CON" | string;
  userId?: number | null;
  userName?: string | null;
  teamId?: number | null;
  teamName?: string | null;
  displayName?: string | null;
  currentScore?: number | null;
}

export interface AiJudgementSuggestion {
  summary?: string;
  recommendedWinnerSide?: string;
  winnerSuggestion?: string;
  confidenceScore?: number;
  feedback?: string;
  [key: string]: unknown;
}

export interface MatchReviewResponse {
  matchId: number;
  competitionId?: number;
  status?: string;
  assignedJudgeUserId?: number | null;
  debateSessionId?: number | null;
  aiSuggestedWinnerSide?: string | null;
  aiScorePro?: number | null;
  aiScoreCon?: number | null;
  participants: MatchReviewParticipant[];
  criteria: DebateCriteria[];
  aiJudgement?: AiJudgementSuggestion | null;
  [key: string]: unknown;
}

export interface JudgeScoreItem {
  matchParticipantId: number;
  criteriaId: number;
  score: number;
  feedback?: string;
}

export interface FinalizeMatchRequest {
  scores: JudgeScoreItem[];
  winnerMatchParticipantId: number;
  decisionReason?: string;
}

// ── Check-in before a match ──────────────────────────────────
export interface MatchCheckIn {
  proReady: boolean;
  conReady: boolean;
  /** Check-in opens (UTC ISO). */
  opensAt?: string | null;
  /** After this a side that is not here forfeits (UTC ISO). */
  deadline?: string | null;
  /** The viewer may check in now. */
  canCheckIn?: boolean;
  /** The viewer already checked in. */
  myCheckedIn?: boolean;
  /** Everyone who pressed "ready" so far. */
  readyUserIds?: number[];
  /** 1v1 = 2, 2v2 = 4. */
  totalPlayers?: number;
}

/** POST .../check-in answer: who is ready so far. */
export interface MatchCheckInResponse {
  matchId?: number;
  proReady?: boolean;
  conReady?: boolean;
  readyUserIds?: number[];
  /** 1v1 = 2, 2v2 = 4. */
  totalPlayers?: number;
}

export type MatchDecisionType = "AI" | "ACCEPT" | "OVERRIDE" | "MANUAL_FINALIZE" | "FORFEIT" | string;

// ── My competitions (GET /api/me/competitions) ────────────────
export type MyMatchOutcome = "Won" | "Lost" | "Bye" | "Pending";

export interface MyMatch {
  matchId: number;
  roundNumber: number;
  roundName: string;
  side: "PRO" | "CON";
  opponentName?: string | null;
  status: MatchStatus;
  /** AI evaluation while Evaluating. */
  evaluationStatus?: string | null;
  outcome: MyMatchOutcome | string;
  myScore?: number | null;
  opponentScore?: number | null;
  debateSessionId?: number | null;
  completedAt?: string | null;
  /** Planned time of the match (UTC ISO). */
  scheduledAt?: string | null;
  checkIn?: MatchCheckIn | null;
  /** FORFEIT: won or lost because a side was absent. */
  decisionType?: MatchDecisionType | null;
  /** The official result is published (GET .../matches/{id}/result works). */
  hasResult?: boolean;
}

/** Pending/Active while taking part; the rest are history. */
export type MyCompetitionResult =
  | "Pending"
  | "Active"
  | "Champion"
  | "Eliminated"
  | "Completed"
  | "Rejected"
  | "Cancelled"
  | "Withdrawn";

export interface MyCompetition {
  competitionId: number;
  title: string;
  competitionType: CompetitionType;
  competitionStatus: CompetitionLifecycleStatus | string;
  registrationEnd: string;
  startDate: string;
  endDate?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  entryStatus: string;
  joinedAt: string;
  teamId?: number | null;
  teamName?: string | null;
  isCaptain: boolean;
  result: MyCompetitionResult | string;
  isHistory: boolean;
  matchesPlayed: number;
  wins: number;
  losses: number;
  reachedRound: number;
  totalRounds: number;
  currentMatch?: MyMatch | null;
  matches: MyMatch[];
  /** Cover image: a relative "/api/competitions/{id}/image?v=…" (use resolveImageUrl), null when none. */
  imageUrl?: string | null;
  scale?: string | null;
  consumedEntitlementType?: string | null;
  consumedUses?: number | null;
  remainingUses?: number | null;
}

export type MyCompetitionScope = "active" | "history";

// ── Bracket view (GET /api/competitions/{id}/bracket?preview=true) ──
export interface BracketEntrant {
  userId?: number | null;
  teamId?: number | null;
  displayName: string;
  avatarUrl?: string | null;
  seed?: number | null;
  /** TEAM: members[0] is the captain. */
  members: { userId: number; displayName: string }[];
}

export type BracketSlotKind = "Entrant" | "Bye" | "TBD" | "Draw";

export interface BracketSlot {
  kind: BracketSlotKind | string;
  seed?: number | null;
  entrant?: BracketEntrant | null;
  score?: number | null;
  isWinner: boolean;
}

export type BracketMatchStatus =
  | "Preview"
  | "Scheduled"
  | "Ready"
  | "Ongoing"
  | "Evaluating"
  | "Completed"
  | "Bye"
  | "Cancelled";

export interface BracketMatch {
  /** 0 in a preview. */
  matchId: number;
  bracketPosition: number;
  nextMatchId?: number | null;
  status: BracketMatchStatus | string;
  debateSessionId?: number | null;
  /** "Waiting" | "InProgress" | "Completed" … */
  debateSessionStatus?: string | null;
  assignedJudgeUserId?: number | null;
  /** Planned time of the match (UTC ISO). */
  scheduledAt?: string | null;
  checkIn?: MatchCheckIn | null;
  decisionType?: MatchDecisionType | null;
  /** AI evaluation while Evaluating: Pending | Processing | Completed | Failed | TimedOut. */
  evaluationStatus?: string | null;
  pro: BracketSlot;
  con: BracketSlot;
}

export interface BracketRound {
  roundNumber: number;
  roundName: string;
  status: string;
  matches: BracketMatch[];
}

export interface Bracket {
  competitionId: number;
  isPreview: boolean;
  competitionType: CompetitionType;
  competitionStatus: CompetitionLifecycleStatus | string;
  bracketSize: number;
  entrantCount: number;
  /** Empty when there is no bracket (and not a preview). */
  rounds: BracketRound[];
  entrants: BracketEntrant[];
  champion?: BracketEntrant | null;
  championUserId?: number | null;
  championTeamId?: number | null;
}

/** GET /api/debate/{sessionId}/competition-match (null when the session is not a competition match). */
export interface CompetitionMatchContext {
  competitionId: number;
  competitionTitle?: string | null;
  matchId: number;
  roundNumber?: number | null;
  roundName?: string | null;
  bracketPosition?: number | null;
  scheduledAt?: string | null;
  checkInOpensAt?: string | null;
  checkInDeadline?: string | null;
  /** My side as a player; null when I am not a player of this match. */
  mySide?: "PRO" | "CON" | null;
  /** Owner or judge of the competition. */
  isStaff?: boolean;
  /** I may press "Tôi đã sẵn sàng" now. */
  canReady?: boolean;
  /** I already pressed it. */
  myReady?: boolean;
  checkIn?: {
    proReady: boolean;
    conReady: boolean;
    /** Check-in opens (UTC ISO); same as checkInOpensAt. */
    opensAt?: string | null;
    /** After this a side that is not here forfeits (UTC ISO); same as checkInDeadline. */
    deadline?: string | null;
  } | null;
  /** Match status (check-in only while "Ready"). */
  status?: string | null;
  /** Competition status (check-in only while "Ongoing"). */
  competitionStatus?: string | null;
  proName?: string | null;
  conName?: string | null;
}

// ── Match result for players (GET /api/competitions/{id}/matches/{matchId}/result; 409 until published) ──
export type MatchScoreSource = "AI" | "JUDGE" | "NONE";
export type MatchResultStage = "opening" | "rebuttal" | "closing";

export interface MatchResultCriterion {
  criteriaId: number;
  name: string;
  maxScore: number;
  weight: number;
  criterionCode?: string | null;
}

export interface MatchResultCriterionTotal {
  criteriaId?: number;
  criterionCode?: string | null;
  name: string;
  score: number;
  maxScore: number;
  weight: number;
  weightedScore: number;
}

export interface MatchResultRoundCriterion {
  criteriaId?: number;
  criterionCode?: string | null;
  name: string;
  score: number;
  maxScore: number;
  feedback?: string | null;
}

export interface MatchResultRound {
  debateRoundId?: number | null;
  roundNumber: number;
  stage: MatchResultStage | string;
  weightedScore: number;
  criteria: MatchResultRoundCriterion[];
  aiRoundScore?: number | null;
  consistencyNote?: string | null;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
}

export interface MatchResultAnalysis {
  /** 0–10. */
  overallScore: number;
  stageBreakdown?: Record<string, number> | null;
  skippedStages?: string[];
  progressTrend?: string | null;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
}

export interface MatchResultSide {
  side: "PRO" | "CON";
  matchParticipantId?: number;
  userId?: number | null;
  teamId?: number | null;
  displayName?: string | null;
  members: { userId: number; displayName: string }[];
  finalScore?: number | null;
  isWinner: boolean;
  isMe: boolean;
  criteriaTotals: MatchResultCriterionTotal[];
  rounds: MatchResultRound[];
  aiAnalysis?: MatchResultAnalysis | null;
}

export interface MatchResult {
  matchId: number;
  competitionId?: number;
  roundNumber: number;
  roundName?: string | null;
  status?: string;
  decisionType?: "ACCEPT" | "OVERRIDE" | "MANUAL_FINALIZE" | "FORFEIT" | string | null;
  decisionReason?: string | null;
  completedAt?: string | null;
  winnerSide?: "PRO" | "CON" | null;
  scoreSource: MatchScoreSource | string;
  debateSessionId?: number | null;
  topic?: { title?: string | null } | null;
  criteria: MatchResultCriterion[];
  pro?: MatchResultSide | null;
  con?: MatchResultSide | null;
  aiSummary?: string | null;
  aiOverallFeedback?: string | null;
}

/** PUT / DELETE /api/competitions/{id}/image */
export interface CompetitionImageResult {
  competitionId: number;
  imageUrl: string | null;
  imageUpdatedAt?: string | null;
}

/** One AI scoring criterion of a competition and its share of the match score. */
export interface CriterionWeight {
  criteriaId: number;
  criterionCode: string;
  criteriaName: string;
  description?: string | null;
  maxScore: number;
  /** 0–100, at most 2 decimals; the criteria add up to exactly 100. */
  weightPercent: number;
}

/** GET/PUT/DELETE /competitions/{id}/criteria-weights. */
export interface CompetitionCriteriaWeights {
  competitionId: number;
  /** false: the system default is used. */
  isCustom: boolean;
  /** The creator, the competition not blocked and not Ongoing/Completed/Cancelled. */
  canEdit: boolean;
  criteria: CriterionWeight[];
}

export interface UpdateCriteriaWeightsRequest {
  criteria: { criteriaId: number; weightPercent: number }[];
}
