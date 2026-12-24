import { formatLocalDateTime, isBefore } from "../../../utils/competitionTime";

interface Planned {
  registrationStart?: string | null;
  registrationEnd?: string | null;
  startDate?: string | null;
}

/** Opening before the planned time asks first; null = open right away. */
export const openRegistrationConfirm = (c: Planned, now = Date.now()) =>
  isBefore(c.registrationStart, now) ? `Mở đăng ký sớm hơn dự kiến (${formatLocalDateTime(c.registrationStart)})?` : null;

/** Closing before the deadline asks first; null = close right away. */
export const closeRegistrationConfirm = (c: Planned, now = Date.now()) =>
  isBefore(c.registrationEnd, now) ? "Đóng đăng ký sớm? Người dùng sẽ không đăng ký thêm được" : null;

/** Starting always asks; the text says when it is earlier than planned. No time check blocks it. */
export const startConfirm = (c: Planned, now = Date.now()) =>
  isBefore(c.startDate, now) ? `Giải dự kiến bắt đầu lúc ${formatLocalDateTime(c.startDate)}. Bắt đầu ngay bây giờ?` : "Bắt đầu giải?";

/** Only a draft never sent for review, or one the admins rejected, can be deleted; anything else is cancelled. */
export const canDeleteDraft = (c: { status?: string | null; approvalStatus?: string | null; isBlocked?: boolean | null }) =>
  c.status === "Draft" && (c.approvalStatus === "NotSubmitted" || c.approvalStatus === "Rejected") && !c.isBlocked;

export const DELETE_DRAFT_TITLE = "Xoá bản nháp?";
export const deleteDraftMessage = (title: string) =>
  `"${title}" sẽ bị xoá vĩnh viễn cùng ảnh bìa, giấy tờ, đề thi và giám khảo đã thêm. Giải chưa được duyệt nên bạn không mất quyền tổ chức nào.`;
