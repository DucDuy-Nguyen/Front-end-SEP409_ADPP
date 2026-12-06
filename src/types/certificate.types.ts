import type { CompetitionDocumentDto } from "./competitionReview.types";

export type CertificateStatus = "Valid" | "Revoked";

export type CertificateAchievementCode =
  | "Champion"
  | "Runner-up"
  | "Third Place"
  | "Best Speaker"
  | "Participant";

export interface CertificateDto {
  id: number;
  certificateCode: string;
  userId: number;
  tournamentId: number;
  organizerId: number;
  teamId?: number | null;
  recipientName: string;
  tournamentName: string;
  organizerName: string;
  representativeName: string;
  representativeTitle: string;
  achievement: CertificateAchievementCode | string;
  achievementLabel: string;
  citation: string;
  organizerLogoUrl?: string | null;
  signatureUrl?: string | null;
  tournamentStartDate: string;
  tournamentEndDate: string;
  issuedAt: string;
  issuedBy: number;
  issuedByName?: string | null;
  status: CertificateStatus | string;
  revokedAt?: string | null;
  revokedBy?: number | null;
  revokedByName?: string | null;
  revocationReason?: string | null;
  createdAt: string;
  customAttachments?: CompetitionDocumentDto[];
}

export interface PublicCertificateVerificationDto {
  verificationStatus: "Valid" | "Revoked" | "NotFound";
  certificateCode?: string | null;
  recipientName?: string | null;
  tournamentName?: string | null;
  achievement?: string | null;
  achievementLabel?: string | null;
  tournamentStartDate?: string | null;
  tournamentEndDate?: string | null;
  issuedAt?: string | null;
  organizerName?: string | null;
  status?: string | null;
  revokedAt?: string | null;
  revocationReason?: string | null;
}

export interface EligibleCertificateRecipientDto {
  userId: number;
  teamId?: number | null;
  recipientName: string;
  teamName?: string | null;
  achievement: CertificateAchievementCode | string;
  achievementLabel: string;
  citation: string;
  alreadyIssued: boolean;
  existingCertificateId?: number | null;
  existingCertificateCode?: string | null;
  revokedCount: number;
}

export interface TournamentCertificatesOverviewDto {
  tournamentId: number;
  tournamentName: string;
  tournamentStatus: string;
  isCompleted: boolean;
  hasConfirmedResults: boolean;
  organizerName: string;
  representativeName: string;
  tournamentStartDate: string;
  tournamentEndDate: string;
  eligibleRecipients: EligibleCertificateRecipientDto[];
  issuedCertificates: CertificateDto[];
}

export interface IssueCertificateRequest {
  tournamentId: number;
  userId: number;
  achievement: string;
  organizerName?: string;
  representativeName?: string;
  representativeTitle?: string;
  organizerLogoUrl?: string;
  signatureUrl?: string;
}

export interface BatchIssueCertificatesRequest {
  tournamentId: number;
  items: { userId: number; achievement: string }[];
  organizerName?: string;
  representativeName?: string;
  representativeTitle?: string;
  organizerLogoUrl?: string;
  signatureUrl?: string;
}

export interface BatchIssueCertificatesResponse {
  issued: CertificateDto[];
  skippedCount: number;
  errors: string[];
}

export interface AdminCertificateListResponse {
  items: CertificateDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  validCount: number;
  revokedCount: number;
}

/** Normalized data used to render/export a certificate (either an issued snapshot or a pre-issuance preview). */
export interface CertificateRenderData {
  certificateCode: string;
  recipientName: string;
  tournamentName: string;
  organizerName: string;
  representativeName: string;
  representativeTitle: string;
  achievement: string;
  achievementLabel: string;
  citation: string;
  organizerLogoUrl?: string | null;
  signatureUrl?: string | null;
  tournamentStartDate: string;
  tournamentEndDate: string;
  issuedAt: string;
  status?: CertificateStatus | string;
  isPreview?: boolean;
}

