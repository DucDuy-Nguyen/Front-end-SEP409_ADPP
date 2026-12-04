import { DebateHistoryItemDto, Topic } from "../types";
import { normalizeTopicCategory } from "../constants/topicCategories";

export type PracticeSide = "PRO" | "CON";

export type PracticeHistoryStatusKey =
  | "preparing"
  | "in_progress"
  | "evaluating"
  | "completed"
  | "cancelled"
  | "expired";

export type PracticeHistoryFilter = "all" | "active" | "completed" | "cancelled";

export interface SessionLifecycleInfo {
  key: PracticeHistoryStatusKey;
  label: string;
  filterBucket: Exclude<PracticeHistoryFilter, "all">;
}

export interface PracticedTopic {
  key: string;
  title: string;
  /** The motion the session was created with. */
  motion: string;
  /** Finished AI practice sessions on this topic. */
  count: number;
  lastSessionId: number;
  lastPracticedAt: string;
  lastSide: PracticeSide | null;
}

export interface PracticedTopicWithSessions extends PracticedTopic {
  latestItem: DebateHistoryItemDto;
  latestStatus: SessionLifecycleInfo;
  sessions: DebateHistoryItemDto[];
}

export const isAiPracticeType = (type: DebateHistoryItemDto["debateType"]) =>
  type === 1 || String(type).toLowerCase() === "aipractice";

const isAiPractice = isAiPracticeType;
const isCompleted = (status: DebateHistoryItemDto["status"]) =>
  status === 3 || String(status).toLowerCase() === "completed";

export function resolveSessionLifecycleStatus(item: DebateHistoryItemDto): SessionLifecycleInfo {
  const s = item.status;
  const sLower = String(s).toLowerCase();
  if (s === 4 || sLower === "cancelled") {
    return { key: "cancelled", label: "Đã hủy", filterBucket: "cancelled" };
  }
  if (s === 5 || sLower === "expired") {
    return { key: "expired", label: "Hết hạn", filterBucket: "cancelled" };
  }
  if (s === 3 || sLower === "completed") {
    if (item.hasEvaluation === false) {
      return { key: "evaluating", label: "Đang chấm điểm", filterBucket: "active" };
    }
    return { key: "completed", label: "Hoàn thành", filterBucket: "completed" };
  }
  if (s === 2 || sLower === "inprogress") {
    if (item.isPreparing) {
      return { key: "preparing", label: "Đang chuẩn bị", filterBucket: "active" };
    }
    return { key: "in_progress", label: "Đang tranh biện", filterBucket: "active" };
  }
  // Waiting (1)
  return { key: "preparing", label: "Đang chuẩn bị", filterBucket: "active" };
}

export function groupAiPracticeHistory(
  history: DebateHistoryItemDto[],
  filter: PracticeHistoryFilter = "all"
): PracticedTopicWithSessions[] {
  const byKey = new Map<string, DebateHistoryItemDto[]>();

  for (const item of history) {
    if (!isAiPractice(item.debateType)) continue;
    const lifecycle = resolveSessionLifecycleStatus(item);
    if (filter !== "all" && lifecycle.filterBucket !== filter) continue;
    const key = topicKey(item);
    if (!key) continue;
    const list = byKey.get(key);
    if (list) {
      list.push(item);
    } else {
      byKey.set(key, [item]);
    }
  }

  return Array.from(byKey.entries())
    .map(([key, sessions]) => {
      const sorted = [...sessions].sort((a, b) => timeOf(b) - timeOf(a));
      const latest = sorted[0];
      return {
        key,
        title: latest.title || latest.topic,
        motion: latest.topic || latest.title,
        count: sorted.length,
        lastSessionId: latest.sessionId,
        lastPracticedAt: latest.endedAt || latest.startedAt || latest.createdAt,
        lastSide: toPracticeSide(latest.userSide),
        latestItem: latest,
        latestStatus: resolveSessionLifecycleStatus(latest),
        sessions: sorted,
      };
    })
    .sort((a, b) => parseTime(b.lastPracticedAt) - parseTime(a.lastPracticedAt));
}

export const toPracticeSide = (side: DebateHistoryItemDto["userSide"]): PracticeSide | null =>
  side === 1 || String(side) === "PRO" ? "PRO" : side === 2 || String(side) === "CON" ? "CON" : null;

/** Text compared across the history and the topic list: Unicode form, spacing and case ignored. */
export const normalizeText = (value: string | null | undefined): string =>
  (value ?? "").normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

const topicKey = (item: DebateHistoryItemDto) => normalizeText(item.topic || item.title);

const parseTime = (iso: string | undefined) => {
  const ms = Date.parse(iso || "");
  return Number.isNaN(ms) ? 0 : ms;
};
const timeOf = (item: DebateHistoryItemDto) => parseTime(item.endedAt || item.createdAt);

/**
 * Groups the finished AI practice sessions by topic (the history carries no topicId yet), newest topic first.
 * Unfinished sessions are left to the "resume" banner; 1v1 and 2v2 sessions are not AI practice.
 */
export function groupPracticedTopics(history: DebateHistoryItemDto[]): PracticedTopic[] {
  const byKey = new Map<string, { latest: DebateHistoryItemDto; count: number }>();

  for (const item of history) {
    if (!isAiPractice(item.debateType) || !isCompleted(item.status)) continue;
    const key = topicKey(item);
    if (!key) continue;
    const entry = byKey.get(key);
    if (!entry) {
      byKey.set(key, { latest: item, count: 1 });
    } else {
      entry.count += 1;
      if (timeOf(item) > timeOf(entry.latest)) entry.latest = item;
    }
  }

  return Array.from(byKey.entries())
    .map(([key, { latest, count }]) => ({
      key,
      title: latest.title || latest.topic,
      motion: latest.topic || latest.title,
      count,
      lastSessionId: latest.sessionId,
      lastPracticedAt: latest.endedAt || latest.createdAt,
      lastSide: toPracticeSide(latest.userSide),
    }))
    .sort((a, b) => parseTime(b.lastPracticedAt) - parseTime(a.lastPracticedAt));
}

/** Every text a topic can be recorded under in the history: the Backend debates its description, else its title. */
const topicTexts = (topic: Topic): string[] =>
  [topic.motion, topic.description, topic.title].map(normalizeText).filter(Boolean);

/** The listed topic a practised one came from (needed to start it again by its id), if it is still listed. */
export function findListedTopic(practiced: PracticedTopic, listed: Topic[]): Topic | undefined {
  const wanted = new Set([practiced.key, normalizeText(practiced.title)].filter(Boolean));
  return listed.find((topic) => topic.isActive !== false && topicTexts(topic).some((text) => wanted.has(text)));
}

/** The listed topics of a known category the learner has not practised yet, in the order of the list. */
export function suggestTopics(listed: Topic[], practiced: PracticedTopic[]): Topic[] {
  const done = new Set(practiced.flatMap((p) => [p.key, normalizeText(p.title)]));
  return listed.filter(
    (topic) =>
      topic.isActive !== false &&
      normalizeTopicCategory(topic.category) !== null &&
      !topicTexts(topic).some((text) => done.has(text))
  );
}

export const topicIdOf = (topic: Topic): number | null => {
  const id = Number(topic.topicId ?? topic.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};
