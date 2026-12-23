import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Badge from "../../../components/common/Badge";
import { ArrowRight, Swords, Loader2, RefreshCw, RotateCcw, Eye } from "lucide-react";
import { debateApi } from "../../../api";
import { DebateHistoryItemDto } from "../../../types";
import {
  PracticeHistoryFilter,
  PracticeHistoryStatusKey,
  resolveSessionLifecycleStatus,
} from "../../../utils/debateTopicHistory";
import DebateSessionDetailModal from "../../../components/debate/DebateSessionDetailModal";
import { AiDifficultyTag } from "../../../components/debate/AiDifficulty";

const DebateHistory: React.FC = () => {
  const [historyList, setHistoryList] = useState<DebateHistoryItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<PracticeHistoryFilter>("all");
  const [detailSession, setDetailSession] = useState<DebateHistoryItemDto | null>(null);

  const fetchHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await debateApi.getUserHistory();
      if (res?.success && Array.isArray(res.data)) {
        setHistoryList(res.data);
      } else {
        setHistoryList([]);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setError(e.message || "Không thể tải lịch sử tranh biện");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchHistory();
  }, []);

  const isAiPractice = (type: number | string) => type === 1 || String(type).toLowerCase() === "aipractice";

  const getModeLabel = (type: number | string) => {
    const s = String(type).toLowerCase();
    if (type === 1 || s === "aipractice") return "Luyện tập với AI";
    if (type === 2 || s === "p2pmatch") return "P2P Trực tiếp";
    if (type === 3 || s === "challenge") return "Thách đấu 1v1";
    return "Tranh biện";
  };

  const getStatusStyle = (key: PracticeHistoryStatusKey) => {
    switch (key) {
      case "preparing":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "in_progress":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "evaluating":
        return "bg-indigo-50 text-indigo-700 border-indigo-200";
      case "completed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "cancelled":
      case "expired":
        return "bg-rose-50 text-rose-700 border-rose-200";
    }
  };

  const counts = useMemo(() => {
    const c = { all: historyList.length, active: 0, completed: 0, cancelled: 0 };
    for (const item of historyList) {
      c[resolveSessionLifecycleStatus(item).filterBucket] += 1;
    }
    return c;
  }, [historyList]);

  const filteredList = useMemo(() => {
    if (filter === "all") return historyList;
    return historyList.filter((item) => resolveSessionLifecycleStatus(item).filterBucket === filter);
  }, [historyList, filter]);

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Lịch sử luyện tập &amp; Trận của tôi
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Theo dõi toàn bộ phiên đang diễn ra, hoàn thành và đã hủy; tiếp tục ngay phiên còn hiệu lực.
          </p>
        </div>
        <button
          onClick={fetchHistory}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer transition-colors"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          Làm mới
        </button>
      </div>

      {/* Filter tabs */}
      {historyList.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Lọc trạng thái phiên">
          {(
            [
              { id: "all", label: "Tất cả" },
              { id: "active", label: "Đang diễn ra" },
              { id: "completed", label: "Hoàn thành" },
              { id: "cancelled", label: "Đã hủy" },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`history-filter-${tab.id}`}
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? "bg-[#0B5ED7] text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {tab.label} ({counts[tab.id]})
              </button>
            );
          })}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 space-y-3">
            <Loader2 size={32} className="mx-auto text-[#0B5ED7] animate-spin" />
            <p className="text-sm font-semibold">Đang tải lịch sử tranh biện...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-500 space-y-2">
            <p className="text-sm font-semibold">{error}</p>
            <button
              onClick={fetchHistory}
              className="text-xs text-[#0B5ED7] font-bold underline cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : historyList.length === 0 ? (
          <div className="p-12 text-center text-slate-500 space-y-3">
            <Swords size={32} className="mx-auto text-slate-300" />
            <p className="text-sm font-semibold">Chưa có phiên tranh biện nào.</p>
            <p className="text-xs text-slate-400">Hãy bắt đầu luyện tập với AI để ghi nhận kết quả và điểm số.</p>
            <Link
              to="/debater/debate"
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs font-bold rounded-xl shadow-xs transition-colors"
            >
              Luyện tập ngay
              <ArrowRight size={14} />
            </Link>
          </div>
        ) : filteredList.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm font-medium">
            Không có phiên tranh biện nào trong bộ lọc này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-500 tracking-wider border-b border-slate-200">
                <tr>
                  <th scope="col" className="px-4 py-3.5">Mã phiên / Chủ đề</th>
                  <th scope="col" className="px-3 py-3.5">Hình thức</th>
                  <th scope="col" className="px-3 py-3.5">Phe</th>
                  <th scope="col" className="px-3 py-3.5 text-center">Trạng thái</th>
                  <th scope="col" className="px-3 py-3.5">Thời gian</th>
                  <th scope="col" className="px-4 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredList.map((item) => {
                  const lifecycle = resolveSessionLifecycleStatus(item);
                  const isPro = item.userSide === 1 || String(item.userSide).toUpperCase() === "PRO";
                  const isActive = lifecycle.key === "preparing" || lifecycle.key === "in_progress";
                  const isCancelledOrExpired = lifecycle.key === "cancelled" || lifecycle.key === "expired";
                  return (
                    <tr key={item.sessionId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3.5 max-w-[260px]">
                        <div className="font-bold text-slate-900 line-clamp-1">{item.title || item.topic}</div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <Badge variant="primary" size="sm">#{item.sessionId}</Badge>
                          <span className="text-[11px] text-slate-500 truncate">{item.topic}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap text-xs font-medium text-slate-700">
                        {getModeLabel(item.debateType)}
                        {/* The AI's level only means something against the AI */}
                        {isAiPractice(item.debateType) && (
                          <div className="mt-1">
                            <AiDifficultyTag
                              difficulty={item.sessionDifficulty}
                              data-testid={`history-difficulty-${item.sessionId}`}
                              className="text-[11px] font-normal text-slate-500"
                            />
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                            isPro
                              ? "bg-[#EAF2FF] text-[#0B5ED7] border border-[#0B5ED7]/30"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                          }`}
                        >
                          {isPro ? "Ủng hộ (PRO)" : "Phản đối (CON)"}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getStatusStyle(lifecycle.key)}`}
                        >
                          {lifecycle.label}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap text-xs text-slate-500 font-mono">
                        {new Date(item.startedAt || item.createdAt).toLocaleDateString("vi-VN", {
                          hour: "2-digit",
                          minute: "2-digit",
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                        })}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1.5">
                        {isActive && (
                          <Link
                            to={`/debater/debate/${item.sessionId}`}
                            data-testid={`history-resume-link-${item.sessionId}`}
                            className="px-3.5 py-1.5 bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-xs"
                          >
                            <span>Tiếp tục</span>
                            <ArrowRight size={13} />
                          </Link>
                        )}
                        {lifecycle.key === "evaluating" && (
                          <Link
                            to={`/debater/debate/${item.sessionId}/result`}
                            data-testid={`history-result-link-${item.sessionId}`}
                            className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-xs"
                          >
                            <span>Xem tiến trình</span>
                            <ArrowRight size={13} />
                          </Link>
                        )}
                        {lifecycle.key === "completed" && (
                          <>
                            <Link
                              to={`/debater/debate/${item.sessionId}/result`}
                              data-testid={`history-result-link-${item.sessionId}`}
                              className="px-3.5 py-1.5 bg-[#0B5ED7] hover:bg-[#0a4fb4] text-white text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-xs"
                            >
                              <span>Xem kết quả</span>
                              <ArrowRight size={13} />
                            </Link>
                            <Link
                              to="/debater/debate"
                              className="px-3 py-1.5 bg-white hover:bg-[#EAF2FF] border border-slate-200 text-[#0B5ED7] text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1 shadow-xs"
                            >
                              <RotateCcw size={12} />
                              <span>Học lại</span>
                            </Link>
                          </>
                        )}
                        {isCancelledOrExpired && (
                          <>
                            <button
                              type="button"
                              data-testid={`history-detail-btn-${item.sessionId}`}
                              onClick={() => setDetailSession(item)}
                              className="px-3.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                            >
                              <Eye size={13} />
                              <span>Xem chi tiết</span>
                            </button>
                            <Link
                              to="/debater/debate"
                              className="px-3 py-1.5 bg-white hover:bg-[#EAF2FF] border border-slate-200 text-[#0B5ED7] text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1 shadow-xs"
                            >
                              <RotateCcw size={12} />
                              <span>Học lại</span>
                            </Link>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DebateSessionDetailModal
        session={detailSession}
        retryTo="/debater/debate"
        onClose={() => setDetailSession(null)}
      />
    </div>
  );
};

export default DebateHistory;
