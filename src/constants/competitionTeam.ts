/** The badge of a team on its captain's page, by team.status. */
export const TEAM_STATUS: Record<string, { label: string; tone: string }> = {
  Forming: { label: "Đang lập đội", tone: "bg-canvas-secondary text-label-secondary" },
  Pending: { label: "Chờ ban tổ chức duyệt", tone: "bg-ap-warning/15 text-label" },
  Active: { label: "Đã được duyệt", tone: "bg-ap-success/15 text-label" },
  Rejected: { label: "Bị từ chối", tone: "bg-ap-danger/10 text-ap-danger" },
  Withdrawn: { label: "Đã rút", tone: "bg-canvas-secondary text-label-secondary" },
};

/** How often the team page reloads itself while the team can still change (a teammate may leave, the organizer may decide). */
export const TEAM_REFRESH_MS = 15_000;
