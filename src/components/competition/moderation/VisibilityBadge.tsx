import React from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { badge } from "../../../pages/organizer/shared/organizerUi";

/** Blocked (red) beats hidden (grey) beats public. */
const VisibilityBadge: React.FC<{ isBlocked?: boolean; isHidden?: boolean }> = ({ isBlocked, isHidden }) => {
  if (isBlocked) {
    return (
      <span data-testid="visibility-badge" data-state="blocked" className={`${badge} bg-ap-danger/10 text-ap-danger`}>
        <Lock size={12} className="shrink-0" aria-hidden="true" /> Đang khóa
      </span>
    );
  }
  if (isHidden) {
    return (
      <span data-testid="visibility-badge" data-state="hidden" className={`${badge} bg-canvas-secondary text-label-secondary`}>
        <EyeOff size={12} className="shrink-0" aria-hidden="true" /> Đã ẩn
      </span>
    );
  }
  return (
    <span data-testid="visibility-badge" data-state="public" className={`${badge} bg-ap-success/10 text-ap-success`}>
      <Eye size={12} className="shrink-0" aria-hidden="true" /> Công khai
    </span>
  );
};

export default VisibilityBadge;
