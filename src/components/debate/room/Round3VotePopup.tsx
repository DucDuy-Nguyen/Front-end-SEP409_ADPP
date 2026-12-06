import React, { useEffect, useRef, useState } from "react";
import { GripHorizontal, Minimize2, Maximize2 } from "lucide-react";

export interface Round3VoteCandidate {
  userId?: string | number | null;
  speakerName?: string | null;
}

interface Round3VotePopupProps {
  roundNumber?: number;
  candidates: Round3VoteCandidate[];
  currentUserId?: string | number | null;
  myNumericUserId?: number | null;
  votes: Record<string, number>;
  selectedSpeakerUserId: number | null;
  selectedSpeakerName: string | null;
  isVoting: boolean;
  onVote: (candidateUserId: number) => void;
}

const POPUP_WIDTH = 440;
const EDGE_MARGIN = 12;

const Round3VotePopup: React.FC<Round3VotePopupProps> = ({
  roundNumber = 3,
  candidates,
  currentUserId,
  myNumericUserId,
  votes,
  selectedSpeakerUserId,
  selectedSpeakerName,
  isVoting,
  onVote,
}) => {
  const popupRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    offsetX: number;
    offsetY: number;
  }>({ dragging: false, offsetX: 0, offsetY: 0 });

  const [isMinimized, setIsMinimized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (typeof window === "undefined") return { x: 24, y: 120 };
    const width = Math.min(POPUP_WIDTH, window.innerWidth - EDGE_MARGIN * 2);
    return {
      x: Math.max(EDGE_MARGIN, Math.round((window.innerWidth - width) / 2)),
      y: Math.max(76, Math.round(window.innerHeight * 0.2)),
    };
  });

  // Keep popup within viewport when window resizes
  useEffect(() => {
    const clampToViewport = () => {
      const el = popupRef.current;
      const width = el?.offsetWidth ?? POPUP_WIDTH;
      const height = el?.offsetHeight ?? 200;
      setPosition((prev) => ({
        x: Math.min(Math.max(EDGE_MARGIN, prev.x), Math.max(EDGE_MARGIN, window.innerWidth - width - EDGE_MARGIN)),
        y: Math.min(Math.max(EDGE_MARGIN, prev.y), Math.max(EDGE_MARGIN, window.innerHeight - height - EDGE_MARGIN)),
      }));
    };
    window.addEventListener("resize", clampToViewport);
    return () => window.removeEventListener("resize", clampToViewport);
  }, []);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!dragStateRef.current.dragging) return;
      const el = popupRef.current;
      const width = el?.offsetWidth ?? POPUP_WIDTH;
      const height = el?.offsetHeight ?? 200;
      const nextX = e.clientX - dragStateRef.current.offsetX;
      const nextY = e.clientY - dragStateRef.current.offsetY;
      setPosition({
        x: Math.min(Math.max(EDGE_MARGIN, nextX), Math.max(EDGE_MARGIN, window.innerWidth - width - EDGE_MARGIN)),
        y: Math.min(Math.max(EDGE_MARGIN, nextY), Math.max(EDGE_MARGIN, window.innerHeight - height - EDGE_MARGIN)),
      });
    };

    const handlePointerUp = () => {
      if (!dragStateRef.current.dragging) return;
      dragStateRef.current.dragging = false;
      setIsDragging(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, []);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore clicks on buttons inside the header
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    dragStateRef.current = {
      dragging: true,
      offsetX: e.clientX - position.x,
      offsetY: e.clientY - position.y,
    };
    setIsDragging(true);
  };

  return (
    <div
      ref={popupRef}
      data-testid="round3-speaker-vote-panel"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        width: isMinimized ? "auto" : `min(${POPUP_WIDTH}px, calc(100vw - 24px))`,
      }}
      className={`fixed z-40 rounded-2xl border-2 border-emerald-500 dark:border-emerald-500/80 bg-emerald-50/95 dark:bg-[#092016]/95 backdrop-blur-md shadow-2xl transition-shadow ${
        isDragging ? "shadow-emerald-500/30 ring-2 ring-emerald-400/70" : "shadow-emerald-900/15"
      }`}
    >
      {/* Draggable header */}
      <div
        onPointerDown={handleHeaderPointerDown}
        title="Giữ và kéo để di chuyển"
        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-t-[14px] ${
          isMinimized ? "rounded-b-[14px]" : "border-b border-emerald-400/50 dark:border-emerald-700/70"
        } bg-emerald-600 dark:bg-emerald-700 text-white select-none touch-none ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal size={15} className="shrink-0 text-emerald-100" aria-hidden="true" />
          <p className="truncate text-[11px] font-bold uppercase tracking-wider text-white">
            Bỏ phiếu người nói Vòng {roundNumber}
          </p>
          {selectedSpeakerName && (
            <span className="shrink-0 inline-flex items-center rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold text-white">
              Đã chốt: {selectedSpeakerName}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setIsMinimized((prev) => !prev)}
          aria-label={isMinimized ? "Mở rộng bảng bỏ phiếu" : "Thu gọn bảng bỏ phiếu"}
          title={isMinimized ? "Mở rộng" : "Thu gọn"}
          className="shrink-0 rounded-lg p-1 text-emerald-50 hover:bg-white/20 transition-colors cursor-pointer"
        >
          {isMinimized ? <Maximize2 size={13} aria-hidden="true" /> : <Minimize2 size={13} aria-hidden="true" />}
        </button>
      </div>

      {/* Body */}
      {!isMinimized && (
        <div className="p-3.5 space-y-2.5">
          <p className="text-[11px] leading-relaxed text-emerald-950/80 dark:text-emerald-100/85">
            Trao đổi với đồng đội và chọn cùng 1 người trong 1 phút chuẩn bị. Hết giờ chưa chọn, hệ thống sẽ tự động random 1 trong 2 người.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {candidates.map((member) => {
              const candidateId = Number(member.userId);
              const myVote = myNumericUserId != null ? votes[String(myNumericUserId)] : undefined;
              const isMyChoice = myVote === candidateId;
              const voteCount = Object.values(votes).filter((v) => Number(v) === candidateId).length;
              const isLockedPick = selectedSpeakerUserId === candidateId;
              const isMe = currentUserId != null && String(member.userId) === String(currentUserId);

              return (
                <button
                  key={candidateId}
                  type="button"
                  disabled={isVoting}
                  onClick={() => onVote(candidateId)}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-all cursor-pointer disabled:opacity-60 ${
                    isLockedPick
                      ? "border-emerald-600 bg-emerald-100 dark:bg-emerald-900/60 ring-2 ring-emerald-500/50"
                      : isMyChoice
                        ? "border-emerald-500 bg-emerald-100/70 dark:bg-emerald-950/70"
                        : "border-emerald-200 dark:border-emerald-800 bg-white dark:bg-[#0D281D] hover:border-emerald-500"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-emerald-50">
                      {member.speakerName || "Thí sinh"} {isMe ? "(Bạn)" : ""}
                    </p>
                    <p className="text-[10px] text-slate-600 dark:text-emerald-200/75">
                      {isLockedPick
                        ? `Đồng thuận 2/2 — Người nói Vòng ${roundNumber}${isMyChoice ? " (Bấm để bỏ chọn)" : ""}`
                        : isMyChoice
                          ? "Bạn đã chọn · Bấm lại để bỏ chọn"
                          : "Bấm để bỏ phiếu"}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      isLockedPick
                        ? "bg-emerald-600 text-white"
                        : voteCount > 0
                          ? "bg-emerald-500 text-white"
                          : "bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200"
                    }`}
                  >
                    {voteCount}/{candidates.length} phiếu
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default Round3VotePopup;

