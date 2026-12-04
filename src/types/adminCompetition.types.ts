import type { AdminCompetitionReviewDetail, CompetitionApprovalStatus } from "./competitionReview.types";

/** What an admin may do with a competition: look, block, hide, and review. Never edit. */
export type AdminCompetitionVisibility = "all" | "visible" | "hidden" | "blocked";

export interface AdminCompetitionQuery {
  keyword?: string;
  status?: string;
  approvalStatus?: CompetitionApprovalStatus | string;
  competitionType?: "INDIVIDUAL" | "TEAM" | string;
  visibility?: AdminCompetitionVisibility;
  page?: number;
  /** 50 at most */
  pageSize?: number;
}

export interface AdminCompetitionListItem {
  competitionId: number;
  title: string;
  competitionType: "INDIVIDUAL" | "TEAM" | string;
  /** Draft, OpenRegistration, RegistrationClosed, Ongoing, Completed, Cancelled */
  status: string;
  approvalStatus: CompetitionApprovalStatus;
  expectedReviewBy: string | null;
  isPublic: boolean;
  isHidden: boolean;
  isBlocked: boolean;
  organizerId: number;
  organizerName: string;
  organizerEmail: string | null;
  registrationStart: string;
  registrationEnd: string;
  startDate: string;
  createdAt: string;
  participants: number;
  maxParticipants: number | null;
  /** Cover image: a relative "/api/competitions/{id}/image?v=…" (use resolveImageUrl), null when none. */
  imageUrl?: string | null;
}

export interface AdminCompetitionList {
  items: AdminCompetitionListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  hiddenCount: number;
  blockedCount: number;
  pendingReviewCount: number;
}

/** Hidden: gone from the main page. Blocked: hidden and frozen. */
export interface AdminCompetitionModeration {
  isHidden: boolean;
  hiddenAt: string | null;
  hiddenByName: string | null;
  hiddenReason: string | null;
  isBlocked: boolean;
  blockedAt: string | null;
  blockedByName: string | null;
  blockReason: string | null;
}

export interface AdminCompetitionRegistrationRow {
  userId: number;
  fullName: string;
  email: string | null;
  status: string;
  registeredAt: string;
}

export interface AdminCompetitionTeamRow {
  teamId: number;
  teamName: string;
  status: string;
  captainName: string;
  memberNames: string[];
}

export interface AdminCompetitionJudgeRow {
  userId: number;
  fullName: string;
  email: string | null;
}

/** GET /api/admin/competitions/{id}: to look at, nothing to edit. */
export interface AdminCompetitionDetail {
  competition: AdminCompetitionReviewDetail;
  moderation: AdminCompetitionModeration;
  registrations: AdminCompetitionRegistrationRow[];
  teams: AdminCompetitionTeamRow[];
  judges: AdminCompetitionJudgeRow[];
  roundCount: number;
  matchesByStatus: Record<string, number>;
}
