import React, { useEffect, useId, useRef } from "react";
import { ArrowRight, ClipboardList, Clock, Gavel, Target, Users } from "lucide-react";
import {
  BRIEFING_CRITERIA,
  BRIEFING_ROUNDS,
  BRIEFING_TEAM_NOTE,
  briefingTurnOrder,
  type BriefingSide,
} from "../../../constants/debateBriefing";
import type { DebateRoomMode } from "../../../types";

export interface MatchBriefingProps {
  motion: string;
  mode: DebateRoomMode;
  /** The side of the user. */
  side: "pro" | "con";
  /** A 2v2 debate (also a 2v2 competition match): 4 turns per round. */
  isTeam: boolean;
  proGuide?: string | null;
  conGuide?: string | null;
  /** Seconds of one speech, when the session says it. */
  turnSeconds?: number | null;
  /** Seconds of preparation before each of the user's turns, when the session says it. */
  preparationSeconds?: number | null;
  /** The preparation clock of the server already runs (1v1 / 2v2 joined late): say so. */
  clockRunning?: boolean;
  /** Opened again from the "Hướng dẫn" button: Escape and the button only close it. */
  reopened?: boolean;
  onContinue: () => void;
}

const SIDE_NAME: Record<BriefingSide, string> = { PRO: "Ủng hộ", CON: "Phản đối" };

const minutesText = (seconds: number) =>
  seconds % 60 === 0 ? `${seconds / 60} phút` : `${Math.floor(seconds / 60)} phút ${seconds % 60} giây`;

const SideChip: React.FC<{ side: BriefingSide }> = ({ side }) => (
  <span
    className={`inline-flex shrink-0 items-center rounded-ap-pill px-(--s-2) py-0.5 text-(length:--text-caption) font-semibold ${
      side === "PRO" ? "bg-accent-soft text-accent" : "bg-ap-danger/10 text-ap-danger"
    }`}
  >
    {side === "PRO" ? "PRO" : "CON"}
  </span>
);

const sectionTitle = "flex items-center gap-(--s-2) text-(length:--text-headline) font-semibold text-label";

/**
 * "Giới thiệu trận đấu": read before the match, in every kind of room. The user's side, what each side does in each
 * round and in which order, the topic's task of each side, and how the debate is graded. Closed by the user only.
 */
const MatchBriefing: React.FC<MatchBriefingProps> = ({
  motion,
  mode,
  side,
  isTeam,
  proGuide,
  conGuide,
  turnSeconds,
  preparationSeconds,
  clockRunning = false,
  reopened = false,
  onContinue,
}) => {
  const titleId = useId();
  const continueRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  // aria-modal: Tab stays inside the dialog (it is closed only by its button)
  const trapFocus = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && reopened) {
      e.preventDefault();
      onContinue();
      return;
    }
    if (e.key !== "Tab" || !dialogRef.current) return;
    const focusable = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    ).filter((el) => !el.hasAttribute("disabled"));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !dialogRef.current.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !dialogRef.current.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };
  const mySide: BriefingSide = side === "pro" ? "PRO" : "CON";
  const otherSide: BriefingSide = mySide === "PRO" ? "CON" : "PRO";
  const opponentName = mode === "ai" ? "AI" : isTeam ? "Đội đối thủ" : "Đối thủ";
  const myGuide = ((mySide === "PRO" ? proGuide : conGuide) ?? "").trim();
  const otherGuide = ((mySide === "PRO" ? conGuide : proGuide) ?? "").trim();
  const isCompetition = mode === "competition";

  // The dialog takes the focus (the button: Enter goes straight into the match once read)
  // Closing gives the focus back to what opened it (the "Hướng dẫn" button)
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    continueRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-sm sm:items-center sm:p-(--s-5)">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        onKeyDown={trapFocus}
        aria-labelledby={titleId}
        data-testid="match-briefing"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-ap-xl bg-elevated shadow-ap-lg sm:rounded-ap-xl"
      >
        <div className="flex-1 space-y-(--s-6) overflow-y-auto p-(--s-5) sm:p-(--s-6)">
          {/* Header: what this is, the motion, the user's side */}
          <header className="space-y-(--s-3)">
            <p className="text-(length:--text-caption) font-medium uppercase tracking-wide text-label-secondary">
              Giới thiệu trận đấu
            </p>
            <h2 id={titleId} className="text-(length:--text-title) font-semibold leading-tight text-label">
              {motion}
            </h2>
            <p className="flex flex-wrap items-center gap-(--s-2) text-(length:--text-callout) text-label-secondary">
              <span>Bạn ở phe</span>
              <SideChip side={mySide} />
              <span className="font-semibold text-label">{SIDE_NAME[mySide]}</span>
              <span aria-hidden="true">·</span>
              <span>
                {opponentName} ở phe {SIDE_NAME[otherSide]}
              </span>
            </p>
          </header>

          {/* The topic's task of each side */}
          {(myGuide || otherGuide) && (
            <section aria-labelledby={`${titleId}-task`} className="space-y-(--s-3)">
              <h3 id={`${titleId}-task`} className={sectionTitle}>
                <Target size={18} className="text-accent" aria-hidden="true" />
                Nhiệm vụ theo chủ đề
              </h3>
              {myGuide && (
                <div className="rounded-ap-lg bg-accent-soft p-(--s-4)">
                  <p className="mb-1 text-(length:--text-caption) font-semibold text-accent">Phe của bạn · {SIDE_NAME[mySide]}</p>
                  <p data-testid="briefing-my-guide" className="whitespace-pre-line text-(length:--text-body) leading-relaxed text-label">
                    {myGuide}
                  </p>
                </div>
              )}
              {otherGuide && (
                <div className="rounded-ap-lg bg-canvas-secondary p-(--s-4)">
                  <p className="mb-1 text-(length:--text-caption) font-semibold text-label-secondary">
                    Phe {SIDE_NAME[otherSide]}
                  </p>
                  <p className="whitespace-pre-line text-(length:--text-callout) leading-relaxed text-label-secondary">{otherGuide}</p>
                </div>
              )}
            </section>
          )}

          {/* Rounds: who speaks when, and what each side does */}
          <section aria-labelledby={`${titleId}-rounds`} className="space-y-(--s-3)">
            <h3 id={`${titleId}-rounds`} className={sectionTitle}>
              <ClipboardList size={18} className="text-accent" aria-hidden="true" />
              Diễn biến 3 vòng
            </h3>
            {(turnSeconds || preparationSeconds != null) && (
              <p className="flex flex-wrap items-center gap-x-(--s-4) gap-y-1 text-(length:--text-callout) text-label-secondary">
                <Clock size={15} aria-hidden="true" />
                {turnSeconds ? <span>Mỗi lượt nói tối đa {minutesText(turnSeconds)}</span> : null}
                {preparationSeconds ? (
                  <span>{preparationSeconds} giây chuẩn bị trước mỗi lượt của bạn</span>
                ) : preparationSeconds === 0 ? (
                  <span>Không có thời gian chuẩn bị giữa các lượt: người tiếp theo nói ngay</span>
                ) : null}
              </p>
            )}
            {isTeam && (
              <p className="flex gap-(--s-2) rounded-ap-md bg-canvas-secondary p-(--s-3) text-(length:--text-callout) text-label-secondary">
                <Users size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{BRIEFING_TEAM_NOTE}</span>
              </p>
            )}
            <ol className="space-y-(--s-3)">
              {BRIEFING_ROUNDS.map((round) => {
                const order = briefingTurnOrder(round.round, isTeam);
                return (
                  <li key={round.round} data-testid={`briefing-round-${round.round}`} className="rounded-ap-lg border border-separator p-(--s-4)">
                    <div className="mb-(--s-3) flex flex-wrap items-baseline justify-between gap-(--s-2)">
                      <p className="text-(length:--text-callout) font-semibold text-label">
                        Vòng {round.round} · {round.label}
                      </p>
                      <p className="text-(length:--text-caption) text-label-secondary">
                        Thứ tự: {order.join(" → ")}
                      </p>
                    </div>
                    <ul className="space-y-(--s-2)">
                      {(["PRO", "CON"] as const)
                        .slice()
                        .sort((a, b) => order.indexOf(a) - order.indexOf(b))
                        .map((s) => {
                          const mine = s === mySide;
                          return (
                            <li
                              key={s}
                              className={`flex gap-(--s-3) rounded-ap-md p-(--s-3) ${mine ? "bg-accent-soft" : "bg-canvas-secondary"}`}
                            >
                              <SideChip side={s} />
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-(length:--text-caption) font-semibold text-label">
                                  {mine ? "Bạn cần" : `${opponentName} sẽ`}
                                </p>
                                <p className={`text-(length:--text-callout) leading-snug ${mine ? "text-label" : "text-label-secondary"}`}>
                                  {round.tasks[s]}
                                </p>
                              </div>
                            </li>
                          );
                        })}
                    </ul>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Grading */}
          <section aria-labelledby={`${titleId}-grading`} className="space-y-(--s-3)">
            <h3 id={`${titleId}-grading`} className={sectionTitle}>
              <Gavel size={18} className="text-accent" aria-hidden="true" />
              Cách chấm điểm
            </h3>
            <p className="text-(length:--text-callout) text-label-secondary">
              {isCompetition
                ? "Trận giải đấu do giám khảo chấm. Kết quả được Ban tổ chức công bố sau khi chấm xong. Các tiêu chí dưới đây là những điều giám khảo thường xem xét."
                : "Sau trận, AI chấm cả hai phe theo 5 tiêu chí dưới đây. Điểm và nhận xét từng tiêu chí nằm ở trang kết quả."}
            </p>
            <dl className="grid grid-cols-1 gap-(--s-2) sm:grid-cols-2">
              {BRIEFING_CRITERIA.map((c) => (
                <div key={c.key} className="rounded-ap-md bg-canvas-secondary p-(--s-3)">
                  <dt className="text-(length:--text-callout) font-semibold text-label">{c.label}</dt>
                  <dd className="text-(length:--text-caption) text-label-secondary">{c.hint}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        {/* One action */}
        <div className="space-y-(--s-2) border-t border-separator bg-elevated p-(--s-4) sm:px-(--s-6)">
          {clockRunning && !reopened && (
            <p role="status" className="text-center text-(length:--text-caption) text-ap-warning">
              Thời gian chuẩn bị đã bắt đầu, hãy đọc nhanh rồi vào trận.
            </p>
          )}
          <button
            ref={continueRef}
            type="button"
            data-testid="match-briefing-continue"
            onClick={onContinue}
            className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-body) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
          >
            {reopened ? "Quay lại trận đấu" : "Tôi đã hiểu, vào trận"}
            <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default MatchBriefing;
