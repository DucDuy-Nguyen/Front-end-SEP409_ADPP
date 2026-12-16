/**
 * Safely format AI Hint response (which can be a string, raw markdown, or a structured CoachingResult object)
 * into a clean, human-readable string for rendering in the UI.
 * Prevents "Objects are not valid as a React child" errors.
 */
import { extractPriorityFocus } from "./priorityCoaching";
import { criterionLabel } from "./debateScoring";

export interface CoachingCriterionLike {
  name?: string;
  Name?: string;
  diagnosis?: string;
  Diagnosis?: string;
  methods?: string[];
  Methods?: string[];
  application?: string;
  Application?: string;
}

export interface IdeaDevelopmentLike {
  core_claim?: string;
  CoreClaim?: string;
  directions?: string[];
  Directions?: string[];
  evidence_to_look_for?: string[];
  EvidenceToLookFor?: string[];
}

export interface SuggestedEvidenceLike {
  fact_id?: string;
  FactId?: string;
  content?: string;
  Content?: string;
  citation?: string | null;
  Citation?: string | null;
}

export interface AiHintObjectLike {
  focus_criteria?: CoachingCriterionLike[];
  FocusCriteria?: CoachingCriterionLike[];
  idea_development?: IdeaDevelopmentLike;
  IdeaDevelopment?: IdeaDevelopmentLike;
  suggested_evidence?: SuggestedEvidenceLike[];
  SuggestedEvidence?: SuggestedEvidenceLike[];
  raw_model_output?: string;
  RawModelOutput?: string;
  message?: string;
  text?: string;
  [key: string]: unknown;
}

export interface SuggestedEvidenceItem {
  factId?: string;
  content: string;
  citation?: string;
}

export function extractSuggestedEvidence(hint: unknown): SuggestedEvidenceItem[] {
  if (!hint || typeof hint !== "object") return [];
  const h = hint as AiHintObjectLike;
  const ragEvidence = h.suggested_evidence || h.SuggestedEvidence;
  if (!Array.isArray(ragEvidence) || ragEvidence.length === 0) return [];
  return ragEvidence
    .filter((ev): ev is SuggestedEvidenceLike => Boolean(ev && typeof ev === "object" && (ev.content || ev.Content)))
    .map((ev) => ({
      factId: (ev.fact_id || ev.FactId || undefined)?.trim() || undefined,
      content: (ev.content || ev.Content || "").trim(),
      citation: (ev.citation || ev.Citation || "").trim() || undefined,
    }))
    .filter((ev) => ev.content.length > 0);
}

export function formatAiHintContent(hint: unknown, options?: { includeEvidence?: boolean }): string {
  const includeEvidence = options?.includeEvidence ?? true;
  if (hint === null || hint === undefined) {
    return "";
  }

  if (typeof hint === "string") {
    return hint.trim();
  }

  if (typeof hint === "object") {
    const h = hint as AiHintObjectLike;
    const sections: string[] = [];

    // 1. Process idea_development (core claim, directions, suggested evidence)
    const idea = h.idea_development || h.IdeaDevelopment;
    if (idea && typeof idea === "object") {
      const coreClaim = idea.core_claim || idea.CoreClaim;
      if (coreClaim) {
        sections.push(`💡 Luận điểm cốt lõi:\n${coreClaim}`);
      }

      const directions = idea.directions || idea.Directions;
      if (Array.isArray(directions) && directions.length > 0) {
        sections.push(`🎯 Hướng phát triển lập luận:\n` + directions.map((d) => `• ${d}`).join("\n"));
      }

      const evidence = idea.evidence_to_look_for || idea.EvidenceToLookFor;
      if (Array.isArray(evidence) && evidence.length > 0) {
        sections.push(`🔍 Bằng chứng / Ví dụ cần bổ sung:\n` + evidence.map((e) => `• ${e}`).join("\n"));
      }
    }

    // 2. Process focus_criteria (diagnosis, methods, concrete application)
    // The priority criterion (first entry, with priority_detail) is shown on its own, with its badge
    const allCriteria = h.focus_criteria || h.FocusCriteria;
    const criteria =
      Array.isArray(allCriteria) && extractPriorityFocus(h) ? allCriteria.slice(1) : allCriteria;
    if (Array.isArray(criteria) && criteria.length > 0) {
      const critBlocks = criteria
        .filter((c) => c && typeof c === "object")
        .map((c) => {
          const name = criterionLabel(c.name || c.Name) || "Tiêu chí";
          const diag = c.diagnosis || c.Diagnosis || "";
          const app = c.application || c.Application || "";
          const methods = (c.methods || c.Methods || []).filter(Boolean);

          const lines: string[] = [`📌 [${name}]: ${diag}`];
          if (methods.length > 0) {
            lines.push(`   - Phương pháp: ${methods.join(", ")}`);
          }
          if (app) {
            lines.push(`   - Áp dụng: ${app}`);
          }
          return lines.join("\n");
        });

      if (critBlocks.length > 0) {
        sections.push(`⚖️ Trọng tâm cải thiện:\n` + critBlocks.join("\n\n"));
      }
    }

    // 3. Process suggested_evidence from RAG Knowledge Base (verified fact_cards)
    if (includeEvidence) {
      const ragEvidence = extractSuggestedEvidence(h);
      if (ragEvidence.length > 0) {
        const evidenceLines = ragEvidence.map((ev) =>
          ev.citation ? `• ${ev.content} (${ev.citation})` : `• ${ev.content}`
        );
        sections.push(`📚 Dẫn chứng tham khảo từ Kho tri thức:\n` + evidenceLines.join("\n"));
      }
    }

    if (sections.length > 0) {
      return sections.join("\n\n");
    }

    if (typeof h.message === "string" && h.message.trim()) {
      return h.message.trim();
    }
    if (typeof h.text === "string" && h.text.trim()) {
      return h.text.trim();
    }

    // Strip raw_model_output to avoid leaking prompt traces, then display cleanly
    const { raw_model_output: _rm1, RawModelOutput: _rm2, ...rest } = h;
    const remaining = Object.keys(rest);
    if (remaining.length > 0) {
      return JSON.stringify(rest, null, 2);
    }
  }

  return String(hint);
}
