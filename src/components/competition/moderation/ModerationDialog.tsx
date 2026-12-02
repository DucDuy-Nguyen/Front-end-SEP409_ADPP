import React, { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import DialogError from "../../../pages/organizer/shared/DialogError";
import { dangerBtn, fieldClass, primaryBtn, secondaryBtn } from "../../../pages/organizer/shared/organizerUi";

export type ModerationAction = "block" | "unblock" | "hide" | "unhide" | "blockTopic" | "unblockTopic";
/** The actions on a whole competition (the topic ones have their own endpoints) */
export type CompetitionModerationAction = Exclude<ModerationAction, "blockTopic" | "unblockTopic">;

export const BLOCK_MAX = 1000;
export const HIDE_MAX = 500;
export const TOPIC_BLOCK_MAX = 500;

interface Copy {
  title: string;
  hint: string;
  confirm: string;
  /** Asks for a reason */
  reason?: { label: string; required: boolean; max: number };
  destructive?: boolean;
  done: string;
}

export const MODERATION_COPY: Record<ModerationAction, Copy> = {
  block: {
    title: "Khóa giải đấu này?",
    hint: "Giải sẽ bị ẩn và đóng băng: ban tổ chức không thao tác được, người chơi không đăng ký hay thi đấu được cho đến khi mở khóa.",
    confirm: "Khóa giải",
    reason: { label: "Lý do khóa (ban tổ chức sẽ thấy)", required: true, max: BLOCK_MAX },
    destructive: true,
    done: "Đã khóa giải",
  },
  unblock: {
    title: "Mở khóa giải đấu?",
    hint: "Mọi thứ trở lại như cũ: ban tổ chức và người chơi tiếp tục dùng giải bình thường.",
    confirm: "Mở khóa",
    done: "Đã mở khóa giải",
  },
  hide: {
    title: "Ẩn giải khỏi trang chính?",
    hint: "Giải chỉ biến khỏi trang chính; ban tổ chức và người đã tham gia vẫn dùng bình thường.",
    confirm: "Ẩn giải",
    reason: { label: "Lý do (ban tổ chức sẽ thấy)", required: false, max: HIDE_MAX },
    done: "Đã ẩn giải khỏi trang chính",
  },
  blockTopic: {
    title: "Khóa đề thi này?",
    hint: "Đề sẽ không chọn được cho trận mới và ban tổ chức không sửa hay xóa được đề này. Các trận đã dùng đề không bị ảnh hưởng.",
    confirm: "Khóa đề",
    reason: { label: "Lý do khóa đề (ban tổ chức sẽ thấy)", required: true, max: TOPIC_BLOCK_MAX },
    destructive: true,
    done: "Đã khóa đề thi",
  },
  unblockTopic: {
    title: "Mở khóa đề thi?",
    hint: "Đề lại chọn được cho trận mới.",
    confirm: "Mở khóa",
    done: "Đã mở khóa đề thi",
  },
  unhide: {
    title: "Hiện lại giải trên trang chính?",
    hint: "Giải sẽ xuất hiện lại trong danh sách công khai.",
    confirm: "Hiện lại",
    done: "Đã hiện lại giải",
  },
};

interface Props {
  action: ModerationAction;
  busy: boolean;
  error: string;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}

/** One dialog for block / unblock / hide / unhide. A block needs a reason; a hide may have one. */
const ModerationDialog: React.FC<Props> = ({ action, busy, error, onSubmit, onCancel }) => {
  const copy = MODERATION_COPY[action];
  const [reason, setReason] = useState("");
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const cancel = useRef(onCancel);
  cancel.current = () => {
    if (!busy) onCancel();
  };
  const disabled = busy || Boolean(copy.reason?.required && reason.trim() === "");

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    (areaRef.current ?? cancelRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cancel.current();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="moderation-title"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-(--scrim) p-4 backdrop-blur-sm animate-fade-in motion-reduce:animate-none sm:items-center"
      onClick={(e) => e.target === e.currentTarget && cancel.current()}
    >
      <form
        className="w-full max-w-md space-y-(--s-4) rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-lg"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled) onSubmit(reason.trim());
        }}
      >
        <h2 id="moderation-title" className="text-(length:--text-headline) font-semibold">
          {copy.title}
        </h2>
        <p className="text-(length:--text-callout) text-label-secondary">{copy.hint}</p>
        {copy.reason && (
          <label className="block space-y-1 text-(length:--text-caption) font-medium text-label-secondary">
            <span>
              {copy.reason.label}
              {copy.reason.required && <span className="text-ap-danger"> *</span>}
            </span>
            <textarea
              ref={areaRef}
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, copy.reason!.max))}
              rows={4}
              maxLength={copy.reason.max}
              className={`${fieldClass} h-auto py-(--s-3)`}
            />
            <span className="block text-right tabular-nums" data-testid="reason-count">
              {reason.length}/{copy.reason.max}
            </span>
          </label>
        )}
        <DialogError message={error} />
        <div className="flex flex-col-reverse gap-(--s-2) sm:flex-row sm:justify-end">
          <button ref={cancelRef} type="button" onClick={() => cancel.current()} disabled={busy} className={secondaryBtn}>
            Hủy
          </button>
          <button type="submit" disabled={disabled} className={copy.destructive ? dangerBtn : primaryBtn}>
            {busy && <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {copy.confirm}
          </button>
        </div>
      </form>
    </div>
  );
};

/** Calls the right admin endpoint; the result is the new `moderation`. */
export const runModeration = async (
  api: {
    blockCompetition: (id: number | string, reason: string) => Promise<{ data?: unknown }>;
    unblockCompetition: (id: number | string) => Promise<{ data?: unknown }>;
    hideCompetition: (id: number | string, reason?: string) => Promise<{ data?: unknown }>;
    unhideCompetition: (id: number | string) => Promise<{ data?: unknown }>;
  },
  action: CompetitionModerationAction,
  id: number | string,
  reason: string
) => {
  switch (action) {
    case "block":
      return api.blockCompetition(id, reason);
    case "unblock":
      return api.unblockCompetition(id);
    case "hide":
      return api.hideCompetition(id, reason || undefined);
    default:
      return api.unhideCompetition(id);
  }
};

export default ModerationDialog;
