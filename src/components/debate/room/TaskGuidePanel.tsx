import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, GripHorizontal, Target } from "lucide-react";
import { isLongGuide } from "../../topic/TopicGuides";

export type GuideSide = "pro" | "con";

interface TaskGuidePanelProps {
  /** The side of the current user in this session (from the participant), the one whose task is highlighted. */
  side: GuideSide;
  proGuide?: string | null;
  conGuide?: string | null;
  /** Open at first (the lobby and the preparation minute); folded to its title bar otherwise. */
  defaultOpen?: boolean;
  /** Render as a draggable floating popup (used inside the live debate room so it never covers the chat). */
  floating?: boolean;
  className?: string;
}

const FLOATING_WIDTH = 380;
const EDGE_MARGIN = 12;

const SIDE_LABEL: Record<GuideSide, string> = {
  pro: "Phe Ủng hộ (PRO)",
  con: "Phe Phản đối (CON)",
};

/**
 * "Nhiệm vụ của bạn": the task of the user's side, highlighted, and the other side's task smaller in a fold. It is read
 * from the session, so a side swap shows the new task at once, and both people of a 2v2 team see the same text.
 */
const TaskGuidePanel: React.FC<TaskGuidePanelProps> = ({
  side,
  proGuide,
  conGuide,
  defaultOpen = true,
  floating = false,
  className = "",
}) => {
  const mine = ((side === "pro" ? proGuide : conGuide) ?? "").trim();
  const other = ((side === "pro" ? conGuide : proGuide) ?? "").trim();
  const otherSide: GuideSide = side === "pro" ? "con" : "pro";
  // null: follow `defaultOpen`; the user's own choice wins once made
  const [openChoice, setOpenChoice] = useState<boolean | null>(null);
  const [expanded, setExpanded] = useState(floating);
  const open = openChoice ?? defaultOpen;

  const popupRef = useRef<HTMLElement | null>(null);
  const dragStateRef = useRef<{ dragging: boolean; offsetX: number; offsetY: number }>({
    dragging: false,
    offsetX: 0,
    offsetY: 0,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    if (typeof window === "undefined") return { x: 260, y: 16 };
    const isMobileViewport = window.innerWidth < 1024;
    const width = Math.min(FLOATING_WIDTH, window.innerWidth - EDGE_MARGIN * 2);
    return {
      x: isMobileViewport
        ? EDGE_MARGIN
        : Math.min(
            Math.max(EDGE_MARGIN, Math.round(window.innerWidth * 0.21)),
            Math.max(EDGE_MARGIN, window.innerWidth - width - EDGE_MARGIN)
          ),
      y: isMobileViewport ? 68 : 16,
    };
  });

  useEffect(() => {
    if (!floating) return;
    const clampToViewport = () => {
      const el = popupRef.current;
      const width = el?.offsetWidth ?? FLOATING_WIDTH;
      const height = el?.offsetHeight ?? 140;
      setPosition((prev) => ({
        x: Math.min(Math.max(EDGE_MARGIN, prev.x), Math.max(EDGE_MARGIN, window.innerWidth - width - EDGE_MARGIN)),
        y: Math.min(Math.max(EDGE_MARGIN, prev.y), Math.max(EDGE_MARGIN, window.innerHeight - height - EDGE_MARGIN)),
      }));
    };
    window.addEventListener("resize", clampToViewport);
    return () => window.removeEventListener("resize", clampToViewport);
  }, [floating]);

  useEffect(() => {
    if (!floating) return;
    const handlePointerMove = (e: PointerEvent) => {
      if (!dragStateRef.current.dragging) return;
      const el = popupRef.current;
      const width = el?.offsetWidth ?? FLOATING_WIDTH;
      const height = el?.offsetHeight ?? 140;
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
  }, [floating]);

  if (!mine && !other) return null;
  const long = isLongGuide(mine);
  const isPro = side === "pro";

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!floating) return;
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    dragStateRef.current = {
      dragging: true,
      offsetX: e.clientX - position.x,
      offsetY: e.clientY - position.y,
    };
    setIsDragging(true);
  };

  if (floating) {
    return (
      <section
        ref={popupRef}
        data-testid="task-guide-panel"
        data-side={side}
        aria-label="Nhiệm vụ của bạn"
        style={{
          left: `${position.x}px`,
          top: `${position.y}px`,
          width: open ? `min(${FLOATING_WIDTH}px, calc(100vw - 24px))` : "auto",
          maxWidth: "calc(100vw - 24px)",
        }}
        className={`fixed z-30 rounded-2xl border backdrop-blur-md shadow-xl transition-shadow ${
          isPro
            ? "border-blue-300 dark:border-blue-700/80 bg-white/95 dark:bg-[#0F1726]/95"
            : "border-rose-300 dark:border-rose-700/80 bg-white/95 dark:bg-[#0F1726]/95"
        } ${isDragging ? "ring-2 ring-[#0B5ED7]/40 shadow-2xl" : ""} ${className}`}
      >
        <div
          onPointerDown={handleHeaderPointerDown}
          title="Giữ và kéo để di chuyển"
          className={`flex items-center justify-between gap-2 px-3 py-2 select-none touch-none ${
            open ? "rounded-t-2xl border-b" : "rounded-2xl"
          } ${
            isPro
              ? "bg-blue-50/90 dark:bg-blue-950/50 border-blue-200/80 dark:border-blue-800/60"
              : "bg-rose-50/90 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-800/60"
          } ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
        >
          <span className="flex items-center gap-1.5 text-xs font-semibold min-w-0">
            <GripHorizontal size={14} className="shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <Target size={14} className={`shrink-0 ${isPro ? "text-accent" : "text-ap-danger"}`} aria-hidden="true" />
            <span className="truncate text-slate-800 dark:text-slate-100">Nhiệm vụ của bạn</span>
            <span className="shrink-0 font-normal text-slate-500 dark:text-slate-400">· {SIDE_LABEL[side]}</span>
          </span>
          <button
            type="button"
            data-testid="task-guide-toggle"
            aria-expanded={open}
            aria-label={open ? "Thu gọn nhiệm vụ" : "Mở rộng nhiệm vụ"}
            title={open ? "Thu gọn" : "Mở rộng"}
            onClick={() => setOpenChoice(!open)}
            className="shrink-0 rounded-lg p-1 text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            {open ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
          </button>
        </div>

        {open && (
          <div className="space-y-2.5 px-3.5 py-3">
            {mine && (
              <div>
                <p
                  data-testid="task-guide-mine"
                  className={`whitespace-pre-line text-xs font-medium leading-relaxed text-slate-800 dark:text-slate-100 ${
                    long && !expanded ? "line-clamp-3" : ""
                  }`}
                >
                  {mine}
                </p>
                {long && (
                  <button
                    type="button"
                    data-testid="task-guide-mine-toggle"
                    aria-expanded={expanded}
                    onClick={() => setExpanded((v) => !v)}
                    className="mt-1 inline-flex cursor-pointer items-center text-[11px] font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:underline"
                  >
                    {expanded ? "Thu gọn" : "Xem thêm"}
                  </button>
                )}
              </div>
            )}

            {other && (
              <details data-testid="task-guide-other" className="group text-[11px] text-slate-500 dark:text-slate-400">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium hover:text-slate-800 dark:hover:text-slate-200">
                  <ChevronDown size={13} className="transition-transform group-open:rotate-180" aria-hidden="true" />
                  <span>Nhiệm vụ của {SIDE_LABEL[otherSide]}</span>
                </summary>
                <p className="mt-1 whitespace-pre-line leading-relaxed">{other}</p>
              </details>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      data-testid="task-guide-panel"
      data-side={side}
      aria-label="Nhiệm vụ của bạn"
      className={`rounded-ap-lg border ${
        isPro ? "border-accent/40 bg-accent-soft" : "border-ap-danger/40 bg-ap-danger/10"
      } ${className}`}
    >
      <button
        type="button"
        data-testid="task-guide-toggle"
        aria-expanded={open}
        onClick={() => setOpenChoice(!open)}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-(--s-3) rounded-ap-lg px-(--s-4) text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
      >
        <span className="flex items-center gap-(--s-2) text-(length:--text-callout) font-semibold">
          <Target size={16} className={isPro ? "text-accent" : "text-ap-danger"} aria-hidden="true" />
          <span>Nhiệm vụ của bạn</span>
          <span className="font-normal text-label-secondary">· {SIDE_LABEL[side]}</span>
        </span>
        {open ? (
          <ChevronUp size={16} className="text-label-secondary" aria-hidden="true" />
        ) : (
          <ChevronDown size={16} className="text-label-secondary" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="space-y-(--s-3) px-(--s-4) pb-(--s-4)">
          {mine && (
            <div>
              <p
                data-testid="task-guide-mine"
                className={`whitespace-pre-line text-(length:--text-body) font-medium leading-(--leading-body) text-label ${
                  long && !expanded ? "line-clamp-3" : ""
                }`}
              >
                {mine}
              </p>
              {long && (
                <button
                  type="button"
                  data-testid="task-guide-mine-toggle"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((v) => !v)}
                  className="mt-(--s-1) inline-flex min-h-8 cursor-pointer items-center text-(length:--text-caption) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:underline"
                >
                  {expanded ? "Thu gọn" : "Xem thêm"}
                </button>
              )}
            </div>
          )}

          {other && (
            <details data-testid="task-guide-other" className="group text-(length:--text-caption) text-label-secondary">
              <summary className="flex min-h-8 cursor-pointer list-none items-center gap-(--s-2) font-medium hover:text-label focus-visible:outline-none focus-visible:underline">
                <ChevronDown size={14} className="transition-transform group-open:rotate-180" aria-hidden="true" />
                <span>Nhiệm vụ của {SIDE_LABEL[otherSide]}</span>
              </summary>
              <p className="mt-(--s-1) whitespace-pre-line leading-(--leading-body)">{other}</p>
            </details>
          )}
        </div>
      )}
    </section>
  );
};

export default TaskGuidePanel;
