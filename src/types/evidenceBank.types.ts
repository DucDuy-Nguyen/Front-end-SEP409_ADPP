// ── "Ngân hàng dẫn chứng" (/api/evidence-bank) ──

export type EvidenceSearchMode = "keyword" | "semantic";

export interface EvidenceBankTopic {
  /** education | technology | environment | society */
  code: string;
  label: string;
  count: number;
}

export interface EvidenceFact {
  factId: number;
  topic: string;
  topicLabel: string;
  content: string;
  citation?: string | null;
  publisher?: string | null;
  url?: string | null;
  publishedDate?: string | null;
  /** 0..1, only in "semantic" mode. */
  score?: number | null;
  isSaved: boolean;
  savedAt?: string | null;
}

export interface EvidenceFactPage {
  items: EvidenceFact[];
  /** null in "semantic" mode. */
  total: number | null;
  page: number;
  pageSize: number;
  mode: EvidenceSearchMode | "saved";
  hasMore: boolean;
}

export interface EvidenceFactQuery {
  topic?: string;
  q?: string;
  mode?: EvidenceSearchMode;
  page?: number;
  pageSize?: number;
}

export interface EvidenceSuggestions {
  sessionId: number;
  motion: string;
  topic?: string | null;
  query?: string | null;
  items: EvidenceFact[];
}
