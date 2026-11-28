import { Topic } from "../types";
import { normalizeTopicCategory } from "../constants/topicCategories";

import aiTeacherImg from "../assets/images/topics/ai-teacher.webp";
import universityEducationImg from "../assets/images/topics/university-education.webp";
import onlineLearningImg from "../assets/images/topics/online-learning.webp";
import defaultEducationImg from "../assets/images/topics/default-education.webp";

import artificialIntelligenceImg from "../assets/images/topics/artificial-intelligence.webp";
import technologyInnovationImg from "../assets/images/topics/technology-innovation.webp";
import digitalPrivacyImg from "../assets/images/topics/digital-privacy.webp";
import defaultTechnologyImg from "../assets/images/topics/default-technology.webp";

import socialMediaImg from "../assets/images/topics/social-media.webp";
import mentalHealthImg from "../assets/images/topics/mental-health.webp";
import communityImg from "../assets/images/topics/community.webp";
import defaultSocietyImg from "../assets/images/topics/default-society.webp";

import climateChangeImg from "../assets/images/topics/climate-change.webp";
import economyImg from "../assets/images/topics/economy.webp";
import defaultDebateTopicImg from "../assets/images/topics/default-debate-topic.webp";

export interface CategoryTheme {
  code: string;
  coverBg: string;
  badgeBg: string;
  badgeText: string;
  hoverBorder: string;
}

const CATEGORY_THEMES: Record<string, CategoryTheme> = {
  education: {
    code: "education",
    coverBg: "bg-indigo-50/90 dark:bg-indigo-950/40",
    badgeBg: "bg-indigo-100/95 dark:bg-indigo-950/85",
    badgeText: "text-indigo-700 dark:text-indigo-300",
    hoverBorder: "hover:border-indigo-300 dark:hover:border-indigo-600",
  },
  technology: {
    code: "technology",
    coverBg: "bg-cyan-50/90 dark:bg-cyan-950/40",
    badgeBg: "bg-cyan-100/95 dark:bg-cyan-950/85",
    badgeText: "text-cyan-800 dark:text-cyan-300",
    hoverBorder: "hover:border-cyan-300 dark:hover:border-cyan-600",
  },
  society: {
    code: "society",
    coverBg: "bg-purple-50/90 dark:bg-purple-950/40",
    badgeBg: "bg-purple-100/95 dark:bg-purple-950/85",
    badgeText: "text-purple-700 dark:text-purple-300",
    hoverBorder: "hover:border-purple-300 dark:hover:border-purple-600",
  },
  environment: {
    code: "environment",
    coverBg: "bg-emerald-50/90 dark:bg-emerald-950/40",
    badgeBg: "bg-emerald-100/95 dark:bg-emerald-950/85",
    badgeText: "text-emerald-700 dark:text-emerald-300",
    hoverBorder: "hover:border-emerald-300 dark:hover:border-emerald-600",
  },
  economy: {
    code: "economy",
    coverBg: "bg-amber-50/90 dark:bg-amber-950/40",
    badgeBg: "bg-amber-100/95 dark:bg-amber-950/85",
    badgeText: "text-amber-800 dark:text-amber-300",
    hoverBorder: "hover:border-amber-300 dark:hover:border-amber-600",
  },
  other: {
    code: "other",
    coverBg: "bg-slate-100/90 dark:bg-slate-800/60",
    badgeBg: "bg-slate-200/95 dark:bg-slate-800",
    badgeText: "text-slate-700 dark:text-slate-300",
    hoverBorder: "hover:border-slate-300 dark:hover:border-slate-600",
  },
};

export function getCategoryTheme(category?: string | null): CategoryTheme {
  const code = normalizeTopicCategory(category);
  if (code && CATEGORY_THEMES[code]) return CATEGORY_THEMES[code];

  const raw = (category || "").trim().toLowerCase();
  if (raw.includes("env") || raw.includes("môi trường")) return CATEGORY_THEMES.environment;
  if (raw.includes("econ") || raw.includes("kinh tế")) return CATEGORY_THEMES.economy;
  return CATEGORY_THEMES.other;
}

const KEYWORD_RULES: Array<{ test: RegExp; src: string }> = [
  { test: /(ai|artificial intelligence|trí tuệ nhân tạo).*(teacher|giáo viên|school|classroom)/i, src: aiTeacherImg },
  { test: /(teacher|giáo viên).*(ai|artificial intelligence|robot)/i, src: aiTeacherImg },
  { test: /(lập trình|coding|programming|cấp 1|tiểu học|học sinh|student|curriculum)/i, src: onlineLearningImg },
  { test: /(university|college|tuition|học phí|đại học|degree)/i, src: universityEducationImg },
  { test: /(online learning|remote learning|học trực tuyến|e-learning|mooc)/i, src: onlineLearningImg },
  { test: /(túi nilon|nilon|plastic|rác thải|tái chế|recycle|climate|environment|renewable|carbon|green|môi trường|khí hậu|năng lượng sạch)/i, src: climateChangeImg },
  { test: /(social media|mạng xã hội|facebook|tiktok|instagram)/i, src: socialMediaImg },
  { test: /(mental health|depression|anxiety|tâm lý|sức khỏe tinh thần|burnout)/i, src: mentalHealthImg },
  { test: /(privacy|surveillance|cybersecurity|bảo mật|dữ liệu cá nhân|data protection)/i, src: digitalPrivacyImg },
  { test: /(sáng tạo|nghệ thuật|creative|art).*(ai|artificial intelligence|trí tuệ nhân tạo)|(ai|artificial intelligence|trí tuệ nhân tạo).*(sáng tạo|nghệ thuật|creative|art)/i, src: artificialIntelligenceImg },
  { test: /(artificial intelligence|machine learning|\bai\b|robot|automation|trí tuệ nhân tạo)/i, src: artificialIntelligenceImg },
  { test: /(technology|digital|internet|innovation|công nghệ|kỹ thuật số)/i, src: technologyInnovationImg },
  { test: /(economy|economic|trade|salary|wage|tax|kinh tế|tài chính|việc làm)/i, src: economyImg },
  { test: /(community|society|equality|freedom|speech|cộng đồng|xã hội|bình đẳng)/i, src: communityImg },
];

const CATEGORY_DEFAULTS: Record<string, string> = {
  education: defaultEducationImg,
  technology: defaultTechnologyImg,
  society: defaultSocietyImg,
  environment: climateChangeImg,
  economy: economyImg,
};

const DISTINCT_FALLBACK_POOL: string[] = [
  defaultDebateTopicImg,
  defaultEducationImg,
  technologyInnovationImg,
  communityImg,
  economyImg,
  climateChangeImg,
];

/**
 * Strip technical QA/test tokens so fixture titles like
 * "AI No-RAG Test", "AI RAG Test", "test insufficient balance"
 * never falsely trigger the AI robot illustration.
 */
function stripTestNoise(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/\b(no-?rag|rag|insufficient\s+balance|smoke\s+test|test\s+fixture|chủ đề)\b/gi, " ")
    .replace(/\btest\b/gi, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function matchKeywordRules(text: string): string | null {
  if (!text) return null;
  for (const rule of KEYWORD_RULES) {
    if (rule.test.test(text)) {
      return rule.src;
    }
  }
  return null;
}

/**
 * Deterministic topic cover resolver:
 * 1. Valid imageUrl from Backend API
 * 2. Slug match if present
 * 3. Motion (cleaned of test noise)
 * 4. Title (cleaned of test noise — ignores "AI No-RAG Test" / "test insufficient balance")
 * 5. Description (cleaned of test noise)
 * 6. Category default illustration
 * 7. Deterministic pool by topicId/title hash so distinct topics don't share one robot
 */
export function resolveTopicIllustration(topic?: Partial<Topic> | null): string {
  if (!topic) return defaultDebateTopicImg;

  const apiUrl = topic.imageUrl?.trim();
  if (apiUrl && (/^https?:\/\//i.test(apiUrl) || apiUrl.startsWith("/"))) {
    return apiUrl;
  }

  const slug = (topic as { slug?: string }).slug?.trim();
  if (slug) {
    const bySlug = matchKeywordRules(stripTestNoise(slug.replace(/[-_]+/g, " ")));
    if (bySlug) return bySlug;
  }

  // When title is a pure test fixture (e.g. "AI No-RAG Test", "AI RAG Test", "test insufficient balance"),
  // removing test tokens leaves only noise ("ai" alone when stripped from "AI No-RAG Test").
  const rawTitle = (topic.title || "").trim();
  const isPureTestFixtureTitle = /\b(no-?rag|rag|insufficient\s+balance|test)\b/i.test(rawTitle);

  const cleanedMotion = stripTestNoise(topic.motion);
  const byMotion = matchKeywordRules(cleanedMotion);
  if (byMotion) return byMotion;

  if (!isPureTestFixtureTitle) {
    const cleanedTitle = stripTestNoise(rawTitle);
    const byTitle = matchKeywordRules(cleanedTitle);
    if (byTitle) return byTitle;
  }

  const cleanedDesc = stripTestNoise(topic.description);
  if (!isPureTestFixtureTitle) {
    const byDesc = matchKeywordRules(cleanedDesc);
    if (byDesc) return byDesc;
  }

  const code = getCategoryTheme(topic.category).code;
  if (code && code !== "other" && CATEGORY_DEFAULTS[code]) {
    return CATEGORY_DEFAULTS[code];
  }

  if (typeof topic.topicId === "number" && topic.topicId > 0) {
    return DISTINCT_FALLBACK_POOL[topic.topicId % DISTINCT_FALLBACK_POOL.length];
  }

  return defaultDebateTopicImg;
}

export const TOPIC_FALLBACK_IMAGE = defaultDebateTopicImg;
