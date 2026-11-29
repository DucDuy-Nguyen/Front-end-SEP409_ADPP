import React from "react";
import { Clock } from "lucide-react";
import { competitionTimeLine, type CompetitionTimes } from "../../../utils/competitionTime";

interface Props {
  times: CompetitionTimes;
  withIcon?: boolean;
  className?: string;
}

/** Planned or real start/end of a competition, with the planned time in grey when it differs. */
const CompetitionTime: React.FC<Props> = ({ times, withIcon = true, className = "" }) => {
  const line = competitionTimeLine(times);
  if (!line) return null;
  return (
    <span className={`inline-flex items-start gap-(--s-2) ${className}`}>
      {withIcon && <Clock size={15} className="mt-0.5 shrink-0" aria-hidden="true" />}
      <span className="flex flex-col">
        <span>{line.primary}</span>
        {line.planned && <span className="text-(length:--text-caption) text-label-secondary">{line.planned}</span>}
      </span>
    </span>
  );
};

export default CompetitionTime;
