import React, { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Mic, TrendingUp } from "lucide-react";
import heroDebate3d from "../../assets/images/hero-debate-3d.webp";

/**
 * Frameless, multi-layered 3D Hero composition:
 * - Transparent RGBA 3D characters & mic integrated directly onto Hero canvas
 * - Natural soft elliptical ground shadow
 * - Decorative orbital rings & subtle particles
 * - Independent floating PRO / CON bubbles, Voice AI waveform, and Count-up Rubric Score (illustrative)
 */
export const HeroDebateIllustration: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springX = useSpring(mouseX, { stiffness: 110, damping: 22 });
  const springY = useSpring(mouseY, { stiffness: 110, damping: 22 });

  const layerSlowX = useTransform(springX, [-0.5, 0.5], [-8, 8]);
  const layerSlowY = useTransform(springY, [-0.5, 0.5], [-6, 6]);
  const floatLeftX = useTransform(springX, [-0.5, 0.5], [14, -14]);
  const floatLeftY = useTransform(springY, [-0.5, 0.5], [10, -10]);
  const floatRightX = useTransform(springX, [-0.5, 0.5], [-16, 16]);
  const floatRightY = useTransform(springY, [-0.5, 0.5], [-10, 10]);

  const [rubricScore, setRubricScore] = useState(0);

  useEffect(() => {
    let frame = 0;
    const target = 92;
    const durationFrames = 36;
    const timer = window.setInterval(() => {
      frame += 1;
      const progress = Math.min(frame / durationFrames, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setRubricScore(Math.round(target * eased));
      if (progress >= 1) window.clearInterval(timer);
    }, 22);
    return () => window.clearInterval(timer);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative mx-auto w-full max-w-[700px] select-none py-6 sm:py-8"
    >
      {/* Ambient studio glow behind characters */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[340px] w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(79,70,229,0.16)_0%,rgba(6,182,212,0.12)_48%,transparent_72%)] blur-2xl dark:bg-[radial-gradient(circle,rgba(79,70,229,0.28)_0%,rgba(6,182,212,0.18)_48%,transparent_72%)]"
      />

      {/* Decorative Orbital Rings */}
      <svg
        aria-hidden="true"
        viewBox="0 0 600 400"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-55 dark:opacity-40"
      >
        <ellipse
          cx="300"
          cy="210"
          rx="260"
          ry="135"
          fill="none"
          stroke="url(#heroOrbitGrad)"
          strokeWidth="1.2"
          strokeDasharray="6 7"
        />
        <ellipse
          cx="300"
          cy="210"
          rx="195"
          ry="98"
          fill="none"
          stroke="url(#heroOrbitGrad)"
          strokeWidth="1"
          strokeDasharray="3 6"
        />
        <defs>
          <linearGradient id="heroOrbitGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.45" />
            <stop offset="50%" stopColor="#06B6D4" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.45" />
          </linearGradient>
        </defs>
      </svg>

      {/* Subtle Floating Particles */}
      <motion.span
        aria-hidden="true"
        animate={{ y: [0, -10, 0], opacity: [0.5, 0.95, 0.5] }}
        transition={{ duration: 4.2, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute left-[12%] top-[18%] h-2.5 w-2.5 rounded-full bg-indigo-400/70 blur-[0.5px]"
      />
      <motion.span
        aria-hidden="true"
        animate={{ y: [0, 9, 0], opacity: [0.4, 0.9, 0.4] }}
        transition={{ duration: 5.1, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
        className="pointer-events-none absolute right-[15%] top-[22%] h-2 w-2 rounded-full bg-cyan-400/80"
      />

        {/* Frameless 3D Characters Scene */}
      <motion.div
        style={{ x: layerSlowX, y: layerSlowY }}
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center"
      >
        <img
          src={heroDebate3d}
          alt="Minh họa 3D hai sinh viên tranh biện cùng trợ lý AI và micro phân tích lập luận"
          className="relative z-10 h-auto w-full max-w-[610px] object-contain drop-shadow-[0_24px_34px_rgba(15,23,42,0.16)]"
        />

        {/* Natural soft ground shadow */}
        <div
          aria-hidden="true"
          className="-mt-3 h-5 w-[72%] rounded-[100%] bg-slate-900/12 blur-md dark:bg-black/45"
        />
      </motion.div>

      {/* Independent Floating Layer 1: PRO Speech Bubble (Top Left) */}
      <motion.div
        style={{ x: floatLeftX, y: floatLeftY }}
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 4.4, repeat: Infinity, ease: "easeInOut" }}
        className="hidden sm:flex absolute left-0 top-6 z-20 items-center gap-2.5 rounded-2xl border border-indigo-200/80 bg-white/95 px-3.5 py-2.5 shadow-xl shadow-indigo-950/10 backdrop-blur-md dark:border-indigo-700/60 dark:bg-slate-900/95"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#4F46E5] text-[10px] font-bold text-white">
          PRO
        </span>
        <div>
          <p className="text-[11px] font-semibold text-slate-900 dark:text-white">
            Phe Ủng hộ
          </p>
          <p className="text-[10px] text-slate-600 dark:text-slate-300">
            “Mở rộng cơ hội học tập...”
          </p>
        </div>
      </motion.div>

      {/* Independent Floating Layer 2: CON Speech Bubble (Top Right) */}
      <motion.div
        style={{ x: floatRightX, y: floatRightY }}
        animate={{ y: [0, 6, 0] }}
        transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
        className="hidden sm:flex absolute right-0 top-10 z-20 items-center gap-2.5 rounded-2xl border border-cyan-200/80 bg-white/95 px-3.5 py-2.5 shadow-xl shadow-cyan-950/10 backdrop-blur-md dark:border-cyan-700/60 dark:bg-slate-900/95"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-cyan-600 text-[10px] font-bold text-white">
          CON
        </span>
        <div>
          <p className="text-[11px] font-semibold text-slate-900 dark:text-white">
            Phe Phản đối
          </p>
          <p className="text-[10px] text-slate-600 dark:text-slate-300">
            “Rủi ro buồng vang thông tin...”
          </p>
        </div>
      </motion.div>

      {/* Independent Floating Layer 3: Voice AI Waveform (Bottom Left) */}
      <motion.div
        style={{ x: floatLeftX }}
        className="absolute bottom-2 left-2 sm:left-4 z-20 flex items-center gap-2.5 rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-2 shadow-xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#172554] text-white">
          <Mic className="h-3.5 w-3.5" />
        </span>
        <div className="flex items-center gap-1">
          {[9, 17, 12, 21, 14, 18, 9].map((h, i) => (
            <motion.span
              key={i}
              animate={{ height: [h * 0.55, h, h * 0.5] }}
              transition={{
                duration: 1.05,
                repeat: Infinity,
                delay: i * 0.1,
                ease: "easeInOut",
              }}
              className="w-1 rounded-full bg-gradient-to-t from-indigo-600 to-cyan-400"
              style={{ height: h }}
            />
          ))}
        </div>
        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
          Voice AI
        </span>
      </motion.div>

      {/* Independent Floating Layer 4: Rubric Score with Count-up & Explicit Illustrative Label */}
      <motion.div
        style={{ x: floatRightX }}
        className="hidden sm:flex absolute bottom-1 right-2 sm:right-4 z-20 items-center gap-2.5 rounded-2xl border border-emerald-200/90 bg-white/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md dark:border-emerald-800/70 dark:bg-slate-900/95"
      >
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <TrendingUp className="h-4 w-4" />
        </span>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-900 dark:text-white">
              AI Rubric Score
            </span>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              {rubricScore}/100
            </span>
          </div>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            Điểm minh họa • Logic &amp; Phản biện
          </p>
        </div>
      </motion.div>
    </div>
  );
};
