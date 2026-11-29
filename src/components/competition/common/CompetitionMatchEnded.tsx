import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Flag, Trophy } from "lucide-react";
import type { CompetitionMatchEndedInfo } from "../../../utils/debateErrors";

/** "Cuộc thi của tôi" tab of the competitions page. */
export const MY_COMPETITIONS_PATH = "/debater/competitions?tab=mine";

export const matchResultPath = (competitionId: number, matchId: number) => `/debater/competitions/${competitionId}/matches/${matchId}/result`;

export const WAITING_FOR_RESULT_TEXT = "Ban tổ chức đang chấm, kết quả sẽ được công bố sớm";

const primary =
  "inline-flex min-h-11 items-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40";
const textLink =
  "inline-flex min-h-11 items-center text-(length:--text-callout) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:underline";

interface Props {
  /** Unknown ids (no result link): only the way back. */
  info: Partial<CompetitionMatchEndedInfo> & { hasResult: boolean };
  /** A line above the title, e.g. "Đối thủ đã rời trận, bạn thắng". */
  notice?: string | null;
}

/**
 * A player's competition match is over: no room, no transcript, no video. Only the way to the result
 * (when published) or the note that the organizer is still scoring.
 */
const CompetitionMatchEnded: React.FC<Props> = ({ info, notice }) => {
  const canOpenResult = info.hasResult && Number(info.competitionId) > 0 && Number(info.matchId) > 0;
  return (
    <section
      data-testid="competition-match-ended"
      aria-labelledby="competition-match-ended-title"
      className="mx-auto mt-(--s-8) max-w-lg space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-7) text-center shadow-ap-md animate-fade-in motion-reduce:animate-none"
    >
      <span aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent">
        {notice ? <Trophy size={26} /> : <Flag size={26} />}
      </span>
      {notice && (
        <p role="status" data-testid="competition-match-ended-notice" className="text-(length:--text-headline) font-semibold text-accent">
          {notice}
        </p>
      )}
      <h1 id="competition-match-ended-title" className="text-(length:--text-title) font-bold leading-(--leading-tight) tracking-(--tracking-display)">
        Trận đấu đã kết thúc
      </h1>
      {canOpenResult ? (
        <div className="flex flex-col items-center gap-(--s-2) pt-(--s-2)">
          <Link to={matchResultPath(Number(info.competitionId), Number(info.matchId))} className={primary}>
            Xem kết quả <ArrowRight size={15} aria-hidden="true" />
          </Link>
          <Link to={MY_COMPETITIONS_PATH} className={textLink}>
            Về Cuộc thi của tôi
          </Link>
        </div>
      ) : (
        <>
          <p className="text-(length:--text-body) leading-(--leading-body) text-label-secondary">{WAITING_FOR_RESULT_TEXT}</p>
          <div className="pt-(--s-2)">
            <Link to={MY_COMPETITIONS_PATH} className={primary}>
              Về Cuộc thi của tôi <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </>
      )}
    </section>
  );
};

export default CompetitionMatchEnded;
