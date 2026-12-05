/** Shared class names and helpers for the organizer pages. */

export const surface = "rounded-ap-xl bg-elevated shadow-ap-sm";

export const primaryBtn =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-60";

export const secondaryBtn =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-canvas-secondary px-(--s-5) text-(length:--text-callout) font-medium text-label transition-colors duration-(--t-fast) hover:bg-accent-soft hover:text-accent focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60";

export const dangerBtn =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-ap-danger/10 px-(--s-5) text-(length:--text-callout) font-medium text-ap-danger transition-colors duration-(--t-fast) hover:bg-ap-danger/15 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ap-danger/30 disabled:cursor-not-allowed disabled:opacity-60";

export const fieldClass =
  "h-11 w-full rounded-ap-md border border-transparent bg-canvas-secondary px-(--s-4) text-(length:--text-callout) text-label outline-none placeholder:text-label-tertiary focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25";

export const badge = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-(--s-3) py-0.5 text-(length:--text-caption) font-medium";

export const STATUS_LABEL: Record<string, string> = {
  Draft: "Nháp",
  OpenRegistration: "Đang mở đăng ký",
  RegistrationClosed: "Đã đóng đăng ký",
  Ongoing: "Đang diễn ra",
  Completed: "Đã kết thúc",
  Cancelled: "Đã hủy",
  Scheduled: "Đã lên lịch",
  Ready: "Sẵn sàng",
  Evaluating: "Đang chấm",
  Bye: "Miễn đấu",
  Pending: "Chờ duyệt",
  Approved: "Đã duyệt",
  Rejected: "Từ chối",
  Processing: "AI đang chấm",
  Failed: "AI chấm lỗi",
  TimedOut: "AI quá hạn",
};

export const statusLabel = (s?: string | null) => (s ? STATUS_LABEL[s] ?? s : "—");

export const roleLabel = (role?: string | null) => (role === "Owner" ? "Chủ giải" : role === "Judge" ? "Giám khảo" : role ?? "");

export const typeLabel = (t?: string | null) => (t === "TEAM" ? "Đồng đội" : t === "INDIVIDUAL" ? "Cá nhân" : t ?? "");

export const BRACKET_HINT = "Hãy xóa sơ đồ (tab Bracket → Xếp lại sơ đồ) trước khi thay đổi người tham gia.";

interface ApiError {
  status?: number;
  statusCode?: number;
  code?: string;
  message?: string;
}

/** 401/403/404/409/500/502/503/timeout friendly Vietnamese messages. */
export const errorMessage = (err: unknown, fallback = "Đã xảy ra lỗi. Vui lòng thử lại.") => {
  const e = (err ?? {}) as ApiError;
  const status = e.status || e.statusCode;
  const raw = e.message || "";
  if (status === 401) return "Phiên đăng nhập không hợp lệ hoặc đã hết hạn.";
  if (status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  if (status === 404) {
    return raw && !/request failed with status code/i.test(raw)
      ? raw
      : "Không tìm thấy nội dung điều khoản.";
  }
  if (status === 502 || status === 503) return "Không thể kết nối đến dịch vụ.";
  if (status && status >= 500) return "Hệ thống đang gặp sự cố.";
  if (e.code === "ECONNABORTED" || /timeout/i.test(raw)) return "Kết nối quá thời gian.";
  if (status === 409) {
    // Wrong state: the server says why
    const msg = raw || fallback;
    return /bracket/i.test(msg) ? `${msg} ${BRACKET_HINT}` : msg;
  }
  if (/request failed with status code/i.test(raw)) return fallback;
  return raw || fallback;
};
