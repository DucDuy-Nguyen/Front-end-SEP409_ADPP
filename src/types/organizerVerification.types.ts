export type OrganizerVerificationStatus =
  | "None"
  | "Unverified"
  | "Pending"
  | "NeedRevision"
  | "Verified"
  | "Rejected"
  | "Revoked";

export type VerificationOrgGroup = "Individual" | "Club" | "School" | "Enterprise";

export interface OrganizerVerificationDocumentDto {
  documentId: number;
  docType: string;
  docLabel: string;
  fileName: string;
  contentType: string;
  fileSizeBytes: number;
  uploadedAt: string;
}

export interface OrganizerVerificationRequestDto {
  requestId: number;
  userId: number;
  userFullName?: string | null;
  userEmail?: string | null;
  organizationType: VerificationOrgGroup | string;
  organizationName?: string | null;
  representativeName: string;
  representativeRole?: string | null;
  contactPhone: string;
  organizationTaxOrCode?: string | null;
  officialLinkUrl?: string | null;
  requestJudgingAuthority: boolean;
  judgingExperienceSummary?: string | null;
  legalDeclarationAcceptedAt: string;
  codeOfConductAcceptedAt?: string | null;
  status: "Pending" | "Approved" | "NeedRevision" | "Rejected" | string;
  approvedJudgingAuthority: boolean;
  submittedAt: string;
  reviewedBy?: number | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  documents: OrganizerVerificationDocumentDto[];
}

export interface MyOrganizerVerificationOverviewResponse {
  verificationStatus: OrganizerVerificationStatus | string;
  verifiedAt?: string | null;
  canJudgeMatches: boolean;
  currentOrganizationType?: string | null;
  currentOrganizationName?: string | null;
  currentPhoneNumber?: string | null;
  isEmailVerified: boolean;
  latestRequest?: OrganizerVerificationRequestDto | null;
  history: OrganizerVerificationRequestDto[];
}

export interface AdminOrganizerVerificationListResponse {
  items: OrganizerVerificationRequestDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  pendingCount: number;
  needRevisionCount: number;
  approvedCount: number;
  rejectedCount: number;
}

