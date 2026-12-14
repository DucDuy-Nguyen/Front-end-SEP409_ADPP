import React, { useCallback, useEffect, useMemo, useState } from "react";
import { UserCodeTag } from "../../../components/common/UserCode";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Flame,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Swords,
  Users,
} from "lucide-react";
import { debateApi } from "../../../api";
import { debateHubService } from "../../../services/debateHub";
import { PublicDebateRoomDto, SystemDebateSide } from "../../../types/debate.types";
import { useAuth } from "../../../hooks/useAuth";
import { isSameUserId } from "../../../utils/debateSpeaker";
import { matchesTabPath } from "../../../constants/matchesRoutes";
import OutOfPassesDialog from "../../../components/debate/OutOfPassesDialog";
import { getInsufficientPasses, type InsufficientPassesInfo } from "../../../utils/debatePasses";

type ModeFilter = "all" | "1v1" | "2v2";

const formatDurationShort = (roundSeconds: number, perTurnSeconds: number) => {
  const mins = Math.round(roundSeconds / 60);
  const m = Math.floor(perTurnSeconds / 60);
  const s = perTurnSeconds % 60;
  const perTurnText = s > 0 ? `${m}p${String(s).padStart(2, "0")}s` : `${m}p`;
  return `${mins}p (${perTurnText}/phe)`;
};

const PublicDebateRooms: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const currentUserId = user?.id ?? null;

  const [rooms, setRooms] = useState<PublicDebateRoomDto[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [modeFilter, setModeFilter] = useState<ModeFilter>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [joiningKey, setJoiningKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; type: "error" | "success" } | null>(null);
  const [outOfPasses, setOutOfPasses] = useState<InsufficientPassesInfo | null>(null);

  const loadRooms = useCallback(async (silent = false) => {
    if (silent) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    try {
      const res = await debateApi.getPublicRooms("all");
      if (res?.success && Array.isArray(res.data)) {
        setRooms(res.data);
        setFeedback(null);
      } else {
        setRooms([]);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      if (!silent) {
        setFeedback({
          text: e?.message || "Không thể tải danh sách phòng công khai.",
          type: "error",
        });
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms(false);
    void debateHubService.connectPublicRoomsLobby(
      () => {
        void loadRooms(true);
      },
      (connected) => setIsLiveConnected(connected)
    );
    const interval = window.setInterval(() => {
      void loadRooms(true);
    }, 30000);
    return () => {
      window.clearInterval(interval);
      debateHubService.disconnectPublicRoomsLobby();
    };
  }, [loadRooms]);

  const filteredRooms = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rooms.filter((room) => {
      if (modeFilter !== "all" && room.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        room.title.toLowerCase().includes(q) ||
        room.topic.toLowerCase().includes(q) ||
        room.hostName.toLowerCase().includes(q) ||
        String(room.sessionId).includes(q) ||
        (room.category?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [rooms, modeFilter, searchTerm]);

  const count1v1 = useMemo(() => rooms.filter((r) => r.mode === "1v1").length, [rooms]);
  const count2v2 = useMemo(() => rooms.filter((r) => r.mode === "2v2").length, [rooms]);

  const selectedRoom = useMemo(
    () => filteredRooms.find((r) => r.sessionId === selectedSessionId) ?? null,
    [filteredRooms, selectedSessionId]
  );

  const handleJoin1v1 = async (room: PublicDebateRoomDto) => {
    if (isSameUserId(room.hostUserId, currentUserId)) {
      navigate(`/debater/debate/${room.sessionId}?mode=1v1`);
      return;
    }
    const key = `${room.sessionId}_1v1`;
    setJoiningKey(key);
    setFeedback(null);
    try {
      const res = await debateApi.joinP2pSession(room.sessionId, {});
      if (res?.success) {
        navigate(`/debater/debate/${room.sessionId}?mode=1v1`);
      } else {
        const passes = getInsufficientPasses(res);
        if (passes) {
          setOutOfPasses(passes);
        } else {
          setFeedback({ text: res?.message || "Không thể vào phòng 1v1 này.", type: "error" });
        }
        void loadRooms(true);
      }
    } catch (err: unknown) {
      const passes = getInsufficientPasses(err);
      if (passes) {
        setOutOfPasses(passes);
      } else {
        const e = err as { message?: string };
        setFeedback({ text: e?.message || "Không thể vào phòng 1v1 này.", type: "error" });
      }
      void loadRooms(true);
    } finally {
      setJoiningKey(null);
    }
  };

  const handleJoin2v2 = async (room: PublicDebateRoomDto, preferredSide?: SystemDebateSide) => {
    if (isSameUserId(room.hostUserId, currentUserId)) {
      navigate(`/debater/debate/${room.sessionId}?mode=2v2`);
      return;
    }
    const chosenSide =
      preferredSide ??
      (room.proCount < room.seatsPerSide ? SystemDebateSide.PRO : SystemDebateSide.CON);
    const key = `${room.sessionId}_2v2_${chosenSide}`;
    setJoiningKey(key);
    setFeedback(null);
    try {
      const res = await debateApi.join2v2Session(room.sessionId, { preferredSide: chosenSide });
      if (res?.success) {
        navigate(`/debater/debate/${room.sessionId}?mode=2v2`);
      } else {
        const passes = getInsufficientPasses(res);
        if (passes) {
          setOutOfPasses(passes);
        } else {
          setFeedback({ text: res?.message || "Không thể vào phòng 2v2 này.", type: "error" });
        }
        void loadRooms(true);
      }
    } catch (err: unknown) {
      const passes = getInsufficientPasses(err);
      if (passes) {
        setOutOfPasses(passes);
      } else {
        const e = err as { message?: string };
        setFeedback({ text: e?.message || "Không thể vào phòng 2v2 này.", type: "error" });
      }
      void loadRooms(true);
    } finally {
      setJoiningKey(null);
    }
  };

  const handleQuickJoinRoom = (room: PublicDebateRoomDto) => {
    const isFull = room.participantCount >= room.maxParticipants;
    const isHost = isSameUserId(room.hostUserId, currentUserId);
    if (isHost) {
      navigate(`/debater/debate/${room.sessionId}?mode=${room.mode}`);
      return;
    }
    if (isFull || joiningKey !== null) return;
    if (room.mode === "1v1") {
      void handleJoin1v1(room);
    } else {
      void handleJoin2v2(room);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Globe size={13} />
              <span>Phòng tranh biện công khai</span>
            </div>
            {isLiveConnected && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800/60 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 dark:text-sky-300">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Cập nhật trực tiếp</span>
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-slate-100">
            Danh sách các trận đấu
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Chọn một phòng công khai (1 vs 1 hoặc 2 vs 2) bên dưới hoặc nhấp đúp để vào trực tiếp không cần nhập mã.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => void loadRooms(true)}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1726] px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => navigate(matchesTabPath("1v1"))}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B5ED7] hover:bg-[#0a4fb4] px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
          >
            <Swords size={14} />
            <span>Tạo phòng 1v1</span>
          </button>
          <button
            type="button"
            onClick={() => navigate(matchesTabPath("2v2"))}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
          >
            <Users size={14} />
            <span>Tạo phòng 2v2</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          data-toast={feedback.type === "error" ? "error" : "success"}
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${feedback.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
              : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
            }`}
        >
          <AlertCircle size={15} className="shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1726] p-3 shadow-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: "all", label: `Tất cả (${rooms.length})` },
              { id: "1v1", label: `1 vs 1 (${count1v1})` },
              { id: "2v2", label: `2 vs 2 (${count2v2})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setModeFilter(tab.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${modeFilter === tab.id
                  ? "bg-[#0B5ED7] text-white shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo số phòng, chủ đề, chủ phòng..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 py-1.5 pl-9 pr-3 text-xs text-slate-800 dark:text-slate-100 focus:border-[#0B5ED7] focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/20"
          />
        </div>
      </div>

      {/* Lobby Browser Container */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1220] shadow-sm">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-100/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <th className="py-3 px-3 w-14 text-center whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800/80">
                  No.
                </th>
                <th className="py-3 px-3.5 min-w-[240px] whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800/80">
                  Tên phòng / Chủ đề
                </th>
                <th className="py-3 px-3 w-20 text-center whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800/80">
                  Chế độ
                </th>
                <th className="py-3 px-3 w-36 text-center whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800/80">
                  Thời gian
                </th>
                <th className="py-3 px-3 w-44 whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800/80">
                  Chủ phòng
                </th>
                <th className="py-3 px-3 w-24 text-center whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800/80">
                  Số người
                </th>
                <th className="py-3 px-3 w-28 text-center whitespace-nowrap border-r border-slate-200/70 dark:border-slate-800/80">
                  Trạng thái
                </th>
                <th className="py-3 px-3 w-32 text-center whitespace-nowrap">
                  Tham gia
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-slate-500">
                    <Loader2 size={24} className="mx-auto animate-spin text-[#0B5ED7] mb-2" />
                    <span className="text-xs font-medium">Đang tải danh sách phòng công khai...</span>
                  </td>
                </tr>
              ) : filteredRooms.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-14 text-center text-slate-500">
                    <Globe size={24} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      Hiện chưa có phòng công khai nào đang mở
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Hãy tạo phòng 1 vs 1 hoặc 2 vs 2 ở chế độ Công khai (Public) để hiển thị tại đây.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRooms.map((room) => {
                  const isFull = room.participantCount >= room.maxParticipants;
                  const isHost = isSameUserId(room.hostUserId, currentUserId);
                  const isSelected = selectedSessionId === room.sessionId;
                  const proOpen = room.proCount < room.seatsPerSide;
                  const conOpen = room.conCount < room.seatsPerSide;

                  return (
                    <tr
                      key={room.sessionId}
                      onClick={() => setSelectedSessionId(room.sessionId)}
                      onDoubleClick={() => handleQuickJoinRoom(room)}
                      className={`transition-colors cursor-pointer select-none ${isSelected
                          ? "bg-amber-50/90 dark:bg-amber-950/35 ring-1 ring-inset ring-amber-400/80 dark:ring-amber-500/60"
                          : "odd:bg-white even:bg-slate-50/50 dark:odd:bg-[#0B1220] dark:even:bg-[#0F1726]/70 hover:bg-blue-50/60 dark:hover:bg-blue-950/30"
                        }`}
                    >
                      {/* No. */}
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap border-r border-slate-200/50 dark:border-slate-800/60">
                        {room.sessionId}
                      </td>

                      {/* Room Name / Topic */}
                      <td className="py-2.5 px-3.5 border-r border-slate-200/50 dark:border-slate-800/60">
                        <div className="flex items-start gap-2 min-w-0">
                          <span
                            title="Phòng công khai"
                            className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300"
                          >
                            <Globe size={11} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p
                              title={room.title}
                              className="line-clamp-2 break-words font-bold leading-snug text-slate-900 dark:text-slate-100"
                            >
                              {room.title}
                            </p>
                            {room.difficulty && (
                              <span className="mt-0.5 block text-[10px] font-medium text-slate-400">
                                Độ khó: {room.difficulty}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Mode */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-200/50 dark:border-slate-800/60">
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold ${room.mode === "2v2"
                              ? "bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300"
                              : "bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                            }`}
                        >
                          {room.mode === "2v2" ? <Users size={11} /> : <Swords size={11} />}
                          <span>{room.mode === "2v2" ? "2v2" : "1v1"}</span>
                        </span>
                      </td>

                      {/* Time */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap text-slate-600 dark:text-slate-300 border-r border-slate-200/50 dark:border-slate-800/60">
                        <span className="inline-flex items-center gap-1 font-medium whitespace-nowrap">
                          <Clock size={11} className="shrink-0 text-slate-400" />
                          <span>{formatDurationShort(room.roundDurationSeconds, room.turnTimeLimitSeconds)}</span>
                        </span>
                      </td>

                      {/* Host */}
                      <td className="py-2.5 px-3 max-w-[190px] border-r border-slate-200/50 dark:border-slate-800/60">
                        <div className="min-w-0">
                          <p
                            title={room.hostName}
                            className="truncate font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <span className="sr-only">Chủ phòng: </span>
                            {room.hostName}
                          </p>
                          {room.hostUserCode && (
                            <div className="mt-0.5 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                              <UserCodeTag code={room.hostUserCode} prefix="ID " copyable />
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Player Count */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-200/50 dark:border-slate-800/60">
                        <span
                          className={`font-mono text-xs font-black ${isFull
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-[#0B5ED7] dark:text-sky-400"
                            }`}
                        >
                          {room.participantCount}/{room.maxParticipants}
                        </span>
                        <div className="text-[10px] text-slate-400 whitespace-nowrap">
                          P:{room.proCount} · C:{room.conCount}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap border-r border-slate-200/50 dark:border-slate-800/60">
                        <span
                          className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${isFull
                              ? "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400"
                              : "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                            }`}
                        >
                          {isFull ? "Đã đủ người" : "Đang chờ"}
                        </span>
                      </td>

                      {/* Actions */}
                      <td
                        className="py-2 px-3 text-center whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isHost ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/debater/debate/${room.sessionId}?mode=${room.mode}`)}
                            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer"
                          >
                            <span>Vào lại</span>
                            <ArrowRight size={11} />
                          </button>
                        ) : isFull ? (
                          <span className="inline-block whitespace-nowrap text-[11px] font-semibold text-slate-400">
                            Đầy phòng
                          </span>
                        ) : room.mode === "1v1" ? (
                          <button
                            type="button"
                            disabled={joiningKey !== null}
                            onClick={() => void handleJoin1v1(room)}
                            className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] px-3 py-1.5 text-[11px] font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {joiningKey === `${room.sessionId}_1v1` ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Swords size={12} />
                            )}
                            <span>Vào phòng</span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            {proOpen && (
                              <button
                                type="button"
                                disabled={joiningKey !== null}
                                onClick={() => void handleJoin2v2(room, SystemDebateSide.PRO)}
                                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] px-2 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Shield size={11} />
                                <span>PRO</span>
                              </button>
                            )}
                            {conOpen && (
                              <button
                                type="button"
                                disabled={joiningKey !== null}
                                onClick={() => void handleJoin2v2(room, SystemDebateSide.CON)}
                                className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-2 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Flame size={11} />
                                <span>CON</span>
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Responsive Room Cards */}
        <div className="md:hidden divide-y divide-slate-200/70 dark:divide-slate-800/80">
          {isLoading ? (
            <div className="py-12 text-center text-slate-500">
              <Loader2 size={24} className="mx-auto animate-spin text-[#0B5ED7] mb-2" />
              <span className="text-xs font-medium">Đang tải danh sách phòng công khai...</span>
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="px-4 py-12 text-center text-slate-500">
              <Globe size={24} className="mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Hiện chưa có phòng công khai nào đang mở
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Hãy tạo phòng 1 vs 1 hoặc 2 vs 2 ở chế độ Công khai (Public) để hiển thị tại đây.
              </p>
            </div>
          ) : (
            filteredRooms.map((room) => {
              const isFull = room.participantCount >= room.maxParticipants;
              const isHost = isSameUserId(room.hostUserId, currentUserId);
              const proOpen = room.proCount < room.seatsPerSide;
              const conOpen = room.conCount < room.seatsPerSide;

              return (
                <article
                  key={`mobile-${room.sessionId}`}
                  className="p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                        #{room.sessionId}
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold ${room.mode === "2v2"
                            ? "bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300"
                            : "bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                          }`}
                      >
                        {room.mode === "2v2" ? <Users size={11} /> : <Swords size={11} />}
                        <span>{room.mode === "2v2" ? "2v2" : "1v1"}</span>
                      </span>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${isFull
                          ? "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400"
                          : "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400"
                        }`}
                    >
                      {isFull ? "Đã đủ người" : "Đang chờ"}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <p title={room.title} className="line-clamp-2 break-words text-sm font-bold text-slate-900 dark:text-slate-100">
                      {room.title}
                    </p>
                    {room.difficulty && (
                      <span className="mt-0.5 block text-[11px] text-slate-400">Độ khó: {room.difficulty}</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                    <div className="min-w-0 flex-1">
                      <p title={room.hostName} className="truncate font-semibold text-slate-700 dark:text-slate-200">
                        {room.hostName}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {room.hostUserCode && <UserCodeTag code={room.hostUserCode} prefix="ID " copyable />}
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <Clock size={10} />
                          {formatDurationShort(room.roundDurationSeconds, room.turnTimeLimitSeconds)}
                        </span>
                        <span className="font-mono font-bold text-[#0B5ED7] dark:text-sky-400 whitespace-nowrap">
                          {room.participantCount}/{room.maxParticipants}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isHost ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/debater/debate/${room.sessionId}?mode=${room.mode}`)}
                          className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                        >
                          <span>Vào lại</span>
                          <ArrowRight size={12} />
                        </button>
                      ) : isFull ? (
                        <span className="whitespace-nowrap text-xs font-semibold text-slate-400">Đầy phòng</span>
                      ) : room.mode === "1v1" ? (
                        <button
                          type="button"
                          disabled={joiningKey !== null}
                          onClick={() => void handleJoin1v1(room)}
                          className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                        >
                          {joiningKey === `${room.sessionId}_1v1` ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Swords size={12} />
                          )}
                          <span>Vào phòng</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          {proOpen && (
                            <button
                              type="button"
                              disabled={joiningKey !== null}
                              onClick={() => void handleJoin2v2(room, SystemDebateSide.PRO)}
                              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                            >
                              <Shield size={11} />
                              <span>PRO</span>
                            </button>
                          )}
                          {conOpen && (
                            <button
                              type="button"
                              disabled={joiningKey !== null}
                              onClick={() => void handleJoin2v2(room, SystemDebateSide.CON)}
                              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-700 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                            >
                              <Flame size={11} />
                              <span>CON</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Bottom Lobby Status Bar */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 px-4 py-2.5 text-xs">
          <div className="text-slate-500 dark:text-slate-400">
            {selectedRoom ? (
              <span>
                Đang chọn phòng <strong className="font-mono text-slate-900 dark:text-slate-100">#{selectedRoom.sessionId}</strong> —{" "}
                <strong className="text-slate-800 dark:text-slate-200">{selectedRoom.title}</strong>
              </span>
            ) : (
              <span>Tổng cộng {filteredRooms.length} phòng công khai · Nhấp đúp vào hàng để vào nhanh.</span>
            )}
          </div>
          {selectedRoom && (
            <button
              type="button"
              disabled={
                joiningKey !== null ||
                (!isSameUserId(selectedRoom.hostUserId, currentUserId) &&
                  selectedRoom.participantCount >= selectedRoom.maxParticipants)
              }
              onClick={() => handleQuickJoinRoom(selectedRoom)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B5ED7] hover:bg-[#0a4fb4] px-3.5 py-1.5 text-xs font-bold text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <span>
                {isSameUserId(selectedRoom.hostUserId, currentUserId)
                  ? "Vào lại phòng đã chọn"
                  : "Tham gia phòng đã chọn"}
              </span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>

      <OutOfPassesDialog
        open={outOfPasses !== null}
        currentPasses={outOfPasses?.currentPasses ?? null}
        onClose={() => setOutOfPasses(null)}
      />
    </div>
  );
};

export default PublicDebateRooms;
