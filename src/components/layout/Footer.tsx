import React from "react";
import { Link } from "react-router-dom";
import { GraduationCap, Layers } from "lucide-react";
import AppLogo from "../common/AppLogo";
import AdppMascot from "../common/AdppMascot";

const Footer: React.FC = () => {
  return (
    <footer className="bg-[#0B132B] text-slate-200 pt-14 pb-10 border-t border-slate-800/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-slate-800/80">
          {/* Brand Column */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2.5">
              <AppLogo size={30} />
              <div className="flex items-center gap-2">
                <span className="font-bold text-white text-lg tracking-tight">ADPP</span>
                <span className="text-[10px] font-semibold text-cyan-300 uppercase tracking-wider">
                  • AI DEBATE
                </span>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xs">
              Nền tảng luyện tập tranh biện thông minh ứng dụng Trí tuệ nhân tạo, giúp học viên phát triển tư duy phản biện, lập luận logic và kỹ năng thuyết phục.
            </p>
            <div className="flex items-center gap-2.5 pt-1">
              <AdppMascot mood="welcome" size="xs" />
              <span className="text-[11px] font-medium text-cyan-200">
                Đồng hành luyện tập cùng ADPP AI
              </span>
            </div>
          </div>

          {/* Features Links */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Tính năng chính
            </h3>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-300">
              <li>
                <Link to="/debater/topics" className="hover:text-cyan-300 transition-colors">
                  Kho đề tài &amp; Tranh biện với AI
                </Link>
              </li>
              <li>
                <Link to="/debater/matches" className="hover:text-cyan-300 transition-colors">
                  Tranh biện trực tuyến 1v1 &amp; 2v2
                </Link>
              </li>
              <li>
                <Link to="/debater/competitions" className="hover:text-cyan-300 transition-colors">
                  Giải đấu tranh biện
                </Link>
              </li>
              <li>
                <Link to="/debater/history" className="hover:text-cyan-300 transition-colors">
                  Đánh giá Rubric &amp; Lịch sử
                </Link>
              </li>
            </ul>
          </div>

          {/* About Debate Links */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Khám phá nền tảng
            </h3>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-300">
              <li>
                <a href="/#tranh-bien-la-gi" className="hover:text-cyan-300 transition-colors">
                  Tranh biện là gì?
                </a>
              </li>
              <li>
                <a href="/#tranh-bien-vs-tranh-cai" className="hover:text-cyan-300 transition-colors">
                  Tranh biện và Tranh cãi
                </a>
              </li>
              <li>
                <a href="/#demo-tranh-bien" className="hover:text-cyan-300 transition-colors">
                  Thử mô phỏng AI Debate
                </a>
              </li>
              <li>
                <a href="/#quy-trinh" className="hover:text-cyan-300 transition-colors">
                  Quy trình 4 bước trên ADPP
                </a>
              </li>
            </ul>
          </div>

          {/* Project Info */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Thông tin đồ án
            </h3>
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-300">
              <li className="flex items-start gap-2">
                <GraduationCap size={16} className="text-cyan-300 shrink-0 mt-0.5" />
                <span>Đồ án tốt nghiệp SEP409 – Nền tảng Luyện tập Tranh biện AI (Đại học FPT)</span>
              </li>
              <li className="flex items-start gap-2">
                <Layers size={16} className="text-cyan-300 shrink-0 mt-0.5" />
                <span>Hỗ trợ luyện tập AI 1-1, PvP 1v1, Đồng đội 2v2 &amp; Tổ chức giải đấu</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <span>© 2026 ADPP – Nền tảng Luyện tập Tranh biện AI.</span>
          <div className="flex items-center gap-5">
            <Link to="/terms/participant" className="text-slate-300 hover:text-white transition-colors">
              Quy định thí sinh
            </Link>
            <Link to="/terms/organizer" className="text-slate-300 hover:text-white transition-colors">
              Quy định ban tổ chức
            </Link>
            <Link to="/login" className="text-slate-300 hover:text-white transition-colors">
              Đăng nhập
            </Link>
            <Link to="/register" className="text-slate-300 hover:text-white transition-colors">
              Đăng ký tài khoản
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
