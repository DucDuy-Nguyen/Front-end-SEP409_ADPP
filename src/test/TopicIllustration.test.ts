import { describe, it, expect } from "vitest";
import {
  resolveTopicIllustration,
  getCategoryTheme,
  TOPIC_FALLBACK_IMAGE,
} from "../utils/topicIllustration";

describe("topicIllustration deterministic resolver", () => {
  it("prioritizes valid Backend imageUrl when provided", () => {
    const url = resolveTopicIllustration({
      topicId: 1,
      title: "Social media",
      category: "society",
      imageUrl: "https://cdn.example.com/custom.webp",
    });
    expect(url).toBe("https://cdn.example.com/custom.webp");
  });

  it("maps semantic keywords deterministically and consistently across renders", () => {
    const aiTeacherA = resolveTopicIllustration({
      topicId: 10,
      title: "Artificial intelligence should replace traditional teachers",
      category: "education",
    });
    const aiTeacherB = resolveTopicIllustration({
      topicId: 10,
      title: "Artificial intelligence should replace traditional teachers",
      category: "education",
    });
    const socialMedia = resolveTopicIllustration({
      topicId: 11,
      title: "Social media does more harm than good",
      category: "society",
    });
    const university = resolveTopicIllustration({
      topicId: 12,
      title: "University education should be free",
      category: "education",
    });

    expect(aiTeacherA).toBe(aiTeacherB);
    expect(aiTeacherA).not.toBe(socialMedia);
    expect(socialMedia).not.toBe(university);
    expect(aiTeacherA).not.toBe(TOPIC_FALLBACK_IMAGE);
  });

  it("falls back to category default and global default cleanly", () => {
    const eduFallback = resolveTopicIllustration({
      title: "Unmatched topic title",
      category: "education",
    });
    const unknownFallback = resolveTopicIllustration({
      title: "Completely unknown topic",
      category: "unknown",
    });

    expect(eduFallback).not.toBe(TOPIC_FALLBACK_IMAGE);
    expect(unknownFallback).toBe(TOPIC_FALLBACK_IMAGE);
  });

  it("ignores technical test tokens and maps Vietnamese motions & categories distinctly", () => {
    const noRag = resolveTopicIllustration({ topicId: 101, title: "Chủ đề AI No-RAG Test", category: "education" });
    const rag = resolveTopicIllustration({ topicId: 102, title: "Chủ đề AI RAG Test", category: "society" });
    const insuf = resolveTopicIllustration({ topicId: 103, title: "Chủ đề test insufficient balance", category: "economy" });

    expect(new Set([noRag, rag, insuf]).size).toBe(3);

    const plastic = resolveTopicIllustration({
      topicId: 201,
      title: "Nên cấm sử dụng túi nilon dùng một lần",
      category: "environment",
    });
    const coding = resolveTopicIllustration({
      topicId: 202,
      title: "Học sinh nên được học lập trình từ cấp 1",
      category: "education",
    });
    const aiCreative = resolveTopicIllustration({
      topicId: 203,
      title: "AI có nên thay thế con người trong sáng tạo?",
      category: "technology",
    });

    expect(new Set([plastic, coding, aiCreative]).size).toBe(3);
  });

  it("returns distinct pastel themes per category", () => {
    expect(getCategoryTheme("education").badgeText).toContain("indigo");
    expect(getCategoryTheme("technology").badgeText).toContain("cyan");
    expect(getCategoryTheme("society").badgeText).toContain("purple");
  });
});
