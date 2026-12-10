/** organizerVerificationStatus of an account created by a judge invitation: it only judges assigned matches. */
export const JUDGE_ONLY_STATUS = "JudgeOnly";

/** The account only judges: no competition creation, payments, knowledge base, verification or dashboard. */
export const isJudgeOnly = (user?: { organizerVerificationStatus?: string | null } | null): boolean =>
  String(user?.organizerVerificationStatus ?? "").toLowerCase() === JUDGE_ONLY_STATUS.toLowerCase();

/** Where a judge-only account lands in the organizer workspace. */
export const JUDGE_HOME = "/organizer/judging";
