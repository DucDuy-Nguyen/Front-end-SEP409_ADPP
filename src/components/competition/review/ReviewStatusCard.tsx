import React from "react";
import { AlertTriangle, CheckCircle2, Clock, FileEdit, XCircle } from "lucide-react";
import type { CompetitionReviewResponse } from "../../../types/competitionReview.types";
import { formatLocalDateTime } from "../../../utils/competitionTime";
import { APPROVAL_LABEL, approvalTone } from "../../../utils/competitionReview";

interface Props {
  review: CompetitionReviewResponse;
  /** Approved: "Mở đăng ký" and so on */
  action?: React.ReactNode;
}

const badgeBase = "inline-flex items-center gap-1 rounded-full px-(--s-3) py-0.5 text-(length:--text-caption) font-medium";

/** The status of the approval at the top of the "Duyệt giải" tab (and of the admin detail). */
const ReviewStatusCard: React.FC<Props> = ({ review, action }) => {
  const s = review.approvalStatus;
  const Icon = s === "Approved" ? CheckCircle2 : s === "Rejected" ? XCircle : s === "Pending" ? Clock : FileEdit;
  const frame = s === "Rejected" ? "bg-ap-danger/10" : "bg-elevated shadow-ap-sm";

  return (
    <section data-testid="review-status" data-status={s} aria-label="Trạng thái duyệt giải" className={`rounded-ap-xl p-(--s-5) ${frame}`}>
      <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
        <div className="flex items-center gap-(--s-3)">
          <Icon size={22} className={s === "Rejected" ? "text-ap-danger" : s === "Approved" ? "text-ap-success" : s === "Pending" ? "text-ap-warning" : "text-label-tertiary"} aria-hidden="true" />
          <span className={`${badgeBase} ${approvalTone(s)}`}>{APPROVAL_LABEL[s] ?? s}</span>
        </div>
        {action}
      </div>

      {s === "NotSubmitted" && (
        <p className="mt-(--s-3) text-(length:--text-callout) text-label-secondary">
          Tải giấy tờ lên rồi gửi duyệt. Giải được duyệt mới mở được đăng ký.
        </p>
      )}

      {s === "Pending" && (
        <div className="mt-(--s-3) space-y-(--s-2) text-(length:--text-callout)">
          <p className="text-label">
            Đã gửi lúc {formatLocalDateTime(review.submittedAt) || "—"}
            {review.expectedReviewBy && (
              <>
                , dự kiến có kết quả trước{" "}
                <strong data-testid="expected-review-by" className="font-semibold">
                  {formatLocalDateTime(review.expectedReviewBy)}
                </strong>{" "}
                ({review.expectedWorkingDays} ngày làm việc)
              </>
            )}
          </p>
          {review.isOverdue && (
            <p data-testid="review-overdue" className="font-medium text-ap-danger">
              Đã quá hạn dự kiến, admin sẽ xử lý sớm.
            </p>
          )}
          {review.mayDelayRegistration && (
            <p
              role="note"
              data-testid="review-may-delay"
              className="flex items-start gap-(--s-2) rounded-ap-md bg-ap-warning/15 p-(--s-3) text-label"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-ap-warning" aria-hidden="true" />
              Hạn duyệt dự kiến sau ngày mở đăng ký bạn đặt, đăng ký có thể mở muộn hơn.
            </p>
          )}
          {review.requestNote && (
            <p className="text-label-secondary">
              Lời nhắn đã gửi: <span className="text-label">{review.requestNote}</span>
            </p>
          )}
        </div>
      )}

      {s === "Rejected" && (
        <div data-testid="review-rejected" className="mt-(--s-3) space-y-(--s-1) text-(length:--text-callout)">
          <p className="font-medium text-ap-danger">Lý do</p>
          <p className="whitespace-pre-line text-label">{review.reviewNote || "Admin không ghi lý do."}</p>
          <p className="text-(length:--text-caption) text-label-secondary">
            {review.reviewedByName ? `${review.reviewedByName} · ` : ""}
            {formatLocalDateTime(review.reviewedAt)}
          </p>
        </div>
      )}

      {s === "Approved" && (
        <div className="mt-(--s-3) space-y-(--s-1) text-(length:--text-callout)">
          <p className="text-label-secondary">
            {review.reviewedByName ? `${review.reviewedByName} · ` : ""}
            {formatLocalDateTime(review.reviewedAt)}
          </p>
          {review.reviewNote && <p className="whitespace-pre-line text-label">{review.reviewNote}</p>}
        </div>
      )}
    </section>
  );
};

export default ReviewStatusCard;
