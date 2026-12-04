export type CompetitionScale = "SMALL" | "MEDIUM" | "LARGE";

export interface ScaleDisplayMeta {
  short: string;
  right: string;
  competition: string;
  capacityText: string;
}

export const COMPETITION_SCALE_META: Record<CompetitionScale, ScaleDisplayMeta> = {
  SMALL: {
    short: "Nhỏ",
    right: "quyền giải nhỏ",
    competition: "giải quy mô nhỏ",
    capacityText: "tối đa 8 cá nhân hoặc 4 đội",
  },
  MEDIUM: {
    short: "Trung bình",
    right: "quyền giải trung bình",
    competition: "giải quy mô trung bình",
    capacityText: "tối đa 16 cá nhân hoặc 8 đội",
  },
  LARGE: {
    short: "Lớn",
    right: "quyền giải lớn",
    competition: "giải quy mô lớn",
    capacityText: "tối đa 32 cá nhân hoặc 16 đội",
  },
};

export function normalizeCompetitionScale(scale?: string | null): CompetitionScale | null {
  const upper = scale?.trim().toUpperCase();
  if (upper === "SMALL" || upper === "MEDIUM" || upper === "LARGE") {
    return upper;
  }
  return null;
}

export function getScaleShortLabel(scale?: string | null): string {
  const normalized = normalizeCompetitionScale(scale);
  return normalized ? COMPETITION_SCALE_META[normalized].short : scale || "";
}

export function getScaleRightLabel(scale?: string | null): string {
  const normalized = normalizeCompetitionScale(scale);
  return normalized ? COMPETITION_SCALE_META[normalized].right : "quyền tổ chức";
}

export function getScaleCompetitionLabel(scale?: string | null): string {
  const normalized = normalizeCompetitionScale(scale);
  return normalized ? COMPETITION_SCALE_META[normalized].competition : "giải đấu";
}

export function getRequiredScaleFromParticipants(participantCount: number): CompetitionScale {
  if (participantCount <= 8) return "SMALL";
  if (participantCount <= 16) return "MEDIUM";
  return "LARGE";
}

export function getEligibleScalesInPriorityOrder(requiredScale: CompetitionScale): CompetitionScale[] {
  switch (requiredScale) {
    case "SMALL":
      return ["SMALL", "MEDIUM", "LARGE"];
    case "MEDIUM":
      return ["MEDIUM", "LARGE"];
    case "LARGE":
      return ["LARGE"];
  }
}

export interface OrganizerEntitlementEvaluation {
  requiredScale: CompetitionScale;
  ownedByScale: Record<CompetitionScale, number>;
  exactScaleRemaining: number;
  eligibleScales: CompetitionScale[];
  eligibleRemaining: number;
  selectedEntitlementType: CompetitionScale | null;
  selectedEntitlementRemaining: number;
  expectedRemainingAfterCreation: number;
  hasEnoughRights: boolean;
  isUsingHigherTierRight: boolean;
}

/**
 * Computes exact owned rights vs eligible hierarchy rights without mixing the two concepts.
 */
export function evaluateOrganizerEntitlements(
  remainingByScale: Record<string, number> | null | undefined,
  requiredScale: CompetitionScale
): OrganizerEntitlementEvaluation | null {
  if (!remainingByScale) {
    return null;
  }

  const ownedByScale: Record<CompetitionScale, number> = {
    SMALL: Math.max(0, Number(remainingByScale.SMALL ?? 0)),
    MEDIUM: Math.max(0, Number(remainingByScale.MEDIUM ?? 0)),
    LARGE: Math.max(0, Number(remainingByScale.LARGE ?? 0)),
  };

  const eligibleScales = getEligibleScalesInPriorityOrder(requiredScale);
  const exactScaleRemaining = ownedByScale[requiredScale];
  const eligibleRemaining = eligibleScales.reduce((sum, s) => sum + ownedByScale[s], 0);
  const selectedEntitlementType = eligibleScales.find((s) => ownedByScale[s] > 0) ?? null;
  const selectedEntitlementRemaining = selectedEntitlementType ? ownedByScale[selectedEntitlementType] : 0;
  const expectedRemainingAfterCreation =
    selectedEntitlementType !== null ? Math.max(0, selectedEntitlementRemaining - 1) : 0;

  return {
    requiredScale,
    ownedByScale,
    exactScaleRemaining,
    eligibleScales,
    eligibleRemaining,
    selectedEntitlementType,
    selectedEntitlementRemaining,
    expectedRemainingAfterCreation,
    hasEnoughRights: eligibleRemaining > 0 && selectedEntitlementType !== null,
    isUsingHigherTierRight: selectedEntitlementType !== null && selectedEntitlementType !== requiredScale,
  };
}
