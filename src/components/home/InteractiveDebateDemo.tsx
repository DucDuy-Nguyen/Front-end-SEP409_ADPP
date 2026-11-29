import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Mic,
  RotateCcw,
  Scale,
  ThumbsDown,
  ThumbsUp,
  User,
} from "lucide-react";
import AdppMascot from "../common/AdppMascot";

type Stance = "pro" | "con";
type SimPhase = "thinking" | "typing" | "evaluated";

interface DemoContent {
  stanceLabel: string;
  badgeColor: string;
  userArgument: string;
  userEvidence: string;
  aiRebuttal: string;
  aiCoachingTip: string;
  scores: {
    logic: number;
    evidence: number;
    rebuttal: number;
  };
  overall: number;
}

const DEMO_TOPIC = "Mạng xã hội mang lại nhiều lợi ích hơn tác hại.";

const DEMO_DATA: Record<Stance, DemoContent> = {
  pro: {
    stanceLabel: "Phe Ủng hộ (PRO)",
    badgeColor: "bg-[#4F46E5] text-white",
    userArgument:
      "Mạng xã hội giúp dân chủ hóa tri thức: sinh viên ở mọi khu vực đều có thể tiếp cận bài giảng mở, cộng đồng học thuật và cơ hội kết nối cố vấn chuyên môn với chi phí rất thấp.",
    userEvidence:
      "Ví dụ minh họa: Các nhóm tự học trực tuyến và diễn đàn học thuật mở giúp người học trao đổi tài liệu, giải đáp bài tập và luyện kỹ năng phản biện mỗi ngày.",
    aiRebuttal:
      "Lập luận về khả năng tiếp cận tri thức rất thuyết phục. Tuy nhiên, khi thuật toán ưu tiên nội dung gây chú ý thay vì tính chính xác, người dùng dễ rơi vào 'buồng vang thông tin' — liệu lợi ích kết nối có bù đắp được rủi ro sai lệch nhận thức?",
    aiCoachingTip:
      "Gợi ý từ AI Coach: Hãy bổ sung cơ chế kiểm chứng chéo nguồn tin và vai trò của kỹ năng đọc hiểu số để trả lời trực diện phản biện về tin giả.",
    scores: {
      logic: 88,
      evidence: 85,
      rebuttal: 91,
    },
    overall: 88,
  },
  con: {
    stanceLabel: "Phe Phản đối (CON)",
    badgeColor: "bg-cyan-600 text-white",
    userArgument:
      "Thuật toán tối ưu hóa thời gian giữ chân người dùng đang khuyến khích tiêu thụ nội dung ngắn liên tục, làm suy giảm khả năng tập trung sâu và gia tăng áp lực so sánh xã hội ở người trẻ.",
    userEvidence:
      "Ví dụ minh họa: Việc tiếp xúc liên tục với luồng thông tin ngắn khiến thời gian dành cho đọc tài liệu chuyên sâu và nghỉ ngơi chất lượng bị thu hẹp đáng kể.",
    aiRebuttal:
      "Bạn đã chỉ ra đúng cơ chế vận hành của thuật toán gợi ý. Nhưng nếu quy toàn bộ hệ quả cho nền tảng, ta có thể bỏ qua tác động tích cực từ các cộng đồng học tập và công cụ quản lý thời gian số đang ngày càng phổ biến.",
    aiCoachingTip:
      "Gợi ý từ AI Coach: So sánh sức ảnh hưởng mặc định của thuật toán nền tảng với giới hạn tự kiểm soát của cá nhân để tăng trọng lượng lập luận.",
    scores: {
      logic: 90,
      evidence: 86,
      rebuttal: 87,
    },
    overall: 88,
  },
};

export interface InteractiveDebateDemoProps {
  onStartPractice?: () => void;
}

export const InteractiveDebateDemo: React.FC<InteractiveDebateDemoProps> = ({
  onStartPractice,
}) => {
  const [stance, setStance] = useState<Stance>("pro");
  const [runId, setRunId] = useState(0);
  const [phase, setPhase] = useState<SimPhase>("thinking");
  const [typedChars, setTypedChars] = useState(0);
  const [animatedScore, setAnimatedScore] = useState(0);

  const current = DEMO_DATA[stance];

  // Orchestrate: thinking -> typing -> evaluated
  useEffect(() => {
    setPhase("thinking");
    setTypedChars(0);
    setAnimatedScore(0);

    const thinkTimer = window.setTimeout(() => {
      setPhase("typing");
    }, 650);

    return () => window.clearTimeout(thinkTimer);
  }, [stance, runId]);

  useEffect(() => {
    if (phase !== "typing") return;
    const total = current.aiRebuttal.length;
    const interval = window.setInterval(() => {
      setTypedChars((prev) => {
        const next = Math.min(prev + 4, total);
        if (next >= total) {
          window.clearInterval(interval);
          setPhase("evaluated");
        }
        return next;
      });
    }, 18);

    return () => window.clearInterval(interval);
  }, [phase, current.aiRebuttal]);

  useEffect(() => {
    if (phase !== "evaluated") return;
    let frame = 0;
    const target = current.overall;
    const steps = 24;
    const timer = window.setInterval(() => {
      frame += 1;
      const p = Math.min(frame / steps, 1);
      setAnimatedScore(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p >= 1) window.clearInterval(timer);
    }, 20);
    return () => window.clearInterval(timer);
  }, [phase, current.overall]);

  const handleSelectStance = (next: Stance) => {
    setStance(next);
    setRunId((r) => r + 1);
  };

  return (
    <div className="rounded-[2rem] border border-slate-200/90 bg-white/95 p-5 sm:p-8 shadow-2xl shadow-indigo-950/[0.06] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
            <Scale className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-cyan-400">
                Mini Debate Simulator
              </span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Dữ liệu mô phỏng • Không trừ credit
              </span>
            </div>
            <h3 className="mt-0.5 text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              “{DEMO_TOPIC}”
            </h3>
          </div>
        </div>

        {/* Stance Toggle with Animated Indicator + Replay */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative inline-flex rounded-full bg-slate-100 p-1 dark:bg-slate-800">
            {(["pro", "con"] as const).map((key) => {
              const active = stance === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleSelectStance(key)}
                  className={`relative z-10 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="demoStancePill"
                      transition={{ type: "spring", stiffness: 360, damping: 28 }}
                      className={`absolute inset-0 -z-10 rounded-full shadow-sm ${
                        key === "pro" ? "bg-[#172554]" : "bg-cyan-600"
                      }`}
                    />
                  )}
                  {key === "pro" ? (
                    <>
                      <ThumbsUp className="h-3.5 w-3.5" />
                      Ủng hộ (PRO)
                    </>
                  ) : (
                    <>
                      <ThumbsDown className="h-3.5 w-3.5" />
                      Phản đối (CON)
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setRunId((r) => r + 1)}
            title="Phát lại mô phỏng"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Phát lại
          </button>
        </div>
      </div>

      {/* Main Simulator Grid */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 7 cols: Debater Turn -> AI Thinking / Typing Rebuttal */}
        <div className="space-y-4 lg:col-span-7">
          {/* Debater Turn Card */}
          <motion.div
            key={`user-${stance}-${runId}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="rounded-2xl border border-slate-200/90 bg-slate-50/90 p-4 sm:p-5 dark:border-slate-700/80 dark:bg-slate-800/60"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#172554] text-white shadow-xs">
                  <User className="h-4 w-4" />
                </span>
                <div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${current.badgeColor}`}
                  >
                    {current.stanceLabel}
                  </span>
                </div>
              </div>

              {/* Simulated Voice Waveform */}
              <div className="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-500 shadow-xs dark:bg-slate-900 dark:text-slate-300">
                <Mic className="h-3 w-3 text-indigo-600 dark:text-cyan-400" />
                <div className="flex items-center gap-0.5">
                  {[6, 11, 8, 13, 7].map((h, idx) => (
                    <motion.span
                      key={idx}
                      animate={{ height: [4, h, 4] }}
                      transition={{ duration: 1.1, repeat: Infinity, delay: idx * 0.12 }}
                      className="w-0.5 rounded-full bg-indigo-500"
                      style={{ height: h }}
                    />
                  ))}
                </div>
                <span>01:15</span>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
              {current.userArgument}
            </p>
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-slate-200/70 bg-white px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <span>{current.userEvidence}</span>
            </div>
          </motion.div>

          {/* AI Mascot Rebuttal Card */}
          <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/90 via-white to-cyan-50/70 p-4 sm:p-5 dark:border-indigo-800/60 dark:from-indigo-950/50 dark:via-slate-900 dark:to-cyan-950/30">
            <div className="mb-3 flex items-center gap-3">
              <AdppMascot
                mood={phase === "thinking" ? "thinking" : "speaking"}
                size="xs"
              />
              <div>
                <p className="text-xs font-semibold text-[#172554] dark:text-indigo-200">
                  ADPP AI Đối thủ ({stance === "pro" ? "Phe CON" : "Phe PRO"})
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {phase === "thinking"
                    ? "Đang phân tích cấu trúc luận điểm..."
                    : phase === "typing"
                    ? "Đang phản biện..."
                    : "Đã hoàn tất phản biện mô phỏng"}
                </p>
              </div>
            </div>

            {phase === "thinking" ? (
              <div className="flex items-center gap-2 py-3 text-sm text-indigo-700 dark:text-indigo-300">
                <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-500" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-500 [animation-delay:0.15s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-cyan-500 [animation-delay:0.3s]" />
                <span className="ml-1 text-xs font-medium">Đang đối chiếu dẫn chứng &amp; tìm điểm phản biện...</span>
              </div>
            ) : (
              <p className="min-h-[68px] text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {current.aiRebuttal.slice(0, typedChars)}
                {phase === "typing" && (
                  <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-indigo-600 align-middle" />
                )}
              </p>
            )}
          </div>
        </div>

        {/* Right 5 cols: Animated Rubric Progress + Coaching Tip + CTA */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5 dark:border-slate-700/80 dark:bg-slate-800/70 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AdppMascot mood="evaluation" size="xs" />
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Đánh giá Rubric mô phỏng
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    Điểm minh họa theo lượt nói
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-indigo-100 px-3 py-1 text-sm font-bold tabular-nums text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                {phase === "evaluated" ? `${animatedScore}/100` : "--/100"}
              </span>
            </div>

            {/* Animated Progress Bars */}
            <div className="space-y-3">
              {[
                { label: "Tính logic & cấu trúc", value: current.scores.logic, color: "bg-indigo-600" },
                { label: "Chất lượng dẫn chứng", value: current.scores.evidence, color: "bg-cyan-500" },
                { label: "Khả năng phản biện", value: current.scores.rebuttal, color: "bg-emerald-500" },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {bar.label}
                    </span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                      {phase === "evaluated" ? `${bar.value}%` : "..."}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: phase === "evaluated" ? `${bar.value}%` : "12%" }}
                      transition={{ duration: 0.55, ease: "easeOut" }}
                      className={`h-full rounded-full ${bar.color}`}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Coaching Tip appears after evaluation */}
            <AnimatePresence>
              {phase === "evaluated" && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className="rounded-xl border border-teal-200/80 bg-teal-50/80 p-3.5 dark:border-teal-800/60 dark:bg-teal-950/40"
                >
                  <div className="flex items-start gap-2">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                    <p className="text-xs leading-relaxed text-teal-900 dark:text-teal-200">
                      {current.aiCoachingTip}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={onStartPractice}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#172554] px-5 py-3 text-xs sm:text-sm font-semibold text-white shadow-md transition hover:bg-indigo-700"
          >
            Bắt đầu tranh biện thật ngay
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default InteractiveDebateDemo;
