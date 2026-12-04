import React from "react";
import { Check, X } from "lucide-react";
import type { MatchCheckIn } from "../../../types";
import { formatClock } from "../../../utils/competitionTime";

interface Props {
  checkIn: MatchCheckIn;
  /** Names to show instead of PRO / CON. */
  proLabel?: string;
  conLabel?: string;
  /** Small one-line version for match cards. */
  compact?: boolean;
}

const Mark: React.FC<{ ready: boolean; label: string; compact?: boolean }> = ({ ready, label, compact }) => (
  <span className="inline-flex min-w-0 items-center gap-1" aria-label={`${label}: ${ready ? "đã có mặt" : "chưa có mặt"}`}>
    {compact ? (
      ready ? (
        <Check size={13} strokeWidth={2.5} className="shrink-0 text-ap-success" aria-hidden="true" />
      ) : (
        <X size={13} strokeWidth={2.5} className="shrink-0 text-label-tertiary" aria-hidden="true" />
      )
    ) : (
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${ready ? "bg-ap-success" : "bg-label-tertiary/50"}`} aria-hidden="true" />
    )}
    <span className="truncate" aria-hidden="true">
      {label}
    </span>
  </span>
);

/** Who is here: PRO ✓/✗, CON ✓/✗, and the deadline. */
const CheckInStatus: React.FC<Props> = ({ checkIn, proLabel = "Ủng hộ", conLabel = "Phản đối", compact }) => (
  <span className={`flex flex-wrap items-center ${compact ? "gap-x-(--s-3) text-(length:--text-caption)" : "gap-x-(--s-4) gap-y-1 text-(length:--text-callout)"}`}>
    <Mark ready={checkIn.proReady} label={proLabel} compact={compact} />
    <Mark ready={checkIn.conReady} label={conLabel} compact={compact} />
    {checkIn.deadline && <span className="text-label-secondary">Hạn {formatClock(checkIn.deadline)}</span>}
  </span>
);

export default CheckInStatus;
