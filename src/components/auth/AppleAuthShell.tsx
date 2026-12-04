import React, { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle2, Mic, Sparkles, Trophy } from "lucide-react";
import AppLogo from "../common/AppLogo";
import AdppMascot from "../common/AdppMascot";
import heroDebate3d from "../../assets/images/hero-debate-3d.webp";
import teamDebate3d from "../../assets/images/team-debate-3d.webp";
import aiCoaching3d from "../../assets/images/ai-coaching-3d.webp";

export type AuthShellVariant = "login" | "register" | "recovery";

export interface AppleAuthShellProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
  footer?: ReactNode;
  variant?: AuthShellVariant;
}

const VARIANT_CONTENT: Record<
  AuthShellVariant,
  {
    headline: string;
    description: string;
    highlights: string[];
    image: string;
    imageAlt: string;
    mascotMood: "welcome" | "celebrating" | "thinking";
    bubbleText: string;
  }
> = {
  login: {
    headline: "Khởi đầu hành trình trở thành người tranh biện tự tin.",
    description:
      "Luyện tập tranh biện thông minh cùng AI, rèn luyện tư duy phản biện sắc bén và nhận đánh giá Rubric chi tiết mỗi ngày.",
    highlights: [
      "Tranh biện thông minh với AI",
      "Phát triển kỹ năng lập luận",
      "Nhận phản hồi và cải thiện mỗi ngày",
    ],
    image: heroDebate3d,
    imageAlt: "Minh họa 3D sinh viên tranh biện cùng AI",
    mascotMood: "welcome",
    bubbleText: "Chào mừng bạn trở lại ADPP!",
  },
  register: {
    headline: "Bắt đầu hành trình tranh biện của bạn.",
    description:
      "Tạo tài khoản miễn phí để thực hành 1-1 với AI, tham gia phòng đấu 1v1, 2v2 và chinh phục các giải đấu tranh biện.",
    highlights: [
      "Chọn chủ đề đa dạng & chuẩn cấu trúc",
      "Chấm điểm Rubric khách quan từng lượt",
      "Theo dõi tiến bộ & thành tích cá nhân",
    ],
    image: teamDebate3d,
    imageAlt: "Minh họa 3D sinh viên bắt đầu hành trình tranh biện",
    mascotMood: "celebrating",
    bubbleText: "Sẵn sàng cho phiên đầu tiên!",
  },
  recovery: {
    headline: "Khôi phục quyền truy cập an toàn & nhanh chóng.",
    description:
      "Xác thực tài khoản qua mã OTP gửi về email để tiếp tục hành trình rèn luyện tư duy phản biện cùng ADPP.",
    highlights: [
      "Bảo mật xác thực hai lớp qua Email OTP",
      "Khôi phục mật khẩu nhanh trong 1 phút",
      "Bảo toàn toàn bộ lịch sử luyện tập",
    ],
    image: aiCoaching3d,
    imageAlt: "Minh họa 3D trợ lý AI hỗ trợ xác thực",
    mascotMood: "thinking",
    bubbleText: "ADPP luôn bảo vệ tài khoản của bạn",
  },
};

/**
 * ADPP V4 Split-Screen Authentication Shell:
 * - Desktop: 50% Navy-Indigo-Cyan 3D visual showcase + Mascot / 50% high-contrast form
 * - Mobile: Form prioritized immediately at top (no giant banner blocking inputs)
 */
const AppleAuthShell: React.FC<AppleAuthShellProps> = ({
  children,
  title,
  subtitle,
  footer,
  variant = "login",
}) => {
  const meta = VARIANT_CONTENT[variant];

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#F8FAFC] dark:bg-[#050A13] flex items-stretch">
      {/* LEFT 50% — Deep Navy-Indigo-Cyan 3D Showcase (Desktop only) */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#172554] to-[#0E7490] p-10 xl:p-14 flex-col justify-between text-white">
        {/* Decorative Orbital Lines */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 600"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
        >
          <circle cx="300" cy="300" r="240" fill="none" stroke="white" strokeDasharray="6 8" />
          <circle cx="300" cy="300" r="170" fill="none" stroke="#22D3EE" strokeDasharray="4 6" />
        </svg>

        {/* Top Brand + Back Link */}
        <div className="relative z-10 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2.5 group">
            <AppLogo size={36} />
            <div>
              <span className="block font-bold text-lg tracking-tight text-white leading-none">
                ADPP
              </span>
              <span className="text-[10px] font-semibold text-cyan-300 uppercase tracking-wider">
                AI Debate Platform
              </span>
            </div>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Trang chủ
          </Link>
        </div>

        {/* Center 3D Visual + Floating Mascot & Waveform */}
        <div className="relative z-10 my-auto py-6 flex flex-col items-center">
          <div className="relative w-full max-w-[470px]">
            {/* Floating Speech Bubble + Mascot */}
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
              className="mb-3 flex items-center justify-center gap-2.5"
            >
              <AdppMascot mood={meta.mascotMood} size="sm" />
              <div className="rounded-2xl border border-white/20 bg-white/12 px-3.5 py-2 text-xs font-medium text-cyan-100 backdrop-blur-md shadow-lg">
                “{meta.bubbleText}”
              </div>
            </motion.div>

            {/* Transparent 3D Illustration */}
            <motion.img
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55 }}
              src={meta.image}
              alt={meta.imageAlt}
              className="mx-auto h-auto max-h-[265px] w-auto object-contain drop-shadow-[0_22px_32px_rgba(0,0,0,0.45)]"
            />

            {/* Floating Voice Waveform Pill */}
            <div className="mt-4 flex items-center justify-center gap-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 backdrop-blur-md">
                <Mic className="h-3.5 w-3.5 text-cyan-300" />
                <div className="flex items-center gap-0.5">
                  {[6, 12, 8, 14, 9, 11].map((h, i) => (
                    <motion.span
                      key={i}
                      animate={{ height: [4, h, 4] }}
                      transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.1 }}
                      className="w-0.5 rounded-full bg-cyan-300"
                      style={{ height: h }}
                    />
                  ))}
                </div>
                <span className="text-[11px] font-medium text-white">Giọng nói AI</span>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-medium text-amber-200 backdrop-blur-md">
                {variant === "register" ? (
                  <>
                    <Trophy className="h-3.5 w-3.5 text-amber-300" />
                    <span>Chấm điểm &amp; Giải đấu</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                    <span>Phản hồi tức thì</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Value Proposition */}
        <div className="relative z-10 space-y-3">
          <h2 className="text-2xl xl:text-[26px] font-semibold leading-snug tracking-tight text-white">
            {meta.headline}
          </h2>
          <p className="text-xs xl:text-sm leading-relaxed text-slate-200 max-w-lg">
            {meta.description}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1">
            {meta.highlights.map((h) => (
              <span
                key={h}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-200"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                {h}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* RIGHT 50% — High-Contrast Form Area (Prioritized on Mobile) */}
      <div className="w-full lg:w-1/2 flex flex-col justify-center px-4 py-10 sm:px-8 sm:py-12 lg:px-12 xl:px-16">
        <motion.main
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mx-auto w-full max-w-[440px]"
        >
          {/* Mobile Compact Header */}
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link to="/" className="inline-flex items-center gap-2">
              <AppLogo size={34} />
              <span className="font-bold text-base text-[#172554] dark:text-white">
                ADPP
              </span>
            </Link>
            <AdppMascot mood={meta.mascotMood} size="xs" />
          </div>

          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-xl shadow-slate-900/[0.04] dark:border-slate-800 dark:bg-slate-900">
            {children}
          </div>

          {footer && (
            <div className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
              {footer}
            </div>
          )}
        </motion.main>
      </div>
    </div>
  );
};

export default AppleAuthShell;
