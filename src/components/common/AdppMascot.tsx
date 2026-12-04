import React from "react";
import { motion } from "framer-motion";
import { Award, BarChart3, Lightbulb, Mic, Sparkles } from "lucide-react";
import adppMascotImg from "../../assets/images/adpp-mascot.webp";

export type AdppMascotMood =
  | "welcome"
  | "thinking"
  | "speaking"
  | "coaching"
  | "evaluation"
  | "celebrating"
  | "empty";

export interface AdppMascotProps {
  mood?: AdppMascotMood;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  showBadge?: boolean;
}

const SIZE_MAP = {
  xs: "w-9 h-7",
  sm: "w-14 h-11",
  md: "w-24 h-20",
  lg: "w-36 h-28",
};

const MOOD_META: Record<
  AdppMascotMood,
  {
    glow: string;
    label: string;
    badgeBg: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  welcome: {
    glow: "from-indigo-500/25 via-cyan-400/20 to-blue-500/25",
    label: "Xin chào!",
    badgeBg: "bg-[#172554] text-white",
    Icon: Sparkles,
  },
  thinking: {
    glow: "from-violet-500/30 via-indigo-400/20 to-cyan-400/25",
    label: "Đang phân tích...",
    badgeBg: "bg-indigo-600 text-white",
    Icon: Sparkles,
  },
  speaking: {
    glow: "from-cyan-400/30 via-indigo-500/20 to-blue-500/25",
    label: "Đang phản biện",
    badgeBg: "bg-cyan-600 text-white",
    Icon: Mic,
  },
  coaching: {
    glow: "from-teal-400/25 via-cyan-400/20 to-indigo-500/25",
    label: "Gợi ý AI",
    badgeBg: "bg-teal-600 text-white",
    Icon: Lightbulb,
  },
  evaluation: {
    glow: "from-indigo-500/25 via-purple-400/20 to-cyan-400/25",
    label: "Chấm theo tiêu chí",
    badgeBg: "bg-indigo-700 text-white",
    Icon: BarChart3,
  },
  celebrating: {
    glow: "from-amber-400/30 via-indigo-400/20 to-cyan-400/25",
    label: "Xuất sắc!",
    badgeBg: "bg-amber-500 text-white",
    Icon: Award,
  },
  empty: {
    glow: "from-slate-400/20 via-indigo-400/15 to-cyan-400/20",
    label: "Sẵn sàng",
    badgeBg: "bg-slate-700 text-white",
    Icon: Sparkles,
  },
};

/**
 * Unified ADPP AI Mascot preserving the exact 3D glowing cyan-indigo robot identity
 * with mood-specific micro-animations and state badges.
 */
export const AdppMascot: React.FC<AdppMascotProps> = ({
  mood = "welcome",
  size = "md",
  className = "",
  showBadge = false,
}) => {
  const meta = MOOD_META[mood];
  const { Icon } = meta;

  return (
    <div className={`relative inline-flex flex-col items-center select-none ${className}`}>
      <div className="relative flex items-center justify-center">
        {/* Soft aura behind mascot */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-2 rounded-full bg-gradient-to-tr ${meta.glow} blur-lg`}
        />

        {/* Floating Mascot */}
        <motion.div
          animate={
            mood === "thinking"
              ? { y: [0, -5, 0], rotate: [0, -3, 3, 0] }
              : mood === "celebrating"
              ? { y: [0, -8, 0], scale: [1, 1.05, 1] }
              : { y: [0, -4, 0] }
          }
          transition={{
            duration: mood === "thinking" ? 2.2 : 3.6,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="relative"
        >
          <img
            src={adppMascotImg}
            alt={`ADPP AI Mascot (${meta.label})`}
            className={`${SIZE_MAP[size]} object-contain drop-shadow-[0_10px_18px_rgba(79,70,229,0.28)]`}
          />

          {/* Thinking dots */}
          {mood === "thinking" && (
            <div className="absolute -right-2 -top-1 flex items-center gap-0.5 rounded-full bg-white/95 px-1.5 py-1 shadow-md dark:bg-slate-900">
              {[0, 1, 2].map((d) => (
                <motion.span
                  key={d}
                  animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
                  transition={{ duration: 0.9, repeat: Infinity, delay: d * 0.18 }}
                  className="h-1.5 w-1.5 rounded-full bg-indigo-600 dark:bg-cyan-400"
                />
              ))}
            </div>
          )}

          {/* Speaking mini waveform */}
          {mood === "speaking" && (
            <div className="absolute -bottom-1 -right-2 flex items-center gap-0.5 rounded-full bg-cyan-600 px-1.5 py-1 shadow-md">
              {[5, 9, 6].map((h, i) => (
                <motion.span
                  key={i}
                  animate={{ height: [4, h, 4] }}
                  transition={{ duration: 0.65, repeat: Infinity, delay: i * 0.12 }}
                  className="w-0.5 rounded-full bg-white"
                  style={{ height: h }}
                />
              ))}
            </div>
          )}
        </motion.div>
      </div>

      {showBadge && (
        <span
          className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold shadow-sm ${meta.badgeBg}`}
        >
          <Icon className="h-3 w-3" />
          {meta.label}
        </span>
      )}
    </div>
  );
};

export default AdppMascot;
