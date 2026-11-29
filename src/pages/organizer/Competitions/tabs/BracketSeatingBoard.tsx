import React, { useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  type DropAnimation,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { AlertCircle, Search, Shuffle, Trash2, Wand2, X } from "lucide-react";
import competitionApi from "../../../../api/competitionApi";
import { EntrantAvatar } from "../../../../components/competition/bracket/BracketMatchCard";
import { matchTop } from "../../../../components/competition/bracket/bracketUtils";
import {
  canSave,
  clearDraft,
  emptyMatches,
  emptySeats,
  keyOf,
  loadDraft,
  matchCount,
  randomSeats,
  saveDraft,
  seatsToBody,
  unplaced,
  type Seats,
} from "../../../../components/competition/bracket/seating";
import type { Bracket, BracketEntrant } from "../../../../types";
import ConfirmSheet from "../../shared/ConfirmSheet";
import { errorMessage, fieldClass, primaryBtn, secondaryBtn } from "../../shared/organizerUi";

interface Props {
  competitionId: number;
  /** The preview bracket: size and entrants. */
  bracket: Bracket;
  /** Seats to start from (after "Xếp lại sơ đồ"); otherwise the draft or empty. */
  initialSeats?: Seats | null;
  onSaved: (message: string) => void;
}

// Geometry of the seating tree (px)
const COL_W = 248;
const COL_GAP = 40;
const SEAT_H = 48;
const CARD_HEAD = 28;
const CARD_H = CARD_HEAD + SEAT_H * 2 + 1;
const UNIT = CARD_H + 20;
const BOX_H = 84;

const sideOf = (seat: number) => (seat % 2 === 0 ? "PRO" : "CON");
const matchOf = (seat: number) => Math.floor(seat / 2) + 1;

const prefersReducedMotion = () => {
  try {
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  } catch {
    return false;
  }
};

/** Gentle spring when a card lands. */
const springDrop: DropAnimation = { duration: 280, easing: "cubic-bezier(0.34, 1.56, 0.64, 1)" };

const EntrantChip: React.FC<{ entrant: BracketEntrant; isTeam: boolean; lifted?: boolean }> = ({ entrant, isTeam, lifted }) => (
  <div
    className={`flex min-h-12 items-center gap-(--s-3) rounded-ap-md bg-elevated px-(--s-3) py-(--s-2) transition-[transform,box-shadow] duration-(--t-fast) ease-ap ${
      lifted ? "scale-[1.04] shadow-ap-lg motion-reduce:scale-100" : "shadow-ap-sm"
    }`}
  >
    <EntrantAvatar entrant={entrant} isTeam={isTeam} size={30} />
    <div className="min-w-0">
      <p className="truncate text-(length:--text-callout) font-medium">{entrant.displayName}</p>
      {isTeam && entrant.members?.length > 0 && (
        <p className="truncate text-(length:--text-caption) text-label-secondary">{entrant.members.map((m) => m.displayName).join(" · ")}</p>
      )}
    </div>
  </div>
);

/** An entrant waiting in the list. */
const PoolItem: React.FC<{ entrant: BracketEntrant; isTeam: boolean }> = ({ entrant, isTeam }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `e:${keyOf(entrant)}`, data: { entrant } });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      {...listeners}
      {...attributes}
      aria-label={`${entrant.displayName}, kéo để xếp vào sơ đồ`}
      className={`cursor-grab touch-none rounded-ap-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 active:cursor-grabbing ${isDragging ? "opacity-30" : ""}`}
    >
      <EntrantChip entrant={entrant} isTeam={isTeam} />
    </li>
  );
};

/** One first-round seat: a drop target, and draggable when someone sits in it. */
const SeatSlot: React.FC<{ index: number; entrant: BracketEntrant | null; isTeam: boolean; onClear: () => void }> = ({ index, entrant, isTeam, onClear }) => {
  const drop = useDroppable({ id: `seat:${index}` });
  const drag = useDraggable({ id: `s:${index}`, data: { entrant }, disabled: !entrant });
  const side = sideOf(index);
  const label = `Trận ${matchOf(index)} – ${side}`;

  return (
    <div
      ref={drop.setNodeRef}
      data-testid={`seat-${index}`}
      className={`relative flex items-center gap-(--s-2) px-(--s-2) transition-[background-color,box-shadow] duration-(--t-fast) ease-ap ${
        drop.isOver ? "bg-accent-soft ring-2 ring-inset ring-accent" : ""
      }`}
      style={{ height: SEAT_H }}
    >
      <span className={`w-8 shrink-0 text-[10px] font-semibold tracking-wide ${side === "PRO" ? "text-accent" : "text-ap-danger"}`} aria-hidden="true">
        {side}
      </span>
      {entrant ? (
        <>
          <div
            ref={drag.setNodeRef}
            {...drag.listeners}
            {...drag.attributes}
            aria-label={`${entrant.displayName} ở ${label}, kéo để đổi chỗ`}
            style={{ transform: CSS.Translate.toString(drag.transform) }}
            className={`flex min-w-0 flex-1 cursor-grab touch-none items-center gap-(--s-2) rounded-ap-sm py-1 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 active:cursor-grabbing ${
              drag.isDragging ? "opacity-30" : "animate-fade-in motion-reduce:animate-none"
            }`}
          >
            <EntrantAvatar entrant={entrant} isTeam={isTeam} size={26} />
            <span className="truncate text-(length:--text-callout)">{entrant.displayName}</span>
          </div>
          <button
            type="button"
            onClick={onClear}
            aria-label={`Bỏ ${entrant.displayName} khỏi ${label}`}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-label-tertiary hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </>
      ) : (
        <span className="flex h-9 flex-1 items-center rounded-ap-sm border border-dashed border-label-tertiary/60 px-(--s-2) text-(length:--text-caption) text-label-tertiary">
          <span className="sr-only">{label}: trống, </span>BYE · Miễn đấu
        </span>
      )}
    </div>
  );
};

const BracketSeatingBoard: React.FC<Props> = ({ competitionId, bracket, initialSeats, onSaved }) => {
  const size = bracket.bracketSize;
  const entrants = useMemo(() => bracket.entrants ?? [], [bracket.entrants]);
  const isTeam = bracket.competitionType === "TEAM";

  const [seats, setSeats] = useState<Seats>(() => initialSeats ?? loadDraft(competitionId, entrants, size) ?? emptySeats(size));
  const [search, setSearch] = useState("");
  const [dragging, setDragging] = useState<BracketEntrant | null>(null);
  const [announce, setAnnounce] = useState("");
  const [confirm, setConfirm] = useState<"save" | "auto" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Keep a draft while seating
  useEffect(() => {
    saveDraft(competitionId, entrants, seats);
  }, [competitionId, entrants, seats]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor));

  const waiting = unplaced(entrants, seats);
  const shown = search.trim()
    ? waiting.filter((e) => `${e.displayName} ${e.members?.map((m) => m.displayName).join(" ") ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()))
    : waiting;
  const empties = emptyMatches(seats);
  const ready = canSave(entrants, seats);
  const pool = useDroppable({ id: "pool" });

  const place = (entrant: BracketEntrant, seat: number) => setAnnounce(`Đã đặt ${entrant.displayName} vào trận ${matchOf(seat)} – ${sideOf(seat)}`);

  const onDragStart = (e: DragStartEvent) => setDragging((e.active.data.current?.entrant as BracketEntrant) ?? null);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    const from = String(active.id);
    const to = over ? String(over.id) : null;
    const entrant = active.data.current?.entrant as BracketEntrant | undefined;
    if (!entrant) return;
    setError("");

    if (from.startsWith("e:")) {
      if (!to?.startsWith("seat:")) return;
      const j = Number(to.slice(5));
      const displaced = seats[j];
      setSeats((prev) => {
        const next = [...prev];
        next[j] = entrant; // whoever sat there goes back to the list
        return next;
      });
      setAnnounce(
        `Đã đặt ${entrant.displayName} vào trận ${matchOf(j)} – ${sideOf(j)}${displaced ? `. Đã trả ${displaced.displayName} về danh sách` : ""}`
      );
      return;
    }

    const i = Number(from.slice(2));
    if (to?.startsWith("seat:")) {
      const j = Number(to.slice(5));
      if (i === j) return;
      setSeats((prev) => {
        const next = [...prev];
        [next[i], next[j]] = [next[j], next[i]];
        return next;
      });
      place(entrant, j);
    } else {
      // Dropped on the list or outside the bracket: back to the list
      setSeats((prev) => prev.map((s, k) => (k === i ? null : s)));
      setAnnounce(`Đã trả ${entrant.displayName} về danh sách`);
    }
  };

  const clearSeat = (i: number) => {
    const e = seats[i];
    setSeats((prev) => prev.map((s, k) => (k === i ? null : s)));
    if (e) setAnnounce(`Đã trả ${e.displayName} về danh sách`);
  };

  const shuffleAll = () => {
    setSeats(randomSeats(entrants, size));
    setError("");
    setAnnounce("Đã xếp ngẫu nhiên tất cả người tham gia");
  };

  const clearAll = () => {
    setSeats(emptySeats(size));
    setError("");
    setAnnounce("Đã trả mọi người về danh sách");
  };

  const submit = async (manual: boolean) => {
    setBusy(true);
    setError("");
    try {
      await (manual ? competitionApi.generateBracket(competitionId, seatsToBody(seats)) : competitionApi.generateBracket(competitionId));
      clearDraft(competitionId);
      setConfirm(null);
      onSaved("Đã tạo sơ đồ thi đấu");
    } catch (err) {
      setError(errorMessage(err, "Không tạo được sơ đồ."));
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  // Round 2 preview: a match with one person sends them straight through
  const advancer = (k: number) => {
    const a = seats[2 * k];
    const b = seats[2 * k + 1];
    return a && !b ? a : b && !a ? b : null;
  };
  const rounds = Math.max(1, Math.round(Math.log2(size)));
  const treeH = matchCount(seats) * UNIT - 20;
  const hint = waiting.length > 0 ? `Còn ${waiting.length} người chưa xếp` : empties.length > 0 ? `Trận ${empties.join(", ")} đang trống cả 2 ô` : "Sơ đồ đã sẵn sàng";

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(null)}
      accessibility={{
        screenReaderInstructions: {
          draggable: "Nhấn Space để nhấc. Dùng phím mũi tên để di chuyển, Space để đặt, Esc để hủy.",
        },
        announcements: {
          onDragStart: ({ active }) => `Đã nhấc ${(active.data.current?.entrant as BracketEntrant | undefined)?.displayName ?? ""}`,
          onDragOver: ({ over }) =>
            over?.id && String(over.id).startsWith("seat:") ? `Đang ở trên trận ${matchOf(Number(String(over.id).slice(5)))} – ${sideOf(Number(String(over.id).slice(5)))}` : undefined,
          onDragEnd: () => undefined,
          onDragCancel: () => "Đã hủy kéo",
        },
      }}
    >
      <p aria-live="polite" role="status" className="sr-only">
        {announce}
      </p>

      <div className="grid grid-cols-1 gap-(--s-5) lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* Waiting list */}
        <section
          ref={pool.setNodeRef}
          aria-labelledby="pool-title"
          className={`space-y-(--s-3) self-start rounded-ap-xl bg-canvas-secondary p-(--s-4) transition-shadow duration-(--t-fast) lg:sticky lg:top-20 ${
            pool.isOver ? "ring-2 ring-accent" : ""
          }`}
        >
          <div className="flex items-baseline justify-between gap-(--s-2)">
            <h3 id="pool-title" className="font-semibold">
              Người tham gia chưa xếp
            </h3>
            <span className="text-(length:--text-caption) tabular-nums text-label-secondary" data-testid="pool-count">
              Còn {waiting.length} người chưa xếp
            </span>
          </div>
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-(--s-3) top-1/2 -translate-y-1/2 text-label-tertiary" aria-hidden="true" />
            <label htmlFor="pool-search" className="sr-only">
              Tìm người tham gia
            </label>
            <input id="pool-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo tên" className={`${fieldClass} bg-elevated pl-(--s-7)`} />
          </div>
          {waiting.length === 0 ? (
            <p className="py-(--s-4) text-center text-(length:--text-callout) text-label-secondary">Đã xếp hết mọi người.</p>
          ) : shown.length === 0 ? (
            <p className="py-(--s-4) text-center text-(length:--text-callout) text-label-secondary">Không tìm thấy.</p>
          ) : (
            <ul className="max-h-[60vh] space-y-(--s-2) overflow-y-auto p-1">
              {shown.map((e) => (
                <PoolItem key={keyOf(e)} entrant={e} isTeam={isTeam} />
              ))}
            </ul>
          )}
        </section>

        {/* Seating tree */}
        <section aria-label="Sơ đồ đang xếp" className="min-w-0">
          <div className="overflow-x-auto pb-(--s-4)">
            <div className="relative flex pt-(--s-2)" style={{ gap: COL_GAP, width: rounds * COL_W + (rounds - 1) * COL_GAP }}>
              {Array.from({ length: rounds }).map((_, ri) => {
                const matches = matchCount(seats) / 2 ** ri;
                return (
                  <div key={ri} className="shrink-0" style={{ width: COL_W }}>
                    <p className="mb-(--s-3) text-(length:--text-callout) font-semibold">
                      {matches === 1 ? "Chung kết" : matches === 2 ? "Bán kết" : matches === 4 ? "Tứ kết" : `Vòng ${ri + 1}`}
                    </p>
                    <div className="relative" style={{ height: treeH }}>
                      {Array.from({ length: matches }).map((__, k) => {
                        if (ri === 0) {
                          const bothEmpty = !seats[2 * k] && !seats[2 * k + 1];
                          const solo = advancer(k);
                          return (
                            <div
                              key={k}
                              role="group"
                              aria-label={`Trận ${k + 1}`}
                              className={`absolute inset-x-0 overflow-hidden rounded-ap-lg bg-elevated shadow-ap-sm transition-shadow duration-(--t-base) ${bothEmpty ? "ring-2 ring-ap-danger" : ""}`}
                              style={{ top: matchTop(0, k, UNIT), height: CARD_H }}
                            >
                              <div className="flex items-center justify-between px-(--s-3) text-(length:--text-caption)" style={{ height: CARD_HEAD }}>
                                <span className="text-label-tertiary">Trận {k + 1}</span>
                                {bothEmpty ? (
                                  <span className="font-medium text-ap-danger">Mỗi trận cần ít nhất 1 người</span>
                                ) : solo ? (
                                  <span className="font-medium text-accent">Đi thẳng vào vòng 2</span>
                                ) : null}
                              </div>
                              <div className="divide-y divide-separator border-t border-separator">
                                {[2 * k, 2 * k + 1].map((i) => (
                                  <SeatSlot key={i} index={i} entrant={seats[i]} isTeam={isTeam} onClear={() => clearSeat(i)} />
                                ))}
                              </div>
                            </div>
                          );
                        }
                        // Later rounds: who goes straight through (round 2), or a waiting frame
                        const sources = ri === 1 ? [advancer(2 * k), advancer(2 * k + 1)] : [null, null];
                        return (
                          <div
                            key={k}
                            className="absolute inset-x-0 flex flex-col justify-center divide-y divide-dashed divide-separator rounded-ap-lg border border-dashed border-separator px-(--s-3)"
                            style={{ top: matchTop(ri, k, UNIT) + (CARD_H - BOX_H) / 2, height: BOX_H }}
                          >
                            {sources.map((e, n) => (
                              <p key={n} className="flex h-1/2 items-center gap-(--s-2) truncate text-(length:--text-caption)">
                                {e ? (
                                  <>
                                    <EntrantAvatar entrant={e} isTeam={isTeam} size={22} />
                                    <span className="truncate text-label">{e.displayName}</span>
                                  </>
                                ) : (
                                  <span className="italic text-label-tertiary">Chờ người thắng</span>
                                )}
                              </p>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Actions, kept in reach at the bottom */}
      <div className="sticky bottom-(--s-4) z-20 mt-(--s-5) space-y-(--s-2) rounded-ap-xl bg-elevated/85 p-(--s-3) shadow-ap-lg backdrop-blur-xl backdrop-saturate-150">
        {error && (
          <p role="alert" className="flex items-center gap-(--s-2) px-(--s-2) text-(length:--text-callout) text-ap-danger">
            <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-(--s-2)">
          <button type="button" onClick={shuffleAll} disabled={busy || entrants.length === 0} className={secondaryBtn}>
            <Shuffle size={16} aria-hidden="true" /> Xếp ngẫu nhiên
          </button>
          <button type="button" onClick={clearAll} disabled={busy} className={secondaryBtn}>
            <Trash2 size={16} aria-hidden="true" /> Xóa hết
          </button>
          <button type="button" onClick={() => setConfirm("auto")} disabled={busy || entrants.length < 2} className={secondaryBtn}>
            <Wand2 size={16} aria-hidden="true" /> Bốc thăm tự động
          </button>
          <span className="ml-auto hidden text-(length:--text-caption) text-label-secondary sm:inline" aria-live="polite">
            {hint}
          </span>
          <button type="button" onClick={() => setConfirm("save")} disabled={busy || !ready} className={`${primaryBtn} w-full sm:w-auto`} title={ready ? undefined : hint}>
            Lưu &amp; tạo trận
          </button>
        </div>
      </div>

      <DragOverlay dropAnimation={prefersReducedMotion() ? null : springDrop}>
        {dragging ? <EntrantChip entrant={dragging} isTeam={isTeam} lifted /> : null}
      </DragOverlay>

      {confirm === "save" && (
        <ConfirmSheet
          title="Lưu và tạo trận?"
          message="Sau khi tạo, các trận sẽ được lập theo sơ đồ này."
          confirmLabel="Tạo trận"
          busy={busy}
          onConfirm={() => void submit(true)}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === "auto" && (
        <ConfirmSheet
          title="Bốc thăm tự động?"
          message="Hệ thống sẽ tự xếp vị trí và lập các trận. Sau khi bốc thăm sẽ không thể đổi người tham gia."
          confirmLabel="Bốc thăm"
          busy={busy}
          onConfirm={() => void submit(false)}
          onCancel={() => setConfirm(null)}
        />
      )}
    </DndContext>
  );
};

export default BracketSeatingBoard;
