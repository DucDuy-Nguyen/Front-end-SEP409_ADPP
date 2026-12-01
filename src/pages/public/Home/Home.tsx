import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { matchesTabPath } from "../../../constants/matchesRoutes";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Brain,
  CheckCircle2,
  Compass,
  Gavel,
  Lightbulb,
  MessageSquare,
  Mic,
  Scale,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { useAuth } from "../../../hooks/useAuth";
import { ROLES } from "../../../utils/constants";
import InteractiveDebateDemo from "../../../components/home/InteractiveDebateDemo";
import AuthModal from "../../../components/auth/AuthModal";
import AdppMascot from "../../../components/common/AdppMascot";
import { HeroDebateIllustration } from "../../../components/home/DebateIllustrations";
import ProductShowcase from "../../../components/home/ProductShowcase";

import debateExplained3d from "../../../assets/images/debate-explained-3d.webp";
import aiOpponent3d from "../../../assets/images/ai-opponent-3d.webp";
import humanDebate3d from "../../../assets/images/human-debate-3d.webp";
import teamDebate3d from "../../../assets/images/team-debate-3d.webp";
import aiEvaluation3d from "../../../assets/images/ai-evaluation-3d.webp";
import aiCoaching3d from "../../../assets/images/ai-coaching-3d.webp";
import competition3d from "../../../assets/images/competition-3d.webp";
import criticalThinking3d from "../../../assets/images/critical-thinking-3d.webp";

const fadeUpVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.48, ease: [0.22, 1, 0.36, 1] as const },
  },
};

export const Home: React.FC = () => {
  const { isAuthenticated, role } = useAuth();
  const navigate = useNavigate();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<"login" | "register">("register");
  const [activeDebateStep, setActiveDebateStep] = useState(0);

  const getDashboardPath = () => {
    const r = String(role);
    if (r === "Administrator" || r === "Admin" || r === ROLES.ADMIN) {
      return "/admin/dashboard";
    }
    if (r === "Organizer" || r === ROLES.ORGANIZER) {
      return "/organizer/dashboard";
    }
    return "/debater/dashboard";
  };

  const handlePrimaryAction = (preferredTab: "login" | "register" = "register") => {
    if (isAuthenticated) {
      navigate(getDashboardPath());
      return;
    }
    setAuthModalTab(preferredTab);
    setAuthModalOpen(true);
  };

  const debateFlowSteps = [
    {
      step: "01",
      title: "Luận điểm (Claim)",
      desc: "Khẳng định rõ ràng quan điểm cốt lõi của phe Ủng hộ hoặc Phản đối ngay từ đầu lượt nói.",
    },
    {
      step: "02",
      title: "Dẫn chứng (Evidence)",
      desc: "Đưa ra lập luận nhân quả và ví dụ thực tế để chứng minh tính thuyết phục.",
    },
    {
      step: "03",
      title: "Phản biện (Rebuttal)",
      desc: "Chỉ ra điểm yếu logic hoặc hệ quả chưa được xét đến trong lập luận của đối phương.",
    },
    {
      step: "04",
      title: "Kết luận (Impact)",
      desc: "Tổng kết tác động lớn nhất để khẳng định vì sao lập luận của bạn có trọng lượng hơn.",
    },
  ];

  return (
    <div className="overflow-x-hidden bg-[#F8FAFC] text-[#0F172A] dark:bg-[#050A13] dark:text-slate-100">
      {/* =====================================================================
          SECTION 1: HERO (Frameless 3D Scene + Layered Floating UI + Natural Glow)
         ===================================================================== */}
      <section className="relative bg-gradient-to-b from-white via-[#F8FAFC] to-[#EEF2FF]/60 pb-12 pt-8 sm:pb-16 sm:pt-12 dark:from-[#050A13] dark:via-[#070D1A] dark:to-[#0B1224]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(circle_at_68%_32%,rgba(79,70,229,0.12),transparent_48%),radial-gradient(circle_at_18%_25%,rgba(6,182,212,0.10),transparent_42%)]"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left ~45% (5 cols) */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-5 space-y-5"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 shadow-xs dark:border-indigo-800/70 dark:bg-slate-900 dark:text-indigo-300">
                <Sparkles className="h-3.5 w-3.5 text-cyan-500" />
                <span>ADPP • Nền tảng luyện tập tranh biện AI</span>
              </div>

              <h1 className="text-[clamp(1.85rem,3.3vw,2.75rem)] font-semibold leading-[1.16] tracking-tight text-[#0F172A] dark:text-white">
                Rèn luyện tư duy phản biện.{" "}
                <span className="bg-gradient-to-r from-[#172554] via-[#4F46E5] to-[#06B6D4] bg-clip-text text-transparent dark:from-indigo-300 dark:via-cyan-300 dark:to-sky-200">
                  Tự tin bảo vệ quan điểm.
                </span>
              </h1>

              <p className="text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
                Nền tảng luyện tập tranh biện thông minh với AI, giúp bạn phát triển khả năng lập luận, phản biện và thuyết phục thông qua những cuộc tranh biện thực tế.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handlePrimaryAction("register")}
                  className="inline-flex items-center gap-2 rounded-full bg-[#172554] px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/20 transition-all hover:-translate-y-0.5 hover:bg-indigo-700"
                >
                  {isAuthenticated ? "Vào bảng điều khiển" : "Bắt đầu luyện tập"}
                  <ArrowRight className="h-4 w-4" />
                </button>

                <a
                  href="#tranh-bien-la-gi"
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-700 shadow-xs transition hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
                >
                  Khám phá nền tảng
                </a>
              </div>

              {!isAuthenticated && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Đã có tài khoản?{" "}
                  <button
                    type="button"
                    onClick={() => handlePrimaryAction("login")}
                    className="font-semibold text-indigo-600 underline-offset-2 hover:underline dark:text-cyan-400"
                  >
                    Đăng nhập ngay
                  </button>
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-200/70 pt-4 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Gavel className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  Đấu 1v1 &amp; Đồng đội 2v2
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <BarChart3 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                  Rubric đa tiêu chí
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Mic className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  Voice-to-Text theo lượt
                </span>
              </div>
            </motion.div>

            {/* Right ~55% (7 cols): Frameless 3D Composition */}
            <div className="lg:col-span-7">
              <HeroDebateIllustration />
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: TRANH BIỆN LÀ GÌ? (Frameless 3D + PRO/CON Exchange + Debate vs Argue)
         ===================================================================== */}
      <section
        id="tranh-bien-la-gi"
        className="scroll-mt-20 py-16 sm:py-20 bg-gradient-to-b from-[#EEF2FF]/60 via-white to-[#F8FAFC] dark:from-[#0B1224] dark:via-[#070D1A] dark:to-[#050A13]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-14">
          <motion.div
            variants={fadeUpVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="mx-auto max-w-2xl text-center"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Compass className="h-3.5 w-3.5" />
              Dễ hiểu cho người mới bắt đầu
            </span>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Tranh biện là gì?
            </h2>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
              Tranh biện là đối thoại có cấu trúc: hai phe bảo vệ hoặc phản bác một chủ đề rõ ràng bằng lý lẽ, dẫn chứng và sự tôn trọng lẫn nhau.
            </p>
          </motion.div>

          {/* Visual Debate Stage (No thick image box) */}
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            {/* Left 6 cols: Frameless transparent 3D debaters */}
            <motion.div
              variants={fadeUpVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="relative flex flex-col items-center lg:col-span-6"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(79,70,229,0.12),rgba(6,182,212,0.08),transparent_70%)] blur-2xl"
              />
              {/* Floating Central Motion Pill */}
              <div className="relative z-10 mb-2 rounded-2xl border border-indigo-200/80 bg-white/95 px-4 py-2.5 text-center shadow-lg backdrop-blur dark:border-indigo-700/60 dark:bg-slate-900/95">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-cyan-400">
                  Chủ đề trung tâm
                </p>
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                  “Mạng xã hội mang lại nhiều lợi ích hơn tác hại.”
                </p>
              </div>
              <img
                src={debateExplained3d}
                alt="Minh họa 3D hai phe Ủng hộ và Phản đối trao đổi lập luận"
                className="relative z-10 h-auto w-full max-w-[520px] object-contain drop-shadow-[0_20px_30px_rgba(15,23,42,0.14)]"
                loading="lazy"
              />
              <div
                aria-hidden="true"
                className="-mt-2 h-4 w-[68%] rounded-[100%] bg-slate-900/12 blur-md dark:bg-black/45"
              />
            </motion.div>

            {/* Right 6 cols: Sequential PRO vs CON bubbles + Interactive 4-part Exchange */}
            <motion.div
              variants={fadeUpVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="lg:col-span-6 space-y-5"
            >
              {/* PRO vs CON Exchange with Connecting Line */}
              <div className="relative grid grid-cols-1 gap-4 sm:grid-cols-2">
                <motion.div
                  initial={{ opacity: 0, x: -12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4 }}
                  className="rounded-2xl border border-indigo-200/80 bg-indigo-50/75 p-4 sm:p-5 dark:border-indigo-800/60 dark:bg-indigo-950/35"
                >
                  <span className="inline-flex items-center rounded-full bg-[#4F46E5] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    Phe Ủng hộ (PRO)
                  </span>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    “Mở rộng cơ hội tiếp cận tri thức và kết nối cộng đồng học tập vượt qua rào cản địa lý.”
                  </p>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, x: 12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.15 }}
                  className="rounded-2xl border border-cyan-200/80 bg-cyan-50/75 p-4 sm:p-5 dark:border-cyan-800/60 dark:bg-cyan-950/35"
                >
                  <span className="inline-flex items-center rounded-full bg-cyan-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    Phe Phản đối (CON)
                  </span>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    “Thuật toán giữ chân người dùng dễ tạo buồng vang thông tin và làm giảm sự tập trung sâu.”
                  </p>
                </motion.div>
              </div>

              {/* Interactive 4-Step Structure */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Luồng trao đổi một lượt tranh biện (nhấn để xem)
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {debateFlowSteps.map((item, idx) => {
                    const active = activeDebateStep === idx;
                    return (
                      <button
                        key={item.step}
                        type="button"
                        onClick={() => setActiveDebateStep(idx)}
                        className={`rounded-xl px-3 py-2.5 text-left transition-all ${
                          active
                            ? "bg-[#172554] text-white shadow-sm dark:bg-indigo-600"
                            : "bg-slate-50 text-slate-700 hover:bg-indigo-50 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        <span
                          className={`block text-[10px] font-bold ${
                            active ? "text-cyan-300" : "text-indigo-600 dark:text-cyan-400"
                          }`}
                        >
                          {item.step}
                        </span>
                        <span className="text-xs font-semibold">{item.title.split(" (")[0]}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-xs sm:text-sm text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                  <strong className="text-indigo-700 dark:text-cyan-300">
                    {debateFlowSteps[activeDebateStep].title}:
                  </strong>{" "}
                  {debateFlowSteps[activeDebateStep].desc}
                </p>
              </div>
            </motion.div>
          </div>

          {/* Debate vs Argumentation Comparison */}
          <div
            id="tranh-bien-vs-tranh-cai"
            className="scroll-mt-24 grid grid-cols-1 gap-5 md:grid-cols-2"
          >
            <div className="rounded-2xl border border-rose-200/80 bg-rose-50/60 p-6 dark:border-rose-900/50 dark:bg-rose-950/20">
              <div className="mb-3 flex items-center gap-2 text-rose-700 dark:text-rose-300">
                <XCircle className="h-5 w-5" />
                <h3 className="text-base font-semibold">Tranh cãi thông thường</h3>
              </div>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <li>• Dựa vào cảm tính, dễ công kích cá nhân thay vì lập luận.</li>
                <li>• Nói ngắt lời, thiếu cấu trúc và không có dẫn chứng kiểm chứng.</li>
                <li>• Chỉ muốn thắng bằng âm lượng, bỏ qua góc nhìn của đối phương.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-6 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <div className="mb-3 flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-5 w-5" />
                <h3 className="text-base font-semibold">Tranh biện học thuật trên ADPP</h3>
              </div>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <li>• Có lượt nói, thời gian rõ ràng và cấu trúc Claim – Evidence – Impact.</li>
                <li>• Phản biện trực diện vào logic, không công kích người nói.</li>
                <li>• Giúp cả hai phía mở rộng tư duy và được chấm điểm theo Rubric minh bạch.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: TẠI SAO NÊN HỌC TRANH BIỆN? (Frameless 3D Critical Thinking)
         ===================================================================== */}
      <section className="py-16 sm:py-20 bg-white dark:bg-[#070D1A]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <motion.div
              variants={fadeUpVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="lg:col-span-7 space-y-6"
            >
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300">
                  <Brain className="h-3.5 w-3.5" />
                  Giá trị cốt lõi
                </span>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                  Tại sao nên học tranh biện cùng ADPP?
                </h2>
                <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                  Tranh biện là kỹ năng nền tảng giúp bạn học tập chủ động, thuyết trình tự tin và phản biện sắc bén trong công việc.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  {
                    icon: Brain,
                    title: "Tư duy phản biện sắc bén",
                    desc: "Nhận diện giả định ẩn, lỗ hổng logic và đánh giá thông tin đa chiều.",
                    tint: "bg-indigo-50/70 border-indigo-200/70 dark:bg-indigo-950/30 dark:border-indigo-800/50",
                  },
                  {
                    icon: MessageSquare,
                    title: "Diễn đạt mạch lạc",
                    desc: "Tổ chức ý tưởng theo cấu trúc rõ ràng, nói đúng trọng tâm trong thời gian giới hạn.",
                    tint: "bg-sky-50/70 border-sky-200/70 dark:bg-sky-950/30 dark:border-sky-800/50",
                  },
                  {
                    icon: ShieldCheck,
                    title: "Bản lĩnh trước áp lực",
                    desc: "Luyện phản xạ ứng biến bình tĩnh khi đối mặt với câu hỏi hóc búa.",
                    tint: "bg-teal-50/70 border-teal-200/70 dark:bg-teal-950/30 dark:border-teal-800/50",
                  },
                  {
                    icon: Scale,
                    title: "Đối thoại văn minh",
                    desc: "Lắng nghe tích cực và thuyết phục bằng bằng chứng thay vì cảm tính.",
                    tint: "bg-violet-50/70 border-violet-200/70 dark:bg-violet-950/30 dark:border-violet-800/50",
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className={`rounded-2xl border p-5 transition hover:-translate-y-0.5 ${item.tint}`}
                  >
                    <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-xs dark:bg-slate-900 dark:text-cyan-400">
                      <item.icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>

            {/* Right 5 cols: Frameless 3D Critical Thinking */}
            <motion.div
              variants={fadeUpVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="relative flex flex-col items-center lg:col-span-5"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(6,182,212,0.14),rgba(79,70,229,0.08),transparent_70%)] blur-2xl"
              />
              <img
                src={criticalThinking3d}
                alt="Minh họa 3D rèn luyện tư duy phản biện và kỹ năng lập luận"
                className="relative z-10 h-auto w-full max-w-[420px] object-contain drop-shadow-[0_20px_30px_rgba(15,23,42,0.14)]"
                loading="lazy"
              />
              <div
                aria-hidden="true"
                className="-mt-2 h-4 w-[62%] rounded-[100%] bg-slate-900/12 blur-md dark:bg-black/45"
              />
            </motion.div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: MINI DEBATE SIMULATOR (Interactive Debate Demo)
         ===================================================================== */}
      <section
        id="demo-tranh-bien"
        className="scroll-mt-20 py-16 sm:py-20 bg-gradient-to-b from-white via-[#EEF2FF]/50 to-white dark:from-[#070D1A] dark:via-[#0B1224] dark:to-[#050A13]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUpVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="mx-auto mb-10 max-w-2xl text-center"
          >
            <div className="mb-2 flex justify-center">
              <AdppMascot mood="thinking" size="sm" showBadge />
            </div>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Thử ngay một lượt tranh biện mô phỏng
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Chọn phe Ủng hộ hoặc Phản đối để xem ADPP AI phân tích lập luận, chấm điểm Rubric và đưa ra gợi ý cải thiện.
            </p>
          </motion.div>

          <InteractiveDebateDemo onStartPractice={() => handlePrimaryAction("register")} />
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: BENTO GRID – PASTEL TINTED CARDS & INTEGRATED 3D ASSETS
         ===================================================================== */}
      <section
        id="kham-pha-adpp"
        className="scroll-mt-20 py-16 sm:py-20 bg-white dark:bg-[#050A13]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={fadeUpVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="mx-auto mb-12 max-w-2xl text-center"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              Hệ sinh thái tính năng
            </span>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Mọi công cụ bạn cần để làm chủ nghệ thuật tranh biện
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Từ luyện tập cá nhân với AI đến thi đấu 1v1, 2v2 và các giải đấu tranh biện trực tuyến.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-6">
            {/* 1. AI Practice — Indigo Pastel */}
            <motion.div
              variants={fadeUpVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.15 }}
              className="group overflow-hidden rounded-3xl border border-indigo-200/80 bg-indigo-50/85 p-6 transition hover:shadow-xl md:col-span-4 dark:border-indigo-800/50 dark:bg-indigo-950/35"
            >
              <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
                <div className="sm:col-span-6 space-y-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#4F46E5] text-white shadow-sm">
                    <Bot className="h-5 w-5" />
                  </span>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                    Tranh biện 1v1 với AI
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    Luyện tập mọi lúc qua giọng nói (Voice-to-Text) hoặc văn bản. AI phản biện trực diện và giữ nhịp độ từng vòng đấu.
                  </p>
                  <button
                    type="button"
                    onClick={() => handlePrimaryAction("register")}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
                  >
                    Thử ngay với AI <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="sm:col-span-6 flex justify-center">
                  <img
                    src={aiOpponent3d}
                    alt="Minh họa 3D tranh biện 1v1 với AI"
                    className="h-48 w-auto object-contain drop-shadow-[0_14px_20px_rgba(49,46,129,0.18)] transition duration-500 group-hover:scale-[1.04]"
                    loading="lazy"
                  />
                </div>
              </div>
            </motion.div>

            {/* 2. Evaluation — Lavender Pastel */}
            <motion.div
              variants={fadeUpVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.15 }}
              className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-violet-200/80 bg-violet-50/85 p-6 transition hover:shadow-xl md:col-span-2 dark:border-violet-800/50 dark:bg-violet-950/35"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600 text-white">
                    <BarChart3 className="h-5 w-5" />
                  </span>
                  <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 dark:bg-slate-900/80 dark:text-violet-300">
                    Rubric AI
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Chấm điểm &amp; Phân tích
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  Đánh giá chi tiết từng lượt theo Logic, Dẫn chứng và Phản biện.
                </p>
              </div>
              <div className="mt-4 flex items-end justify-between gap-2">
                <a
                  href="#product-showcase"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300"
                >
                  Xem mẫu Rubric <ArrowRight className="h-3.5 w-3.5" />
                </a>
                <img
                  src={aiEvaluation3d}
                  alt="Minh họa 3D AI chấm điểm phân tích lập luận"
                  className="h-32 w-auto object-contain drop-shadow-[0_12px_18px_rgba(91,33,182,0.16)] transition duration-500 group-hover:scale-[1.04]"
                  loading="lazy"
                />
              </div>
            </motion.div>

            {/* 3. Human Debate 1v1 — Blue Pastel */}
            <motion.div
              variants={fadeUpVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.15 }}
              className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-sky-200/80 bg-sky-50/85 p-6 transition hover:shadow-xl md:col-span-2 dark:border-sky-800/50 dark:bg-sky-950/35"
            >
              <div className="space-y-2">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white">
                  <Swords className="h-5 w-5" />
                </span>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Đấu 1v1 Người thật
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  Phòng đấu trực tuyến qua SignalR, luân phiên trình bày theo đồng hồ chuẩn.
                </p>
              </div>
              <div className="mt-4 flex items-end justify-between gap-2">
                <Link
                  to={matchesTabPath("1v1")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline dark:text-sky-300"
                >
                  Vào phòng 1v1 <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <img
                  src={humanDebate3d}
                  alt="Minh họa 3D tranh biện 1v1 giữa hai người học"
                  className="h-32 w-auto object-contain drop-shadow-[0_12px_18px_rgba(3,105,161,0.16)] transition duration-500 group-hover:scale-[1.04]"
                  loading="lazy"
                />
              </div>
            </motion.div>

            {/* 4. Team Debate 2v2 — Cyan Pastel */}
            <motion.div
              variants={fadeUpVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.15 }}
              className="group overflow-hidden rounded-3xl border border-cyan-200/80 bg-cyan-50/85 p-6 transition hover:shadow-xl md:col-span-4 dark:border-cyan-800/50 dark:bg-cyan-950/35"
            >
              <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
                <div className="sm:col-span-6 flex justify-center">
                  <img
                    src={teamDebate3d}
                    alt="Minh họa 3D tranh biện đồng đội 2v2"
                    className="h-44 w-auto object-contain drop-shadow-[0_14px_20px_rgba(8,145,178,0.18)] transition duration-500 group-hover:scale-[1.04]"
                    loading="lazy"
                  />
                </div>
                <div className="sm:col-span-6 space-y-3">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-600 text-white">
                    <Users className="h-5 w-5" />
                  </span>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white">
                    Tranh biện Đồng đội 2v2
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    Phối hợp chiến thuật cùng đồng đội, phân chia vai trò lượt nói và bảo vệ luận điểm chung (miễn phí P2P).
                  </p>
                  <Link
                    to="/debater/2v2"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300"
                  >
                    Khám phá phòng 2v2 <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </motion.div>

            {/* 5. Competition — Amber Pastel */}
            <motion.div
              variants={fadeUpVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.15 }}
              className="group overflow-hidden rounded-3xl border border-amber-200/80 bg-amber-50/85 p-6 transition hover:shadow-xl md:col-span-3 dark:border-amber-800/40 dark:bg-amber-950/25"
            >
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                <div className="sm:col-span-7 space-y-2.5">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-white">
                    <Trophy className="h-5 w-5" />
                  </span>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Giải đấu &amp; Bảng xếp hạng
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    Tham gia hoặc tổ chức giải đấu trực tuyến với lịch thi đấu và bảng điểm minh bạch.
                  </p>
                  <Link
                    to="/debater/competitions"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline dark:text-amber-300"
                  >
                    Xem giải đấu <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="sm:col-span-5 flex justify-center">
                  <img
                    src={competition3d}
                    alt="Minh họa 3D cúp vô địch giải đấu tranh biện"
                    className="h-36 w-auto object-contain drop-shadow-[0_12px_18px_rgba(217,119,6,0.18)] transition duration-500 group-hover:scale-[1.04]"
                    loading="lazy"
                  />
                </div>
              </div>
            </motion.div>

            {/* 6. Coaching — Teal Pastel */}
            <motion.div
              variants={fadeUpVariants}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.15 }}
              className="group overflow-hidden rounded-3xl border border-teal-200/80 bg-teal-50/85 p-6 transition hover:shadow-xl md:col-span-3 dark:border-teal-800/40 dark:bg-teal-950/25"
            >
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
                <div className="sm:col-span-7 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white">
                      <Lightbulb className="h-5 w-5" />
                    </span>
                    <AdppMascot mood="coaching" size="xs" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    Gợi ý Lập luận &amp; Coaching
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    Nhận gợi ý cấu trúc ý tưởng và hướng cải thiện riêng sau mỗi lượt nói.
                  </p>
                  <a
                    href="#demo-tranh-bien"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-300"
                  >
                    Trải nghiệm Coaching <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
                <div className="sm:col-span-5 flex justify-center">
                  <img
                    src={aiCoaching3d}
                    alt="Minh họa 3D trợ lý AI gợi ý lập luận"
                    className="h-36 w-auto object-contain drop-shadow-[0_12px_18px_rgba(13,148,136,0.18)] transition duration-500 group-hover:scale-[1.04]"
                    loading="lazy"
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 6: CONNECTED 4-STEP JOURNEY (Horizontal Desktop / Vertical Mobile)
         ===================================================================== */}
      <section
        id="quy-trinh"
        className="scroll-mt-20 py-16 sm:py-20 bg-gradient-to-b from-white via-[#F8FAFC] to-white dark:from-[#050A13] dark:via-[#081020] dark:to-[#050A13]"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-16">
          <div>
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                Lộ trình bắt đầu
              </span>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                Bắt đầu chỉ trong 4 bước đơn giản
              </h2>
            </div>

            <div className="relative">
              {/* Desktop Horizontal Connector Line */}
              <div
                aria-hidden="true"
                className="hidden lg:block absolute left-[12%] right-[12%] top-11 h-0.5 bg-gradient-to-r from-indigo-200 via-cyan-300 to-indigo-200 dark:from-indigo-800 dark:via-cyan-700 dark:to-indigo-800"
              />

              <div className="relative grid grid-cols-1 gap-6 lg:grid-cols-4">
                {[
                  {
                    step: "01",
                    icon: UserPlus,
                    title: "Đăng ký tài khoản",
                    desc: "Tạo tài khoản nhanh chóng qua Email hoặc Google chỉ trong vài giây.",
                  },
                  {
                    step: "02",
                    icon: Compass,
                    title: "Chọn chủ đề và phe",
                    desc: "Lựa chọn chủ đề từ kho kiến nghị và chọn phe Ủng hộ / Phản đối.",
                  },
                  {
                    step: "03",
                    icon: Mic,
                    title: "Trình bày và phản biện",
                    desc: "Nói trực tiếp qua micro hoặc nhập văn bản luân phiên theo đồng hồ.",
                  },
                  {
                    step: "04",
                    icon: BarChart3,
                    title: "Nhận đánh giá và tiến bộ",
                    desc: "Xem báo cáo Rubric chi tiết, gợi ý cải thiện và lưu lịch sử luyện tập.",
                  },
                ].map((item, idx) => (
                  <motion.div
                    key={item.step}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.42, delay: idx * 0.1 }}
                    className="relative flex lg:flex-col items-start lg:items-center gap-4 lg:gap-0 lg:text-center pl-4 lg:pl-0 border-l-2 lg:border-l-0 border-indigo-200 dark:border-indigo-800"
                  >
                    <div className="relative z-10 flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl border border-indigo-200/80 bg-white shadow-lg shadow-indigo-950/5 dark:border-indigo-700/60 dark:bg-slate-900">
                      <span className="absolute -right-2 -top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#172554] text-[11px] font-bold text-white dark:bg-indigo-600">
                        {item.step}
                      </span>
                      <item.icon className="h-8 w-8 text-indigo-600 dark:text-cyan-400" />
                    </div>
                    <div className="lg:mt-5">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.desc}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>

          {/* =================================================================
              SECTION 7: REAL PRODUCT SHOWCASE (Interactive Browser Tabs)
             ================================================================= */}
          <ProductShowcase />

          {/* =================================================================
              SECTION 8: FINAL CTA BANNER (Mascot + 3D Trophy + Floating Bubbles)
             ================================================================= */}
          <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#172554] via-[#1E3A8A] to-[#0E7490] px-6 py-12 text-white shadow-2xl sm:px-12 sm:py-14">
            {/* Decorative Orbital Rings */}
            <svg
              aria-hidden="true"
              viewBox="0 0 800 320"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
            >
              <ellipse cx="400" cy="160" rx="340" ry="120" fill="none" stroke="white" strokeDasharray="6 8" />
              <ellipse cx="400" cy="160" rx="220" ry="80" fill="none" stroke="#22D3EE" strokeDasharray="4 6" />
            </svg>

            <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
              {/* Left Mascot + Floating Bubble */}
              <div className="hidden lg:flex flex-col items-center lg:col-span-3">
                <div className="mb-2 rounded-2xl bg-white/15 px-3.5 py-2 text-xs font-medium text-cyan-100 backdrop-blur">
                  “Sẵn sàng đồng hành cùng bạn!”
                </div>
                <AdppMascot mood="celebrating" size="lg" />
              </div>

              {/* Center Copy + CTA */}
              <div className="text-center lg:col-span-6 space-y-5">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-cyan-200 backdrop-blur">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Bắt đầu hành trình tranh biện ngay</span>
                </div>
                <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight leading-tight">
                  Nâng tầm tư duy phản biện cùng ADPP ngay hôm nay
                </h2>
                <p className="text-sm sm:text-base text-slate-200">
                  Tham gia luyện tập 1-1 với AI, thử sức cùng bạn bè và chinh phục các giải đấu tranh biện chuyên nghiệp.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handlePrimaryAction("register")}
                    className="inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#172554] shadow-lg transition hover:-translate-y-0.5 hover:bg-cyan-50"
                  >
                    {isAuthenticated ? "Vào luyện tập ngay" : "Tạo tài khoản miễn phí"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <Link
                    to="/debater/topics"
                    className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                  >
                    Xem kho đề tài
                  </Link>
                </div>
              </div>

              {/* Right 3D Trophy */}
              <div className="hidden lg:flex flex-col items-center lg:col-span-3">
                <motion.img
                  animate={{ y: [0, -6, 0] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
                  src={competition3d}
                  alt="Cúp 3D giải đấu ADPP"
                  className="h-40 w-auto object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.35)]"
                  loading="lazy"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalTab}
        onClose={() => setAuthModalOpen(false)}
      />
    </div>
  );
};

export default Home;
