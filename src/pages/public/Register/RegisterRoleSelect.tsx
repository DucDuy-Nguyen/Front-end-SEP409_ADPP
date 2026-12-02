import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles, Trophy, Users } from "lucide-react";
import heroDebateImg from "../../../assets/images/hero-debate-3d.webp";
import competitionImg from "../../../assets/images/competition-3d.webp";

interface AccountOptionCard {
  type: "Debater" | "Organizer";
  to: string;
  badge: string;
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  features: string[];
  cta: string;
  accentClass: string;
  badgeClass: string;
  buttonClass: string;
  icon: React.ReactNode;
}

const ACCOUNT_OPTIONS: AccountOptionCard[] = [
  {
    type: "Debater",
    to: "/register/debater",
    badge: "Dành cho người học",
    title: "Người tranh biện (Debater)",
    subtitle: "Rèn luyện tư duy phản biện, thực hành với AI và thi đấu đối kháng trực tiếp.",
    image: heroDebateImg,
    imageAlt: "Minh họa người học tranh biện cùng AI",
    features: [
      "Luyện tập AI",
      "Tranh biện 1v1 và 2v2",
      "Tham gia giải đấu",
      "Theo dõi tiến độ",
    ],
    cta: "Đăng ký người tranh biện",
    accentClass: "hover:border-teal-500/60 hover:shadow-teal-500/10",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800",
    buttonClass:
      "bg-gradient-to-r from-indigo-600 to-teal-600 text-white hover:from-indigo-700 hover:to-teal-700 focus-visible:ring-teal-500/40",
    icon: <Sparkles size={15} aria-hidden="true" />,
  },
  {
    type: "Organizer",
    to: "/register/organizer",
    badge: "Dành cho đơn vị & ban tổ chức",
    title: "Người tổ chức (Organizer)",
    subtitle: "Vận hành giải đấu tranh biện chuyên nghiệp với hệ thống bảng đấu và chấm điểm.",
    image: competitionImg,
    imageAlt: "Minh họa quản lý giải đấu và cúp vô địch",
    features: [
      "Tạo và quản lý giải đấu",
      "Quản lý đội thi",
      "Sắp xếp lịch thi đấu",
      "Quản lý giám khảo và kết quả",
    ],
    cta: "Đăng ký người tổ chức",
    accentClass: "hover:border-indigo-500/60 hover:shadow-indigo-500/10",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
    buttonClass:
      "bg-slate-900 text-white hover:bg-indigo-950 dark:bg-indigo-600 dark:hover:bg-indigo-500 focus-visible:ring-indigo-500/40",
    icon: <Trophy size={15} aria-hidden="true" />,
  },
];

const RegisterRoleSelect: React.FC = () => {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-teal-50/40 px-4 py-10 text-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 dark:text-slate-100 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        {/* Top bar */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Quay lại trang chủ</span>
          </Link>

          <p className="text-sm text-slate-600 dark:text-slate-400">
            Đã có tài khoản?{" "}
            <Link to="/login" className="font-semibold text-indigo-600 hover:underline dark:text-teal-400">
              Đăng nhập ngay
            </Link>
          </p>
        </div>

        {/* Heading */}
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-3.5 py-1 text-xs font-semibold tracking-wide text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
            <Users size={14} aria-hidden="true" />
            <span>AI DEBATE PRACTICE PLATFORM</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            Chọn loại tài khoản phù hợp với bạn
          </h1>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
            Bắt đầu hành trình tranh biện AI hoặc tổ chức giải đấu chuyên nghiệp trên ADPP.
          </p>
        </div>

        {/* Two Cards: vertical on mobile, 2 columns on tablet/desktop */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
          {ACCOUNT_OPTIONS.map((option) => (
            <section
              key={option.type}
              aria-label={option.title}
              className={`group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900/90 sm:p-8 ${option.accentClass}`}
            >
              <div>
                <div className="mb-5 flex items-center justify-between gap-3">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${option.badgeClass}`}
                  >
                    {option.icon}
                    <span>{option.badge}</span>
                  </span>
                </div>

                {/* WebP Illustration */}
                <div className="mb-6 flex h-44 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-slate-50 via-indigo-50/40 to-teal-50/50 p-4 dark:from-slate-800/80 dark:via-slate-800/40 dark:to-slate-900">
                  <img
                    src={option.image}
                    alt={option.imageAlt}
                    loading="lazy"
                    className="h-36 w-auto object-contain transition-transform duration-300 group-hover:scale-105"
                  />
                </div>

                <h2 className="text-xl font-bold text-slate-900 dark:text-white sm:text-2xl">
                  {option.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {option.subtitle}
                </p>

                <ul className="mt-5 space-y-2.5">
                  {option.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200"
                    >
                      <CheckCircle2
                        size={17}
                        className="shrink-0 text-teal-600 dark:text-teal-400"
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8">
                <Link
                  to={option.to}
                  className={`inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold shadow-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 ${option.buttonClass}`}
                >
                  <span>{option.cta}</span>
                  <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};

export default RegisterRoleSelect;
