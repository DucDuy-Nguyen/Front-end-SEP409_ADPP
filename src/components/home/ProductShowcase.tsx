import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Bot,
  CheckCircle2,
  Clock,
  Mic,
  Swords,
  Trophy,
  Users,
} from "lucide-react";

type ShowcaseTabId = "ai-room" | "human-room" | "rubric" | "bracket";

interface TabDef {
  id: ShowcaseTabId;
  label: string;
  urlPath: string;
  caption: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const TABS: TabDef[] = [
  {
    id: "ai-room",
    label: "Phòng Tranh biện AI",
    urlPath: "adpp.app/debater/debate/ai-session",
    caption: "Phòng tranh biện 1-1 cùng AI hỗ trợ chuyển giọng nói thành văn bản, đếm giờ từng lượt và đọc phản hồi giọng nói.",
    Icon: Bot,
  },
  {
    id: "human-room",
    label: "Phòng Tranh biện 1v1 / 2v2",
    urlPath: "adpp.app/debater/1v1/room",
    caption: "Phòng thi đấu trực tuyến 1v1 & 2v2 với cấu trúc lượt nói rõ ràng cho hai phe Ủng hộ / Phản đối.",
    Icon: Swords,
  },
  {
    id: "rubric",
    label: "Chấm điểm theo tiêu chí",
    urlPath: "adpp.app/debater/debate/result",
    caption: "Bảng đánh giá chi tiết từng lượt: Logic, Dẫn chứng, Phản biện và Gợi ý cải thiện.",
    Icon: BarChart3,
  },
  {
    id: "bracket",
    label: "Sơ đồ Giải đấu",
    urlPath: "adpp.app/debater/competitions",
    caption: "Theo dõi các vòng đấu, lịch thi đấu và bảng xếp hạng minh bạch trong các giải đấu chính thức.",
    Icon: Trophy,
  },
];

export const ProductShowcase: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ShowcaseTabId>("ai-room");
  const currentTab = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <div id="product-showcase" className="scroll-mt-24 space-y-6">
      {/* Section Header */}
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
          Giao diện thực tế trên ADPP
        </span>
        <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Khám phá không gian luyện tập &amp; thi đấu
        </h2>
        <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
          Chuyển đổi giữa các chế độ để xem trước giao diện phòng tranh biện, bảng chấm điểm Rubric và giải đấu.
        </p>
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {TABS.map((tab) => {
          const active = tab.id === activeTab;
          const Icon = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                active
                  ? "bg-[#172554] text-white shadow-md dark:bg-indigo-600"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Browser Mockup Frame */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-2xl shadow-indigo-950/[0.06] dark:border-slate-800 dark:bg-slate-900">
        {/* Top Browser Chrome */}
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-100/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/70">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>
          <div className="rounded-full bg-white px-4 py-1 text-[11px] font-medium text-slate-500 shadow-xs dark:bg-slate-900 dark:text-slate-400">
            {currentTab.urlPath}
          </div>
          <span className="hidden sm:inline-block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            UI Preview
          </span>
        </div>

        {/* Dynamic Screen Content */}
        <div className="p-5 sm:p-8 bg-[#F8FAFC] dark:bg-slate-950">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
            >
              {activeTab === "ai-room" && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-8 space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                      <div>
                        <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                          Vòng 2 • Phản biện (Rebuttal)
                        </span>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                          Chủ đề: Ứng dụng AI trong giảng dạy đại học
                        </h4>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        <Clock className="h-3.5 w-3.5" />
                        01:45
                      </span>
                    </div>
                    <div className="space-y-3">
                      <div className="ml-auto max-w-[85%] rounded-2xl bg-[#172554] px-4 py-3 text-xs leading-relaxed text-white">
                        AI giúp cá nhân hóa lộ trình học tập và hỗ trợ sinh viên tự luyện phản biện ngoài giờ lên lớp...
                      </div>
                      <div className="mr-auto max-w-[85%] rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs leading-relaxed text-slate-800 dark:border-indigo-800/60 dark:bg-indigo-950/40 dark:text-slate-200">
                        <strong>AI Đối thủ (CON):</strong> Điểm cần cân nhắc là sự phụ thuộc vào công cụ nếu thiếu khung đánh giá năng lực tư duy độc lập...
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800">
                      <span className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-300">
                        <Mic className="h-4 w-4 text-indigo-600" />
                        Nhấn để ghi âm &amp; gửi lượt nói
                      </span>
                      <span className="rounded-full bg-indigo-600 px-3.5 py-1 text-[11px] font-semibold text-white">
                        Dừng &amp; Gửi
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4 space-y-3">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Trạng thái phiên đấu
                    </p>
                    {["Vòng 1: Mở đầu (Opening)", "Vòng 2: Phản biện (Rebuttal)", "Vòng 3: Kết luận (Closing)"].map(
                      (round, idx) => (
                        <div
                          key={round}
                          className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium ${
                            idx === 1
                              ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                              : "bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{round}</span>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}

              {activeTab === "human-room" && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-indigo-200 bg-white p-5 dark:border-indigo-800/60 dark:bg-slate-900 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white">
                        Phe Ủng hộ (PRO)
                      </span>
                      <Users className="h-4 w-4 text-indigo-500" />
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Đội A • Đang trình bày lượt Mở đầu
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Kết nối thời gian thực qua SignalR, đồng bộ bộ đếm giờ và nhật ký lập luận giữa hai đội.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-cyan-200 bg-white p-5 dark:border-cyan-800/60 dark:bg-slate-900 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-cyan-600 px-3 py-1 text-xs font-semibold text-white">
                        Phe Phản đối (CON)
                      </span>
                      <Clock className="h-4 w-4 text-cyan-500" />
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Đội B • Đang chuẩn bị phản biện
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Ghi chú nhanh ngay trong phòng thi và nhận tổng hợp kết quả từ hệ thống khi kết thúc.
                    </p>
                  </div>
                </div>
              )}

              {activeTab === "rubric" && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {[
                    { title: "Cấu trúc Logic", score: "9.0 / 10", note: "Luận điểm rõ ràng, liên kết chặt chẽ" },
                    { title: "Dẫn chứng & Ví dụ", score: "8.5 / 10", note: "Minh họa sát chủ đề, dễ kiểm chứng" },
                    { title: "Phản biện trực diện", score: "8.8 / 10", note: "Trả lời đúng trọng tâm lập luận đối thủ" },
                  ].map((card) => (
                    <div
                      key={card.title}
                      className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {card.title}
                      </p>
                      <p className="mt-1.5 text-2xl font-bold text-indigo-600 dark:text-cyan-400">
                        {card.score}
                      </p>
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                        {card.note}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {activeTab === "bracket" && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {[
                    { round: "Vòng Bảng", match: "Đội 01 vs Đội 04", status: "Đã hoàn tất" },
                    { round: "Bán kết", match: "Đội 01 vs Đội 02", status: "Đang diễn ra" },
                    { round: "Chung kết", match: "Chờ xác định", status: "Sắp diễn ra" },
                  ].map((item) => (
                    <div
                      key={item.round}
                      className="rounded-2xl border border-amber-200/80 bg-white p-5 dark:border-amber-800/50 dark:bg-slate-900"
                    >
                      <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        {item.round}
                      </span>
                      <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                        {item.match}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {item.status}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
            {currentTab.caption}
          </p>
        </div>
      </div>
    </div>
  );
};

export default ProductShowcase;
