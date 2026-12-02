import React from "react";
import { EyeOff, Lock } from "lucide-react";

interface Props {
  isBlocked?: boolean;
  isHidden?: boolean;
  blockReason?: string | null;
  /** Who is looking: the organizer sees the admin's words, a learner only that the competition is paused */
  audience: "organizer" | "learner";
}

/** Tells the organizer or the learner that an admin hid or blocked the competition. */
const ModerationBanner: React.FC<Props> = ({ isBlocked, isHidden, blockReason, audience }) => {
  if (isBlocked) {
    return (
      <section role="alert" data-testid="blocked-banner" className="flex items-start gap-(--s-3) rounded-ap-lg bg-ap-danger/10 p-(--s-4) text-(length:--text-callout)">
        <Lock size={18} className="mt-0.5 shrink-0 text-ap-danger" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <p className="font-semibold text-ap-danger">{audience === "organizer" ? "Giải đang bị quản trị viên tạm khóa" : "Giải đang tạm khóa"}</p>
          {audience === "organizer" ? (
            <>
              {blockReason && <p>Lý do: {blockReason}</p>}
              <p className="text-label-secondary">Bạn chưa thao tác được cho đến khi giải được mở khóa. Bạn vẫn có thể hủy giải.</p>
            </>
          ) : (
            <p className="text-label-secondary">Tạm thời chưa đăng ký, tạo đội hay thi đấu được. Giải sẽ hoạt động lại khi được mở khóa.</p>
          )}
        </div>
      </section>
    );
  }
  if (isHidden && audience === "organizer") {
    return (
      <section data-testid="hidden-banner" className="flex items-center gap-(--s-3) rounded-ap-lg bg-canvas-secondary p-(--s-4) text-(length:--text-callout)">
        <EyeOff size={18} className="shrink-0 text-label-secondary" aria-hidden="true" />
        <p className="font-medium">Giải đang bị ẩn khỏi trang chính</p>
      </section>
    );
  }
  return null;
};

export default ModerationBanner;
