import React, { useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import organizerApi from "../../../../api/organizerApi";
import { CompetitionJudge } from "../../../../types";
import { formatDateTime } from "../../../../utils/formatDate";
import CandidatePicker, { candidateBody, type CandidateTarget } from "../../shared/CandidatePicker";
import { UserCodeTag } from "../../../../components/common/UserCode";
import ConfirmSheet from "../../shared/ConfirmSheet";
import { errorMessage, secondaryBtn, surface } from "../../shared/organizerUi";

interface Props {
  competitionId: number;
  judges: CompetitionJudge[];
  onChanged: () => Promise<void> | void;
}

const JudgesTab: React.FC<Props> = ({ competitionId, judges, onChanged }) => {
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [addError, setAddError] = useState("");
  const [toRemove, setToRemove] = useState<CompetitionJudge | null>(null);
  const [removeError, setRemoveError] = useState("");

  const add = async (target: CandidateTarget) => {
    setAdding(true);
    setAddError("");
    setNotice("");
    try {
      await organizerApi.addJudge(competitionId, candidateBody(target));
      setNotice(`Đã thêm giám khảo ${target.label}.`);
      setAddOpen(false);
      await onChanged();
    } catch (err) {
      setAddError(errorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const remove = async () => {
    const j = toRemove;
    if (!j) return;
    setRemovingId(j.userId);
    setRemoveError("");
    setNotice("");
    try {
      await organizerApi.removeJudge(competitionId, j.userId);
      setNotice(`Đã xóa ${j.fullName}. Các trận chưa chấm đã trả về chủ giải.`);
      setToRemove(null);
      await onChanged();
    } catch (err) {
      setRemoveError(errorMessage(err)); // stays in the open sheet
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-(--s-4)">
      <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
        <p className="inline-flex items-center gap-(--s-2) text-(length:--text-caption) text-label-secondary">
          <ShieldCheck size={15} className="shrink-0 text-accent" aria-hidden="true" />
          Chỉ các tài khoản Organizer đã xác minh <strong className="text-label">Bậc 2 (Giám khảo)</strong> mới có thể được mời chấm giải.
        </p>
        <button
          type="button"
          onClick={() => {
            setAddOpen((v) => !v);
            setAddError("");
          }}
          aria-expanded={addOpen}
          className={secondaryBtn}
        >
          <UserPlus size={16} aria-hidden="true" />
          Thêm giám khảo
        </button>
      </div>

      {notice && (
        <div role="status" data-toast="success" className="flex items-center gap-(--s-2) rounded-ap-md bg-accent-soft p-(--s-3) text-(length:--text-callout)">
          <CheckCircle2 size={16} className="shrink-0 text-accent" aria-hidden="true" />
          {notice}
        </div>
      )}

      {addOpen && (
        <div className={`${surface} p-(--s-5)`}>
          <div className="space-y-(--s-3)">
            <CandidatePicker
              competitionId={competitionId}
              purpose="judge"
              busy={adding}
              submitLabel="Thêm giám khảo"
              error={addError}
              onPick={(t) => void add(t)}
            />
          </div>
        </div>
      )}

      <div className={`${surface} overflow-hidden`}>
        {judges.length === 0 ? (
          <p className="p-(--s-6) text-center text-label-secondary">Chưa có giám khảo. Chủ giải sẽ tự chấm các trận.</p>
        ) : (
          <ul className="divide-y divide-separator">
            {judges.map((j) => (
              <li key={j.userId} className="flex items-center justify-between gap-(--s-3) px-(--s-5) py-(--s-3)">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-(--s-2)">
                    <p className="truncate font-medium">{j.fullName}</p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
                      <ShieldCheck size={12} aria-hidden="true" />
                      Giám khảo Bậc 2
                    </span>
                  </div>
                  <p className="truncate text-(length:--text-caption) text-label-secondary">
                    <UserCodeTag code={j.userCode} />
                    {j.userCode ? " · " : ""}
                    {j.email}
                    {j.assignedAt ? ` · thêm lúc ${formatDateTime(j.assignedAt)}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setToRemove(j);
                    setRemoveError("");
                  }}
                  disabled={removingId !== null}
                  aria-label={`Xóa giám khảo ${j.fullName}`}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ap-danger hover:bg-ap-danger/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ap-danger/30 disabled:opacity-60"
                >
                  {removingId === j.userId ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {toRemove && (
        <ConfirmSheet
          title={`Xóa giám khảo ${toRemove.fullName}?`}
          message="Các trận chưa chấm của người này sẽ trả về chủ giải."
          confirmLabel="Xóa giám khảo"
          destructive
          busy={removingId !== null}
          error={removeError}
          onConfirm={() => void remove()}
          onCancel={() => setToRemove(null)}
        />
      )}
    </div>
  );
};

export default JudgesTab;
