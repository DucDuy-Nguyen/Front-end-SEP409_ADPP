import type { CompetitionDetail } from "./competition.types";

/** A new competition must be approved by an admin before registration can open. */
export type CompetitionApprovalStatus = "NotSubmitted" | "Pending" | "Approved" | "Rejected";

export interface CompetitionDocumentDto {
  documentId: number;
  documentType: string;
  documentTypeLabel: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  note: string | null;
  /** UTC ISO */
  uploadedAt: string;
  /** An API path (needs the JWT: download it through axios, never with a plain link) */
  downloadUrl: string;
  recipientUserId?: number | null;
  recipientName?: string | null;
  achievement?: string | null;
  achievementLabel?: string | null;
  isPublished?: boolean;
  publishedAt?: string | null;
  competitionId?: number | null;
  competitionTitle?: string | null;
  organizerName?: string | null;
  organizerLogoUrl?: string | null;
}

export interface CompetitionDocumentTypeOption {
  code: string;
  label: string;
  required: boolean;
}

/** GET /api/competitions/{id}/review (and the "review" part of the admin detail). */
export interface CompetitionReviewResponse {
  competitionId: number;
  approvalStatus: CompetitionApprovalStatus;
  submittedAt: string | null;
  /** UTC ISO; weekends and holidays are already left out by the Backend */
  expectedReviewBy: string | null;
  isOverdue: boolean;
  /** The expected review date is after the planned registration start */
  mayDelayRegistration: boolean;
  expectedWorkingDays: number;
  requestNote: string | null;
  reviewedAt: string | null;
  reviewedByName: string | null;
  /** The approval note, or the reason of the rejection */
  reviewNote: string | null;
  canEdit: boolean;
  canSubmit: boolean;
  missingDocumentTypes: string[];
  documents: CompetitionDocumentDto[];
  documentTypes: CompetitionDocumentTypeOption[];
  maxDocumentBytes: number;
  maxDocuments: number;
}

export type AdminReviewStatusFilter = "Pending" | "Approved" | "Rejected" | "NotSubmitted" | "All";

export interface AdminCompetitionReviewItem {
  competitionId: number;
  title: string;
  competitionType: string;
  status: string;
  approvalStatus: CompetitionApprovalStatus;
  organizerId: number;
  organizerName: string;
  organizerEmail: string;
  submittedAt: string | null;
  expectedReviewBy: string | null;
  isOverdue: boolean;
  registrationStart: string | null;
  startDate: string | null;
  documentCount: number;
  reviewedAt: string | null;
  /** Cover image: a relative "/api/competitions/{id}/image?v=…" (use resolveImageUrl), null when none. */
  imageUrl?: string | null;
}

export interface AdminCompetitionReviewList {
  items: AdminCompetitionReviewItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  pendingCount: number;
  overdueCount: number;
}

export interface AdminReviewOrganizer {
  userId?: number;
  fullName?: string | null;
  name?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
}

/** GET /api/admin/competition-reviews/{id}: the competition, its organizer and the review. */
export interface AdminCompetitionReviewDetail {
  competition: CompetitionDetail & { allowSpectators?: boolean; audienceEnabled?: boolean; maxSpectators?: number | null };
  organizer: AdminReviewOrganizer | null;
  review: CompetitionReviewResponse;
}
