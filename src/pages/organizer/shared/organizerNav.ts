import { useLocation } from "react-router-dom";

/**
 * Organizer navigation in one place.
 * - A competition is a workspace: each tab has its own URL (/organizer/competitions/:id/<tab>), so a reload, a link
 *   or the browser's back button lands on the same tab.
 * - Pages opened from somewhere (grading a match, watching a room) get `state.from` and return exactly there.
 */

export type CompetitionTab = "overview" | "review" | "topics" | "scoring" | "registrations" | "teams" | "judges" | "bracket" | "schedule" | "sessions" | "certificate";

/** In the order a competition is run. */
export const COMPETITION_TABS: { id: CompetitionTab; label: string }[] = [
  { id: "overview", label: "Tổng quan" },
  // Owner only: the papers and the admin approval
  { id: "review", label: "Duyệt giải" },
  // Owner and judges: the competition's own set of topics
  { id: "topics", label: "Đề thi" },
  // Owner edits, judges look: the share of each AI scoring criterion
  { id: "scoring", label: "Tiêu chí chấm" },
  { id: "registrations", label: "Người đăng ký" },
  // TEAM competitions only (in place of "Người đăng ký")
  { id: "teams", label: "Quản lý đội" },
  { id: "judges", label: "Giám khảo" },
  { id: "bracket", label: "Sơ đồ thi đấu" },
  { id: "schedule", label: "Lịch thi đấu" },
  { id: "sessions", label: "Phiên thi đấu" },
  // Owner only: design & export champion certificate
  { id: "certificate", label: "Giấy chứng nhận" },
];

export type CompetitionTabGroup = "overview" | "setup" | "people" | "play";

/**
 * The tabs a person sees, gathered by stage: the bar shows the four groups, and a group with more than one tab
 * shows its tabs underneath. Each tab keeps its own URL, so old links still open the right place.
 */
export const COMPETITION_TAB_GROUPS: { id: CompetitionTabGroup; label: string; tabs: CompetitionTab[] }[] = [
  { id: "overview", label: "Tổng quan", tabs: ["overview", "review"] },
  { id: "setup", label: "Thiết lập", tabs: ["topics", "scoring", "certificate"] },
  { id: "people", label: "Người tham gia", tabs: ["registrations", "teams", "judges"] },
  { id: "play", label: "Thi đấu", tabs: ["bracket", "schedule", "sessions"] },
];

/** What a tab is called under its group, where that differs from its own name ("Tổng quan" is the group's). */
export const SUB_TAB_LABELS: Partial<Record<CompetitionTab, string>> = { overview: "Thông tin chung" };

export const groupOfTab = (t: CompetitionTab): CompetitionTabGroup =>
  COMPETITION_TAB_GROUPS.find((g) => g.tabs.includes(t))?.id ?? "overview";

export const isCompetitionTab = (t: string | undefined): t is CompetitionTab => COMPETITION_TABS.some((x) => x.id === t);

export const COMPETITIONS_PATH = "/organizer/competitions";
export const JUDGING_PATH = "/organizer/judging";

/** /organizer/competitions/:id (overview) or /organizer/competitions/:id/<tab>. */
export const competitionPath = (id: number | string, tab: CompetitionTab = "overview") =>
  tab === "overview" ? `${COMPETITIONS_PATH}/${id}` : `${COMPETITIONS_PATH}/${id}/${tab}`;

export const reviewPath = (competitionId: number | string, matchId: number | string) =>
  `${COMPETITIONS_PATH}/${competitionId}/matches/${matchId}/review`;

export const watchPath = (debateSessionId: number | string) => `/organizer/sessions/${debateSessionId}/watch`;

/** What a "back" link to this path says. */
export const backLabel = (path: string): string => {
  const clean = path.split(/[?#]/)[0];
  if (clean.startsWith(JUDGING_PATH)) return "Chấm điểm";
  if (clean === "/organizer/dashboard") return "Tổng quan";
  if (clean === COMPETITIONS_PATH) return "Quản lý giải đấu";
  if (clean === "/judge/competitions") return "Giải đấu";
  if (/^\/judge\/competitions\/[^/]+$/.test(clean)) return "Trang giải";
  const m = clean.match(/^\/organizer\/competitions\/[^/]+(?:\/([^/]+))?$/);
  if (m) {
    const tab = m[1];
    if (!tab || tab === "overview") return "Trang giải";
    return COMPETITION_TABS.find((t) => t.id === tab)?.label ?? "Trang giải";
  }
  return "Quay lại";
};

/** state for a link that should come back here. */
export const useFromHere = (): { from: string } => {
  const l = useLocation();
  return { from: `${l.pathname}${l.search}` };
};

/** Where "back" goes: the page this one was opened from, else the fallback. */
export const useBackLink = (fallback: string): { to: string; label: string } => {
  const l = useLocation();
  const from = (l.state as { from?: unknown } | null)?.from;
  const to = typeof from === "string" && (from === "/organizer" || from.startsWith("/organizer/")) ? from : fallback;
  return { to, label: backLabel(to) };
};
