import React, { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Lock, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import competitionApi from "../../../../api/competitionApi";
import AppToast from "../../../../components/common/AppToast";
import { useNotificationCreated } from "../../../../hooks/useNotificationCreated";
import type { CompetitionDetail } from "../../../../types";
import { TOPIC_LIMITS, type CompetitionTopicDifficulty, type CompetitionTopicDto, type CompetitionTopicSet } from "../../../../types/competitionTopic.types";
import { difficultyLabel, groupTopicsByRound } from "../../../../utils/competitionTopics";
import ConfirmSheet from "../../shared/ConfirmSheet";
import DialogError from "../../shared/DialogError";
import { badge, dangerBtn, errorMessage, fieldClass, primaryBtn, secondaryBtn, surface } from "../../shared/organizerUi";

interface Props {
  competition: CompetitionDetail;
  isOwner: boolean;
}

const Counter: React.FC<{ value: string; max: number }> = ({ value, max }) => (
  <span className="block text-right text-(length:--text-caption) tabular-nums text-label-tertiary">
    {value.length}/{max}
  </span>
);

export interface TopicFormValues {
  title: string;
  description: string;
  proGuide: string;
  conGuide: string;
  difficulty: CompetitionTopicDifficulty;
  roundNumber: number | null;
}

interface FormProps {
  policyText: string;
  editing: CompetitionTopicDto | null;
  onSubmit: (data: TopicFormValues) => Promise<void> | void;
  onClose: () => void;
  error: string;
  busy: boolean;
}

/** Add or edit one topic. The policy is ticked again every time: nothing is remembered from the last save. */
export const TopicForm: React.FC<FormProps> = ({ policyText, editing, onSubmit, onClose, error, busy }) => {
  const [title, setTitle] = useState(editing?.title ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [proGuide, setProGuide] = useState(editing?.proGuide ?? "");
  const [conGuide, setConGuide] = useState(editing?.conGuide ?? "");
  const [difficulty, setDifficulty] = useState<CompetitionTopicDifficulty>(((editing?.difficulty as CompetitionTopicDifficulty) || "Medium") as CompetitionTopicDifficulty);
  const [round, setRound] = useState(editing?.roundNumber != null ? String(editing.roundNumber) : "");
  const [accepted, setAccepted] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);
  const close = useRef(onClose);
  close.current = () => {
    if (!busy) onClose();
  };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  const canSave = !busy && accepted && title.trim() !== "";
  const label = "block space-y-1 text-(length:--text-caption) font-medium text-label-secondary";
  const area = `${fieldClass} h-auto py-(--s-3)`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-form-title"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm animate-fade-in motion-reduce:animate-none sm:items-center"
      onClick={(e) => e.target === e.currentTarget && close.current()}
    >
      <form
        className="max-h-[90vh] w-full max-w-lg space-y-(--s-4) overflow-y-auto rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg"
        onSubmit={(e) => {
          e.preventDefault();
          if (!canSave) return;
          void onSubmit({
            title: title.trim(),
            description: description.trim(),
            proGuide: proGuide.trim(),
            conGuide: conGuide.trim(),
            difficulty,
            roundNumber: round === "" ? null : Number(round),
          });
        }}
      >
        <h2 id="topic-form-title" className="text-(length:--text-headline) font-semibold">
          {editing ? "Sửa đề thi" : "Thêm đề thi"}
        </h2>

        <label className={label}>
          <span>
            Tên đề<span className="text-ap-danger"> *</span>
          </span>
          <input ref={firstRef} value={title} maxLength={TOPIC_LIMITS.title} onChange={(e) => setTitle(e.target.value)} className={fieldClass} />
          <Counter value={title} max={TOPIC_LIMITS.title} />
        </label>

        <label className={label}>
          Mô tả
          <textarea value={description} maxLength={TOPIC_LIMITS.description} onChange={(e) => setDescription(e.target.value)} rows={4} className={area} />
          <Counter value={description} max={TOPIC_LIMITS.description} />
        </label>

        <div className="grid gap-(--s-4) sm:grid-cols-2">
          <label className={label}>
            Hướng dẫn phe Ủng hộ
            <textarea value={proGuide} maxLength={TOPIC_LIMITS.guide} onChange={(e) => setProGuide(e.target.value)} rows={3} className={area} />
            <Counter value={proGuide} max={TOPIC_LIMITS.guide} />
          </label>
          <label className={label}>
            Hướng dẫn phe Phản đối
            <textarea value={conGuide} maxLength={TOPIC_LIMITS.guide} onChange={(e) => setConGuide(e.target.value)} rows={3} className={area} />
            <Counter value={conGuide} max={TOPIC_LIMITS.guide} />
          </label>
        </div>

        <div className="grid gap-(--s-4) sm:grid-cols-2">
          <label className={label}>
            Độ khó
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as CompetitionTopicDifficulty)} className={fieldClass}>
              <option value="Easy">Dễ</option>
              <option value="Medium">Trung bình</option>
              <option value="Hard">Khó</option>
            </select>
          </label>
          <label className={label}>
            Vòng (không bắt buộc)
            <select value={round} onChange={(e) => setRound(e.target.value)} className={fieldClass}>
              <option value="">Dùng cho mọi vòng</option>
              {Array.from({ length: TOPIC_LIMITS.rounds }, (_, i) => i + 1).map((r) => (
                <option key={r} value={r}>
                  Vòng {r}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex cursor-pointer items-start gap-(--s-3) rounded-ap-md bg-canvas-secondary p-(--s-3) text-(length:--text-callout)">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 cursor-pointer" />
          <span data-testid="policy-text" className="min-w-0 whitespace-pre-line">
            {policyText}
          </span>
        </label>

        <DialogError message={error} />
        <div className="flex flex-col-reverse gap-(--s-2) sm:flex-row sm:justify-end">
          <button type="button" onClick={() => close.current()} disabled={busy} className={secondaryBtn}>
            Hủy
          </button>
          <button type="submit" disabled={!canSave} className={primaryBtn}>
            {busy && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            Lưu
          </button>
        </div>
      </form>
    </div>
  );
};

/** One topic as a card; a block by an admin and the "used" lock show as badges. */
export const TopicCard: React.FC<{ topic: CompetitionTopicDto; actions?: React.ReactNode }> = ({ topic, actions }) => (
  <li data-testid="topic-card" className="space-y-(--s-2) rounded-ap-lg bg-canvas-secondary p-(--s-4)">
    <div className="flex flex-wrap items-start justify-between gap-(--s-2)">
      <div className="min-w-0 space-y-1">
        <p className="font-medium">{topic.title}</p>
        <div className="flex flex-wrap items-center gap-(--s-2)">
          <span className={`${badge} bg-elevated text-label-secondary`}>{difficultyLabel(topic.difficulty)}</span>
          {topic.isLocked && (
            <span className={`${badge} bg-elevated text-label-secondary`}>
              <Lock size={12} aria-hidden="true" /> Đã dùng cho {topic.usedInMatches} trận
            </span>
          )}
          {topic.isBlockedByAdmin && <span className={`${badge} bg-ap-danger/10 text-ap-danger`}>Bị quản trị viên khóa</span>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 gap-(--s-2)">{actions}</div>}
    </div>
    {topic.description && <p className="line-clamp-2 text-(length:--text-callout) text-label-secondary">{topic.description}</p>}
    {topic.isBlockedByAdmin && topic.adminBlockReason && <p className="text-(length:--text-callout) text-ap-danger">Lý do: {topic.adminBlockReason}</p>}
  </li>
);

/** "Đề thi": the competition's own set of topics. The owner writes them; judges only look. */
const TopicsTab: React.FC<Props> = ({ competition, isOwner }) => {
  const id = competition.competitionId;
  const [set, setSet] = useState<CompetitionTopicSet | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState<{ editing: CompetitionTopicDto | null } | null>(null);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<CompetitionTopicDto | null>(null);
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await competitionApi.getTopics(id);
      if (res?.success && res.data) setSet(res.data);
      else setError(res?.message || "Không tải được bộ đề.");
    } catch (err) {
      setError(errorMessage(err, "Không tải được bộ đề."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  // An admin blocked a topic of this competition while the tab is open
  useNotificationCreated((n) => {
    if (n.type === "COMPETITION_TOPIC_BLOCKED" && Number((n.data as { competitionId?: unknown } | null)?.competitionId) === id) void load();
  });

  const canManage = Boolean(isOwner && set?.canManage);
  const topics = set?.topics ?? [];
  const full = set ? topics.length >= set.maxTopics : false;

  const save = async (data: TopicFormValues) => {
    if (!form) return;
    setBusy(true);
    setFormError("");
    const body = {
      title: data.title,
      description: data.description || undefined,
      proGuide: data.proGuide || undefined,
      conGuide: data.conGuide || undefined,
      difficulty: data.difficulty,
      category: form.editing?.category || undefined,
      roundNumber: data.roundNumber,
      acceptPolicy: true as const,
    };
    try {
      if (form.editing) await competitionApi.updateTopic(id, form.editing.topicId, body);
      else await competitionApi.createTopic(id, body);
    } catch (err) {
      setFormError(errorMessage(err, "Không lưu được đề."));
      setBusy(false);
      if ((err as { status?: number })?.status === 409) void load();
      return;
    }
    setBusy(false);
    setForm(null);
    setToast(form.editing ? "Đã lưu đề thi" : "Đã thêm đề thi");
    await load();
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    setFormError("");
    try {
      await competitionApi.deleteTopic(id, deleting.topicId);
    } catch (err) {
      setFormError(errorMessage(err, "Không xóa được đề."));
      setBusy(false);
      if ((err as { status?: number })?.status === 409) void load();
      return;
    }
    setBusy(false);
    setDeleting(null);
    setToast("Đã xóa đề thi");
    await load();
  };

  if (loading) {
    return (
      <div role="status" className="flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary">
        <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Đang tải...
      </div>
    );
  }

  if (!set) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
        <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
        <span className="min-w-0 flex-1">{error || "Không tải được bộ đề."}</span>
        <button type="button" onClick={() => void load()} className={secondaryBtn}>
          <RefreshCw size={14} aria-hidden="true" /> Thử lại
        </button>
      </div>
    );
  }

  const groups = groupTopicsByRound(topics);

  return (
    <div className="space-y-(--s-5)">
      <div className="flex flex-wrap items-center justify-between gap-(--s-3)">
        <div>
          <h2 className="text-(length:--text-headline) font-semibold">Đề thi của giải</h2>
          <p className="text-(length:--text-callout) tabular-nums text-label-secondary">
            {topics.length}/{set.maxTopics} đề
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setFormError("");
              setForm({ editing: null });
            }}
            disabled={full}
            title={full ? `Mỗi giải tối đa ${set.maxTopics} đề` : undefined}
            className={primaryBtn}
          >
            <Plus size={16} aria-hidden="true" /> Thêm đề
          </button>
        )}
      </div>

      {!set.canManage && set.manageBlockedReason && (
        <div role="note" data-testid="topics-blocked" className="rounded-ap-md bg-ap-warning/15 p-(--s-4) text-(length:--text-callout)">
          {set.manageBlockedReason}
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center gap-(--s-2) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
          {error}
        </div>
      )}

      {topics.length === 0 ? (
        <div className={`${surface} p-(--s-7) text-center text-(length:--text-callout) text-label-secondary`}>Giải chưa có đề thi nào.</div>
      ) : (
        groups.map((g) => (
          <section key={g.label} aria-label={g.label} className="space-y-(--s-3)">
            <h3 className="text-(length:--text-callout) font-semibold text-label-secondary">{g.label}</h3>
            <ul className="grid gap-(--s-3) md:grid-cols-2">
              {g.topics.map((t) => (
                <TopicCard
                  key={t.topicId}
                  topic={t}
                  actions={
                    canManage && !t.isLocked && !t.isBlockedByAdmin ? (
                      <>
                        <button
                          type="button"
                          aria-label={`Sửa ${t.title}`}
                          onClick={() => {
                            setFormError("");
                            setForm({ editing: t });
                          }}
                          className={`${secondaryBtn} !px-3`}
                        >
                          <Pencil size={14} aria-hidden="true" /> Sửa
                        </button>
                        <button
                          type="button"
                          aria-label={`Xóa ${t.title}`}
                          onClick={() => {
                            setFormError("");
                            setDeleting(t);
                          }}
                          className={`${dangerBtn} !px-3`}
                        >
                          <Trash2 size={14} aria-hidden="true" /> Xóa
                        </button>
                      </>
                    ) : null
                  }
                />
              ))}
            </ul>
          </section>
        ))
      )}

      {form && <TopicForm policyText={set.policyText} editing={form.editing} onSubmit={save} onClose={() => setForm(null)} error={formError} busy={busy} />}
      {deleting && (
        <ConfirmSheet
          title="Xóa đề thi này?"
          message={`"${deleting.title}" sẽ bị xóa khỏi bộ đề. Thao tác này không hoàn tác được.`}
          confirmLabel="Xóa đề"
          destructive
          busy={busy}
          error={formError}
          onConfirm={() => void remove()}
          onCancel={() => setDeleting(null)}
        />
      )}
      {toast && <AppToast message={toast} onClose={() => setToast("")} />}
    </div>
  );
};

export default TopicsTab;
