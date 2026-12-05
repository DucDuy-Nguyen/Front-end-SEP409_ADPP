import { BackendDebateType, type DebateHistoryItemDto } from "../types";
import { isTeamDebateSession } from "./debateRoomMode";

export type ClassifiedDebateMode = "1v1" | "2v2" | "ai" | "competition";

/**
 * Classifies a history item strictly by official Backend metadata (isCompetition, debateType,
 * isTeamDebate, maxParticipants, formatName) — never by actual joined participantCount.
 * Example: a 2v2 room with only 2 joined players that was cancelled is STILL classified as "2v2".
 */
export function classifyHistoryMode(item: DebateHistoryItemDto): ClassifiedDebateMode {
  if (item.isCompetition === true) return "competition";

  const dt = item.debateType;
  if (dt === BackendDebateType.AiPractice || String(dt).toLowerCase() === "aipractice") {
    return "ai";
  }

  const fmt = (item.formatName ?? "").toLowerCase();
  const isFormat2v2 = fmt.includes("2v2") || fmt.includes("2 vs 2") || fmt.includes("đồng đội");
  const isTeam =
    typeof item.isTeamDebate === "boolean"
      ? item.isTeamDebate
      : typeof item.maxParticipants === "number" && item.maxParticipants > 0
        ? item.maxParticipants > 2
        : isFormat2v2 || isTeamDebateSession({ title: item.title });

  return isTeam ? "2v2" : "1v1";
}

/** Filters history strictly to non-Competition P2P matches of the requested mode, newest first. */
export function filterP2pHistoryByMode(
  items: DebateHistoryItemDto[],
  mode: "1v1" | "2v2"
): DebateHistoryItemDto[] {
  return items
    .filter((item) => classifyHistoryMode(item) === mode)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/** True if the session is still active (Waiting or InProgress). */
export function isActiveP2pSession(item: DebateHistoryItemDto): boolean {
  const s = item.status;
  return (
    s === 1 ||
    s === 2 ||
    String(s).toLowerCase() === "waiting" ||
    String(s).toLowerCase() === "inprogress"
  );
}

export type NormalizedHistoryStatus =
  | "waiting"
  | "preparing"
  | "in_progress"
  | "evaluating"
  | "completed"
  | "cancelled"
  | "forfeited"
  | "expired";

export interface HistoryStatusMeta {
  key: NormalizedHistoryStatus;
  label: string;
  tone: "info" | "warning" | "success" | "danger" | "neutral";
}

/**
 * Normalizes Backend session status without wrongly labeling every cancelled room as "Bỏ trận".
 * Only sessions with actual submitted arguments before cancellation are marked as "Bỏ trận";
 * rooms cancelled before speaking are clearly marked as "Đã hủy".
 */
export function resolveHistoryStatusMeta(item: DebateHistoryItemDto): HistoryStatusMeta {
  const s = item.status;
  const sLower = String(s).toLowerCase();

  if (s === 1 || sLower === "waiting") {
    return { key: "waiting", label: "Chờ người chơi", tone: "warning" };
  }
  if (s === 2 || sLower === "inprogress") {
    if (item.isPreparing) {
      return { key: "preparing", label: "Đang chuẩn bị", tone: "info" };
    }
    return { key: "in_progress", label: "Đang tranh biện", tone: "info" };
  }
  if (s === 3 || sLower === "completed") {
    if (item.hasEvaluation === false) {
      return { key: "evaluating", label: "Đang đánh giá", tone: "info" };
    }
    return { key: "completed", label: "Đã hoàn thành", tone: "success" };
  }
  if (s === 4 || sLower === "cancelled") {
    // Only mark as "Bỏ trận" when real arguments had already been submitted mid-debate
    if ((item.argumentCount ?? 0) > 0) {
      return { key: "forfeited", label: "Bỏ trận", tone: "danger" };
    }
    return { key: "cancelled", label: "Đã hủy", tone: "neutral" };
  }
  if (sLower === "expired") {
    return { key: "expired", label: "Hết hạn", tone: "neutral" };
  }
  return { key: "cancelled", label: "Đã hủy", tone: "neutral" };
}
