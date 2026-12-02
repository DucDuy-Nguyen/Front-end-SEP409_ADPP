export type TermsType = "participant" | "organizer";

/** GET /api/terms/participant or /organizer (public). `content` is Markdown. */
export interface TermsDocument {
  type: TermsType | string;
  version: string;
  effectiveDate: string;
  title: string;
  content: string;
}

export interface TermsAcceptance {
  currentVersion: string;
  acceptedVersion: string | null;
  acceptedAt: string | null;
  needsAcceptance: boolean;
}

/** GET /api/terms/me */
export interface TermsMe {
  participant: TermsAcceptance;
  organizer: TermsAcceptance;
}

/** Codes the Backend sends in `code` of a 409 */
export const TERMS_CODES = {
  versionOutdated: "TERMS_VERSION_OUTDATED",
  organizerRequired: "ORGANIZER_TERMS_REQUIRED",
  participantRequired: "PARTICIPANT_TERMS_REQUIRED",
} as const;

export const errorCode = (err: unknown): string | undefined => (err as { code?: string } | null)?.code;
