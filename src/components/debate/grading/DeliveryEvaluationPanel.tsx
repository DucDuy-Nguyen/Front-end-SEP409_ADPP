import React, { useState } from "react";
import { Activity, ChevronDown, Eye, Gauge, Info, Mic, Smile, Sparkles } from "lucide-react";
import type { SessionDeliverySummary } from "../../../utils/deliverySummary";
import { emotionLabelVi } from "../../../utils/emotionLabels";

interface DeliveryEvaluationPanelProps {
  summary: SessionDeliverySummary | null;
  title?: string;
  emptyMessage?: string;
  compact?: boolean;
}

const DeliveryEvaluationPanel: React.FC<DeliveryEvaluationPanelProps> = ({
  summary,
  title = "Đánh giá giọng nói & Phong thái",
  emptyMessage = "Phiên tranh biện này chưa có dữ liệu ghi âm giọng nói hoặc camera.",
  compact = false,
}) => {
  const [showFormula, setShowFormula] = useState(false);

  if (!summary) {
    return (
      <section
        data-testid="delivery-evaluation-empty"
        className="bg-white dark:bg-[#0C1627] p-5 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center shrink-0">
            <Mic size={18} />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-[#F8FAFC]">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{emptyMessage}</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="delivery-evaluation-panel"
      aria-labelledby="delivery-eval-heading"
      className={`bg-white dark:bg-[#0C1627] ${compact ? "p-4 rounded-2xl" : "p-6 rounded-3xl"} border border-slate-200 dark:border-slate-800 shadow-xs space-y-4`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#0B5ED7] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
            <Mic size={18} />
          </div>
          <div>
            <h2
              id="delivery-eval-heading"
              className="text-base sm:text-lg font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight"
            >
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Chỉ số bổ trợ kỹ năng trình bày (Whisper/Deepgram &amp; DeepFace YuNet) — tách biệt, không cộng vào điểm lập luận tổng.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFormula((v) => !v)}
            aria-expanded={showFormula}
            data-testid="delivery-formula-toggle"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <Info size={13} />
            Cách tính điểm
            <ChevronDown
              size={13}
              className={`transition-transform duration-150 ${showFormula ? "rotate-180" : ""}`}
            />
          </button>
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-950/50 text-[#0B5ED7] dark:text-[#60A5FA] border border-blue-200/70 dark:border-blue-800/50">
            {summary.turns.length} lượt ghi âm
          </span>
        </div>
      </div>

      {/* Expandable Transparent Formula Breakdown for Judges & Defense Committee */}
      {showFormula && (
        <div
          data-testid="delivery-formula-details"
          className="p-4 rounded-2xl bg-slate-50/90 dark:bg-[#060d1a] border border-slate-200/80 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-2.5"
        >
          <p className="font-bold text-slate-900 dark:text-white">
            Công thức định lượng minh bạch (tính trực tiếp bằng thuật toán, không do LLM ước đoán):
          </p>
          <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
            <li>
              <span className="font-semibold text-slate-900 dark:text-white">Phong thái (/100):</span>{" "}
              <code className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                0.4 × Điềm tĩnh + 0.3 × Điểm tốc độ + 0.3 × Độ trôi chảy
              </code>{" "}
              <span className="text-[#0B5ED7] dark:text-[#60A5FA] font-semibold">
                (Phiên này: 0.4×{summary.avgComposure} + 0.3×{summary.avgPaceScore} + 0.3×{summary.avgFluency} ≈ {summary.overallDemeanorScore}/100)
              </span>
            </li>
            <li>
              <span className="font-semibold text-slate-900 dark:text-white">Tốc độ nói (WPM):</span>{" "}
              Tổng số từ / thời lượng nói (phút). Chuẩn tranh biện <b>110–170 WPM</b> = 100đ; 80–109 hoặc 171–200 WPM = 80đ; ngoài khoảng = 50đ.
            </li>
            <li>
              <span className="font-semibold text-slate-900 dark:text-white">Độ trôi chảy (/100):</span>{" "}
              Gốc 100đ, trừ <b>12đ/từ đệm</b> (<i>ờ, ừm, kiểu, à...</i>), trừ <b>8đ/lần lặp từ liên tiếp</b>, và trừ phạt nhịp ngập ngừng khi nói quá chậm (&lt;95 WPM) hoặc quá gấp (&gt;185 WPM).
            </li>
            <li>
              <span className="font-semibold text-slate-900 dark:text-white">Điềm tĩnh &amp; Cảm xúc (%):</span>{" "}
              Tỷ lệ khung hình giữ biểu cảm bình tĩnh/tích cực (<b>% Bình tĩnh + % Vui vẻ</b>, tối đa 100%) phân tích bằng DeepFace.
            </li>
            <li>
              <span className="font-semibold text-slate-900 dark:text-white">Tương tác mắt (%):</span>{" "}
              Tỷ lệ khung hình nhìn thẳng camera đo bằng hình học 2 mắt <b>YuNet</b> (căn giữa khung hình, góc quay ngang yaw ≤ 0.13, góc cúi/ngẩng pitch 0.22–0.48, độ nghiêng đầu ≤ 0.28).
            </li>
          </ul>
        </div>
      )}

      {/* 5 Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-2xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-800/40 space-y-1">
          <span className="text-[11px] font-bold text-[#0B5ED7] dark:text-[#60A5FA] flex items-center gap-1">
            <Sparkles size={12} />
            Phong thái
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-white">
            {summary.overallDemeanorScore}
            <span className="text-xs font-semibold text-slate-400"> /100</span>
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">40% Điềm tĩnh · 30% Tốc độ · 30% Trôi chảy</p>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060d1a] border border-slate-200/80 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Gauge size={12} />
            Tốc độ nói
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-white">
            {summary.avgWpm}
            <span className="text-xs font-semibold text-slate-400"> WPM</span>
          </p>
          {summary.paceEvaluation && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{summary.paceEvaluation}</p>
          )}
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060d1a] border border-slate-200/80 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Activity size={12} />
            Độ trôi chảy
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-white">
            {summary.avgFluency}
            <span className="text-xs font-semibold text-slate-400"> /100</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{summary.totalFillers} từ đệm</p>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060d1a] border border-slate-200/80 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Smile size={12} />
            Điềm tĩnh &amp; Cảm xúc
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-white">
            {summary.avgComposure}
            <span className="text-xs font-semibold text-slate-400">%</span>
          </p>
          <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            {emotionLabelVi(summary.dominantEmotion)}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#060d1a] border border-slate-200/80 dark:border-slate-800 space-y-1">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Eye size={12} />
            Tương tác mắt
          </span>
          <p className="text-xl font-black text-slate-900 dark:text-white">
            {summary.avgEyeContact}
            <span className="text-xs font-semibold text-slate-400">%</span>
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">Nhìn thẳng camera (YuNet)</p>
        </div>
      </div>

      {/* Per-turn breakdown */}
      {summary.turns.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Chi tiết theo từng lượt nói
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {summary.turns.map((turn, idx) => (
              <div
                key={turn.argumentId || idx}
                className="p-3 rounded-2xl bg-slate-50/80 dark:bg-[#060d1a] border border-slate-200/70 dark:border-slate-800 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between font-bold text-slate-800 dark:text-slate-100">
                  <span>{turn.stageLabel}</span>
                  <span className="text-[#0B5ED7] dark:text-[#60A5FA]">{turn.overallDemeanorScore}/100</span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <span>🎙 {turn.wpm} WPM</span>
                  <span>💧 {turn.fluencyScore}/100 ({turn.fillerCount} đệm)</span>
                  <span>😊 {emotionLabelVi(turn.dominantEmotion)} ({turn.composureScore}%)</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export default DeliveryEvaluationPanel;

