import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Loader2, X } from "lucide-react";
import competitionApi from "../../../api/competitionApi";
import organizerApi from "../../../api/organizerApi";
import type { CompetitionJudge } from "../../../types";
import { useAuth } from "../../../hooks/useAuth";
import CompetitionTopicPicker from "../../../components/competition/match/CompetitionTopicPicker";
import MatchTimingSection from "../../../components/competition/match/MatchTimingSection";
import DialogError from "./DialogError";
import { errorMessage, primaryBtn, secondaryBtn } from "./organizerUi";

interface Props {
  /** Whose topics to pick from */
  competitionId: number | string;
  /** The round of the match: its topics come first */
  roundNumber?: number | null;
  matchId: number;
  title: string;
  /** The competition's default times (seconds), shown by "Thời gian trận". */
  defaultPrepSeconds?: number | null;
  defaultTurnSeconds?: number | null;
  defaultTurnPrepSeconds?: number | null;
  /** True when this match already has an external Tier-2 judge assigned. */
  hasExternalJudge?: boolean;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Pick a topic, then POST /api/competitions/matches/{matchId}/prepare-debate. Errors stay in the sheet. */
const PrepareSessionSheet: React.FC<Props> = ({ competitionId, roundNumber, matchId, title, defaultPrepSeconds, defaultTurnSeconds, defaultTurnPrepSeconds, hasExternalJudge = false, onDone, onClose }) => {
  const { user } = useAuth();
  const isAdmin = Boolean(
    user &&
      (["admin", "administrator"].includes((user.role || "").toLowerCase()) ||
        user.roles?.some((r) => ["admin", "administrator"].includes(r.toLowerCase())))
  );
  const [assignedJudgeId, setAssignedJudgeId] = useState<number | null>(null);
  const [invitedJudges, setInvitedJudges] = useState<CompetitionJudge[]>([]);
  const [assigningJudge, setAssigningJudge] = useState(false);
  const showTier1Warning = Boolean(user && !user.canJudgeMatches && !isAdmin && !hasExternalJudge && assignedJudgeId == null);

  useEffect(() => {
    if (!showTier1Warning) return;
    let cancelled = false;
    competitionApi
      .getJudges(competitionId)
      .then((res) => {
        if (cancelled) return;
        const list = res?.success && Array.isArray(res.data) ? res.data : [];
        setInvitedJudges(list.filter((j) => Number(j.userId) !== Number(user?.userId)));
      })
      .catch(() => {
        if (!cancelled) setInvitedJudges([]);
      });
    return () => {
      cancelled = true;
    };
  }, [competitionId, showTier1Warning, user?.userId]);

  const assignQuickJudge = async (judgeId: number) => {
    setAssigningJudge(true);
    setError("");
    try {
      await organizerApi.assignMatchJudge(competitionId, matchId, judgeId);
      setAssignedJudgeId(judgeId);
    } catch (err) {
      setError(errorMessage(err, "Không thể phân công giám khảo."));
    } finally {
      setAssigningJudge(false);
    }
  };
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = () => {
    if (!busy) onClose();
  };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // The select is disabled while it loads: focus the first thing that can take it
    panelRef.current?.querySelector<HTMLElement>("select:not(:disabled), button:not(:disabled)")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  const submit = async () => {
    if (!choice) return;
    setBusy(true);
    setError("");
    try {
      await competitionApi.prepareDebate(matchId, { topicId: Number(choice) });
      onDone(`Đã chuẩn bị phiên cho ${title}.`);
    } catch (err) {
      setError(errorMessage(err, "Không chuẩn bị được phiên."));
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="prepare-session-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm sm:items-center"
      onClick={(e) => e.target === e.currentTarget && close.current()}
    >
      <div ref={panelRef} className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-(--s-4) overflow-y-auto rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg">
        <div className="flex items-start justify-between gap-(--s-3)">
          <h2 id="prepare-session-title" className="text-(length:--text-headline) font-semibold">
            Chuẩn bị phiên · {title}
          </h2>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => close.current()}
            disabled={busy}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {showTier1Warning && (
          <div
            role="note"
            className="flex items-start gap-(--s-3) rounded-ap-md bg-ap-warning/15 p-(--s-3) text-(length:--text-caption) leading-(--leading-body) text-label"
          >
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-ap-warning" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-2">
              <p>
                Tài khoản của bạn đang ở <strong>Bậc 1</strong> (chỉ được chốt theo điểm AI). Khuyến nghị chọn hoặc mời thêm{" "}
                <strong>Giám khảo Bậc 2</strong> trước khi bắt đầu để phòng trường hợp AI chấm hòa (≤ 0,5 điểm) hoặc cần chấm lại thủ công.
              </p>
              {invitedJudges.length > 0 && (
                <div className="flex flex-wrap items-center gap-(--s-2)">
                  <label htmlFor="prepare-sheet-quick-judge" className="font-medium text-label">
                    Chọn nhanh giám khảo:
                  </label>
                  <select
                    id="prepare-sheet-quick-judge"
                    defaultValue=""
                    disabled={busy || assigningJudge}
                    onChange={(e) => {
                      if (e.target.value) void assignQuickJudge(Number(e.target.value));
                    }}
                    className="h-9 min-w-[200px] flex-1 cursor-pointer rounded-ap-md bg-elevated px-(--s-3) text-(length:--text-caption) text-label shadow-ap-sm outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
                  >
                    <option value="">— Chọn Giám khảo Bậc 2 đã mời —</option>
                    {invitedJudges.map((j) => (
                      <option key={j.userId} value={j.userId}>
                        {j.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex flex-wrap gap-x-(--s-3) gap-y-1 pt-0.5">
                <Link
                  to={`/organizer/competitions/${competitionId}?tab=judges`}
                  onClick={() => close.current()}
                  className="font-semibold text-accent hover:underline"
                >
                  Mời Giám khảo Bậc 2 →
                </Link>
                <Link
                  to="/organizer/verification"
                  onClick={() => close.current()}
                  className="font-medium text-label-secondary hover:text-accent hover:underline"
                >
                  Đăng ký xác minh Bậc 2
                </Link>
              </div>
            </div>
          </div>
        )}
        <CompetitionTopicPicker
          id="prepare-session-topic"
          competitionId={competitionId}
          roundNumber={roundNumber}
          value={choice}
          onChange={setChoice}
          onError={setError}
          disabled={busy}
        />
        <MatchTimingSection
          competitionId={competitionId}
          matchId={matchId}
          defaultPrepSeconds={defaultPrepSeconds}
          defaultTurnSeconds={defaultTurnSeconds}
          defaultTurnPrepSeconds={defaultTurnPrepSeconds}
        />
        <DialogError message={error} />
        <div className="flex justify-end gap-(--s-2)">
          <button type="button" onClick={() => close.current()} disabled={busy} className={secondaryBtn}>
            Hủy
          </button>
          <button type="button" onClick={() => void submit()} disabled={!choice || busy} className={primaryBtn}>
            {busy && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            Tạo phiên
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrepareSessionSheet;
