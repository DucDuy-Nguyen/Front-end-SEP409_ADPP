import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Eye, Loader2, RotateCcw, Search, Swords } from "lucide-react";
import Badge from "../../common/Badge";
import Button from "../../common/Button";
import { debateApi } from "../../../api";
import type { DebateHistoryItemDto, DebateHistoryParticipantDto } from "../../../types";
import { buildMatchOutcome, type MatchOutcome } from "../../../utils/debateScoring";
import { isCompletedDebate } from "../../../utils/debateStats";
import {
  isActiveP2pSession,
  resolveHistoryStatusMeta,
  type HistoryStatusMeta,
} from "../../../utils/p2pHistoryFilter";
import MatchDetailHistoryModal, { ParticipantAvatarRow } from "./MatchDetailHistoryModal";

type HistoryFilterKey = "all" | "completed" | "cancelled" | "win" | "lose" | "draw";

interface P2pMatchHistoryTableProps {
  mode: "1v1" | "2v2";
  items: DebateHistoryItemDto[];
  loading?: boolean;
  onRematch1v1?: (item: DebateHistoryItemDto) => void;
  onRecreate2v2?: (item: DebateHistoryItemDto) => void;
}

const FILTER_OPTIONS: { key: HistoryFilterKey; label: string }[] = [
  { key: "all", label: "Tất cả" },
  { key: "completed", label: "Đã hoàn thành" },
  { key: "cancelled", label: "Đã hủy" },
  { key: "win", label: "Thắng" },
  { key: "lose", label: "Thua" },
  { key: "draw", label: "Hòa" },
];

const statusBadgeClasses = (tone: HistoryStatusMeta["tone"]): string => {
  const base =
    "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap";
  switch (tone) {
    case "success":
      return `${base} bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300`;
    case "info":
      return `${base} bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300`;
    case "warning":
      return `${base} bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300`;
    case "danger":
      return `${base} bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300`;
    default:
      return `${base} bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300`;
  }
};

const sideLabel = (side: number | string | undefined) => {
  const norm = String(side ?? "").trim().toUpperCase();
  return norm === "1" || norm === "PRO" || norm === "AFFIRMATIVE" ? "Ủng hộ (PRO)" : "Phản đối (CON)";
};

function resolveInlineOutcome(item: DebateHistoryItemDto): MatchOutcome["result"] | null {
  if (!item.winnerSide) return null;
  const w = item.winnerSide.trim().toUpperCase();
  if (w === "DRAW" || w === "TIE") return "draw";
  const rawSide = String(item.userSide ?? "").trim().toUpperCase();
  const mySide =
    rawSide === "1" || rawSide === "PRO" || rawSide === "AFFIRMATIVE"
      ? "PRO"
      : rawSide === "2" || rawSide === "CON" || rawSide === "NEGATIVE"
        ? "CON"
        : null;
  if (!mySide) return null;
  if (w === "PRO" || w === "CON") {
    return w === mySide ? "win" : "lose";
  }
  return null;
}

function getParticipantsList(
  structured: DebateHistoryParticipantDto[] | undefined,
  fallbackNames: string[] | undefined,
  defaultSide: "PRO" | "CON"
): { missingFromApi: boolean; list: DebateHistoryParticipantDto[] } {
  if (Array.isArray(structured)) {
    return { missingFromApi: false, list: structured };
  }
  if (Array.isArray(fallbackNames)) {
    return {
      missingFromApi: false,
      list: fallbackNames.map((name, idx) => ({
        userId: -(idx + 1),
        displayName: name,
        teamSide: defaultSide,
      })),
    };
  }
  return { missingFromApi: true, list: [] };
}

export const P2pMatchHistoryTable: React.FC<P2pMatchHistoryTableProps> = ({
  mode,
  items,
  loading = false,
  onRematch1v1,
  onRecreate2v2,
}) => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<HistoryFilterKey>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [detailItem, setDetailItem] = useState<DebateHistoryItemDto | null>(null);
  const [outcomes, setOutcomes] = useState<Record<number, MatchOutcome["result"] | "none" | "loading">>({});
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Load official outcomes lazily only for completed sessions without inline winnerSide
  useEffect(() => {
    const pending = items.filter(
      (item) =>
        isCompletedDebate(item) &&
        resolveInlineOutcome(item) === null &&
        outcomes[item.sessionId] === undefined
    );
    if (pending.length === 0) return;

    setOutcomes((prev) => {
      const next = { ...prev };
      pending.forEach((item) => {
        next[item.sessionId] = "loading";
      });
      return next;
    });

    pending.forEach(async (item) => {
      let result: MatchOutcome["result"] | "none" = "none";
      const rawSide = String(item.userSide).trim().toUpperCase();
      const side =
        rawSide === "1" || rawSide === "PRO" || rawSide === "AFFIRMATIVE"
          ? "pro"
          : rawSide === "2" || rawSide === "CON" || rawSide === "NEGATIVE"
            ? "con"
            : null;
      if (side && typeof debateApi.getEvaluation === "function") {
        try {
          const res = await debateApi.getEvaluation(item.sessionId);
          if (res?.success && res.data) {
            result = buildMatchOutcome(res.data, side, [])?.result ?? "none";
          }
        } catch {
          result = "none";
        }
      }
      if (mountedRef.current) {
        setOutcomes((prev) => ({ ...prev, [item.sessionId]: result }));
      }
    });
  }, [items, outcomes]);

  const getEffectiveOutcome = (item: DebateHistoryItemDto) =>
    resolveInlineOutcome(item) ?? outcomes[item.sessionId];

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, "");
    return items.filter((item) => {
      const statusMeta = resolveHistoryStatusMeta(item);
      if (filter === "completed" && statusMeta.key !== "completed" && statusMeta.key !== "evaluating") {
        return false;
      }
      if (
        filter === "cancelled" &&
        statusMeta.key !== "cancelled" &&
        statusMeta.key !== "forfeited" &&
        statusMeta.key !== "expired"
      ) {
        return false;
      }
      if (filter === "win" || filter === "lose" || filter === "draw") {
        if (getEffectiveOutcome(item) !== filter) return false;
      }

      if (q) {
        const namesText = [
          ...(item.teammates?.map((t) => t.displayName) ?? item.teammateNames ?? []),
          ...(item.opponents?.map((o) => o.displayName) ?? item.opponentNames ?? []),
        ].join(" ");
        const hay = `${item.sessionId} ${item.title ?? ""} ${item.topic ?? ""} ${item.roomCode ?? ""} ${namesText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filter, items, outcomes, searchQuery]);

  const renderOutcome = (item: DebateHistoryItemDto) => {
    const base =
      "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap";
    if (!isCompletedDebate(item)) {
      return <span className="text-xs text-label-tertiary">Chưa có kết quả</span>;
    }
    switch (getEffectiveOutcome(item)) {
      case "win":
        return <span className={`${base} bg-emerald-600 text-white`}>Thắng</span>;
      case "lose":
        return <span className={`${base} bg-rose-600 text-white`}>Thua</span>;
      case "draw":
        return <span className={`${base} bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100`}>Hòa</span>;
      case "none":
        return (
          <span className={`${base} bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300`}>
            Chưa có kết quả
          </span>
        );
      default:
        return (
          <span className={`${base} gap-1 bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400`}>
            <Loader2 size={11} className="animate-spin" aria-hidden="true" /> Đang tải
          </span>
        );
    }
  };

  if (loading) {
    return (
      <div
        role="status"
        className="rounded-ap-xl bg-elevated shadow-ap-sm space-y-3 px-6 py-8 text-center"
      >
        <Loader2 size={26} className="mx-auto animate-spin text-accent" aria-hidden="true" />
        <p className="text-sm font-medium text-label-secondary">
          Đang tải lịch sử đối kháng {mode === "2v2" ? "2 vs 2" : "1 vs 1"}...
        </p>
      </div>
    );
  }

  return (
    <div data-testid={`p2p-history-table-${mode}`} className="space-y-4">
      {/* Filter chips & Search bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc lịch sử theo trạng thái">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              data-testid={`history-filter-${mode}-${opt.key}`}
              onClick={() => setFilter(opt.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                filter === opt.key
                  ? "bg-accent text-accent-contrast shadow-xs"
                  : "bg-canvas-secondary text-label-secondary hover:text-label"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-label-tertiary"
            aria-hidden="true"
          />
          <input
            type="text"
            data-testid={`history-search-${mode}`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm chủ đề, mã trận, người chơi..."
            className="h-9 w-full rounded-full border border-slate-200 dark:border-slate-700 bg-elevated pl-8 pr-3 text-xs text-label placeholder:text-label-tertiary focus:outline-none focus:ring-2 focus:ring-accent/30"
          />
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-ap-xl bg-elevated shadow-ap-sm space-y-2 px-6 py-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-canvas-secondary text-label-tertiary">
            <Swords size={22} aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-label">
            {items.length === 0
              ? `Chưa có lịch sử đối kháng ${mode === "2v2" ? "2 vs 2" : "1 vs 1"} nào.`
              : "Không có trận đấu nào khớp bộ lọc hiện tại."}
          </p>
          <p className="text-xs text-label-secondary">
            {items.length === 0
              ? mode === "2v2"
                ? "Tạo phòng 2v2 hoặc tham gia bằng mã phòng để bắt đầu trận đồng đội đầu tiên."
                : "Gửi lời mời thách đấu 1v1 hoặc tạo phòng P2P để bắt đầu."
              : "Thử chuyển bộ lọc sang Tất cả hoặc xóa từ khóa tìm kiếm."}
          </p>
        </div>
      ) : (
        <>
          <div className="hidden md:block rounded-ap-xl bg-elevated shadow-ap-sm overflow-x-auto border border-slate-200/70 dark:border-slate-800">
            <table className="w-full min-w-[860px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wide text-label-secondary whitespace-nowrap">
                  <th className="px-4 py-3">Mã / Chủ đề</th>
                  {mode === "1v1" ? (
                    <th className="px-4 py-3">Đối thủ</th>
                  ) : (
                    <>
                      <th className="px-4 py-3">Đồng đội</th>
                      <th className="px-4 py-3">Đội đối thủ</th>
                    </>
                  )}
                  <th className="px-4 py-3">{mode === "2v2" ? "Phe đội" : "Phe"}</th>
                  <th className="px-4 py-3">Ngày đấu</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Kết quả</th>
                  <th className="px-4 py-3 text-right">Chi tiết</th>
                </tr>
              </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredItems.map((item) => {
                const statusMeta = resolveHistoryStatusMeta(item);
                const isActive = isActiveP2pSession(item);
                const isCompleted = isCompletedDebate(item);
                const isCancelledOrExpired =
                  statusMeta.key === "cancelled" ||
                  statusMeta.key === "forfeited" ||
                  statusMeta.key === "expired";

                const isPro =
                  item.userSide === 1 ||
                  String(item.userSide).toUpperCase() === "PRO" ||
                  String(item.userSide).toUpperCase() === "AFFIRMATIVE";
                const mySide: "PRO" | "CON" = isPro ? "PRO" : "CON";
                const oppSide: "PRO" | "CON" = isPro ? "CON" : "PRO";

                const teammateData = getParticipantsList(item.teammates, item.teammateNames, mySide);
                const opponentData = getParticipantsList(item.opponents, item.opponentNames, oppSide);

                return (
                  <tr
                    key={item.sessionId}
                    data-testid={`history-row-${mode}-${item.sessionId}`}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3.5 max-w-[260px]">
                      <p
                        title={item.title || item.topic}
                        className="font-semibold text-label line-clamp-2 break-words"
                      >
                        {item.title || item.topic}
                      </p>
                      <p className="mt-0.5 text-[11px] text-label-tertiary whitespace-nowrap">
                        #{item.sessionId}
                        {item.roomCode ? ` · Mã: ${item.roomCode}` : ""}
                      </p>
                    </td>

                    {mode === "1v1" ? (
                      <td className="px-4 py-3.5 text-xs max-w-[180px]">
                        {opponentData.missingFromApi ? (
                          <span className="italic text-label-tertiary">Thiếu dữ liệu thành viên</span>
                        ) : opponentData.list.length === 0 ? (
                          <span className="italic text-label-tertiary">Chưa có đối thủ</span>
                        ) : (
                          <ParticipantAvatarRow participant={opponentData.list[0]} size="sm" />
                        )}
                      </td>
                    ) : (
                      <>
                        {/* Đồng đội (2v2) */}
                        <td
                          data-testid={`history-teammate-${item.sessionId}`}
                          className="px-4 py-3.5 text-xs max-w-[180px]"
                        >
                          {teammateData.missingFromApi ? (
                            <span className="italic text-label-tertiary">Thiếu dữ liệu thành viên</span>
                          ) : teammateData.list.length === 0 ? (
                            <span className="italic text-label-tertiary">Chưa có đồng đội</span>
                          ) : (
                            <ParticipantAvatarRow participant={teammateData.list[0]} size="sm" />
                          )}
                        </td>

                        {/* Đội đối thủ (2v2 — 2 dòng riêng biệt) */}
                        <td
                          data-testid={`history-opponents-${item.sessionId}`}
                          className="px-4 py-3.5 text-xs max-w-[190px]"
                        >
                          {opponentData.missingFromApi ? (
                            <span className="italic text-label-tertiary">Thiếu dữ liệu thành viên</span>
                          ) : opponentData.list.length === 0 ? (
                            <span className="italic text-label-tertiary">Chưa có đối thủ</span>
                          ) : (
                            <div className="flex flex-col gap-1.5">
                              {opponentData.list.slice(0, 2).map((opp) => (
                                <ParticipantAvatarRow key={opp.userId} participant={opp} size="sm" />
                              ))}
                              {opponentData.list.length === 1 && (
                                <span className="text-[11px] italic text-label-tertiary pl-1">
                                  Vị trí còn thiếu (1/2)
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                      </>
                    )}

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <Badge variant={isPro ? "primary" : "secondary"}>{sideLabel(item.userSide)}</Badge>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-label-secondary">
                      {new Date(item.createdAt).toLocaleString("vi-VN", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        data-testid={`history-status-${item.sessionId}`}
                        className={statusBadgeClasses(statusMeta.tone)}
                      >
                        {statusMeta.label}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">{renderOutcome(item)}</td>

                    <td className="px-4 py-3.5 whitespace-nowrap text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          data-testid={`history-detail-btn-${item.sessionId}`}
                          onClick={() => setDetailItem(item)}
                          title="Xem chi tiết trận đấu"
                          className="inline-flex h-8 shrink-0 whitespace-nowrap cursor-pointer items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-elevated px-2.5 text-xs font-medium text-label-secondary hover:bg-canvas-secondary hover:text-label transition-colors"
                        >
                          <Eye size={13} />
                          <span>Chi tiết</span>
                        </button>

                        {isActive ? (
                          <Button
                            variant="primary"
                            size="sm"
                            data-testid={`history-enter-room-${item.sessionId}`}
                            onClick={() => navigate(`/debater/debate/${item.sessionId}?mode=${mode}`)}
                            className="shrink-0 whitespace-nowrap text-xs"
                          >
                            {statusMeta.key === "waiting" ? "Vào phòng" : "Tiếp tục"}
                            <ArrowRight size={13} />
                          </Button>
                        ) : isCompleted ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            data-testid={`history-view-result-${item.sessionId}`}
                            onClick={() => navigate(`/debater/debate/${item.sessionId}/result`)}
                            className="shrink-0 whitespace-nowrap text-xs"
                          >
                            Xem kết quả
                          </Button>
                        ) : isCancelledOrExpired && mode === "1v1" && onRematch1v1 ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            data-testid={`history-rematch-1v1-${item.sessionId}`}
                            onClick={() => onRematch1v1(item)}
                            className="shrink-0 whitespace-nowrap text-xs"
                          >
                            <RotateCcw size={12} />
                            Thách đấu lại
                          </Button>
                        ) : isCancelledOrExpired && mode === "2v2" && onRecreate2v2 ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            data-testid={`history-recreate-2v2-${item.sessionId}`}
                            onClick={() => onRecreate2v2(item)}
                            className="shrink-0 whitespace-nowrap text-xs"
                          >
                            <RotateCcw size={12} />
                            Tạo lại phòng
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            </table>
          </div>

          {/* Mobile Responsive History Cards */}
          <div className="md:hidden space-y-3">
            {filteredItems.map((item) => {
              const statusMeta = resolveHistoryStatusMeta(item);
              const isActive = isActiveP2pSession(item);
              const isCompleted = isCompletedDebate(item);
              const isCancelledOrExpired =
                statusMeta.key === "cancelled" ||
                statusMeta.key === "forfeited" ||
                statusMeta.key === "expired";

              const isPro =
                item.userSide === 1 ||
                String(item.userSide).toUpperCase() === "PRO" ||
                String(item.userSide).toUpperCase() === "AFFIRMATIVE";
              const mySide: "PRO" | "CON" = isPro ? "PRO" : "CON";
              const oppSide: "PRO" | "CON" = isPro ? "CON" : "PRO";
              const teammateData = getParticipantsList(item.teammates, item.teammateNames, mySide);
              const opponentData = getParticipantsList(item.opponents, item.opponentNames, oppSide);

              return (
                <article
                  key={`mobile-hist-${item.sessionId}`}
                  className="rounded-ap-xl bg-elevated shadow-ap-sm border border-slate-200/70 dark:border-slate-800 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-label-tertiary whitespace-nowrap">
                      #{item.sessionId}
                      {item.roomCode ? ` · Mã: ${item.roomCode}` : ""}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={isPro ? "primary" : "secondary"}>{sideLabel(item.userSide)}</Badge>
                      <span className={statusBadgeClasses(statusMeta.tone)}>{statusMeta.label}</span>
                      {renderOutcome(item)}
                    </div>
                  </div>

                  <p
                    title={item.title || item.topic}
                    className="font-semibold text-sm text-label line-clamp-2 break-words"
                  >
                    {item.title || item.topic}
                  </p>

                  <div className="grid grid-cols-1 gap-2 rounded-xl bg-canvas-secondary/60 p-2.5 text-xs">
                    {mode === "2v2" && (
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase text-label-tertiary block mb-1">
                          Đồng đội
                        </span>
                        {teammateData.missingFromApi ? (
                          <span className="italic text-label-tertiary">Thiếu dữ liệu thành viên</span>
                        ) : teammateData.list.length === 0 ? (
                          <span className="italic text-label-tertiary">Chưa có đồng đội</span>
                        ) : (
                          <ParticipantAvatarRow participant={teammateData.list[0]} size="sm" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <span className="text-[10px] font-semibold uppercase text-label-tertiary block mb-1">
                        {mode === "2v2" ? "Đội đối thủ" : "Đối thủ"}
                      </span>
                      {opponentData.missingFromApi ? (
                        <span className="italic text-label-tertiary">Thiếu dữ liệu thành viên</span>
                      ) : opponentData.list.length === 0 ? (
                        <span className="italic text-label-tertiary">Chưa có đối thủ</span>
                      ) : (
                        <div className="space-y-1.5">
                          {opponentData.list.slice(0, 2).map((opp) => (
                            <ParticipantAvatarRow key={opp.userId} participant={opp} size="sm" />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-label-tertiary whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleString("vi-VN", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailItem(item)}
                        className="inline-flex h-8 shrink-0 whitespace-nowrap cursor-pointer items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-elevated px-2.5 text-xs font-medium text-label-secondary"
                      >
                        <Eye size={13} />
                        <span>Chi tiết</span>
                      </button>
                      {isActive && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => navigate(`/debater/debate/${item.sessionId}?mode=${mode}`)}
                          className="shrink-0 whitespace-nowrap text-xs"
                        >
                          {statusMeta.key === "waiting" ? "Vào phòng" : "Tiếp tục"}
                          <ArrowRight size={13} />
                        </Button>
                      )}
                      {isCompleted && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => navigate(`/debater/debate/${item.sessionId}/result`)}
                          className="shrink-0 whitespace-nowrap text-xs"
                        >
                          Xem kết quả
                        </Button>
                      )}
                      {isCancelledOrExpired && mode === "1v1" && onRematch1v1 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onRematch1v1(item)}
                          className="shrink-0 whitespace-nowrap text-xs"
                        >
                          <RotateCcw size={12} />
                          Thách đấu lại
                        </Button>
                      )}
                      {isCancelledOrExpired && mode === "2v2" && onRecreate2v2 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onRecreate2v2(item)}
                          className="shrink-0 whitespace-nowrap text-xs"
                        >
                          <RotateCcw size={12} />
                          Tạo lại phòng
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <MatchDetailHistoryModal
        item={detailItem}
        mode={mode}
        onClose={() => setDetailItem(null)}
        onRematch1v1={onRematch1v1}
        onRecreate2v2={onRecreate2v2}
      />
    </div>
  );
};

export default P2pMatchHistoryTable;
