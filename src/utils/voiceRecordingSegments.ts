import type { EmotionSample, MultimodalTurnResult } from "../types";

/** Dedicated per-request timeouts (never mutates global Axios client timeout). */
export const WHISPER_STT_FALLBACK_TIMEOUT_MS = 90_000;
export const WHISPER_AUTO_SUBMIT_TIMEOUT_MS = 45_000;
export const MULTIMODAL_METRICS_TIMEOUT_MS = 15_000;
export const MULTIMODAL_METRICS_AUTO_TIMEOUT_MS = 7_000;
export const MULTIMODAL_METRICS_RETRY_TIMEOUT_MS = 10_000;

/**
 * Selects the appropriate timeout for /multimodal/analyze-turn:
 * - Whisper CPU transcription (audio_base64 present): 90s manual / 45s auto-submit
 * - Metrics-only (live STT already produced transcript): 15s manual / 7s auto-submit
 */
export function resolveAnalyzeTurnTimeoutMs(needsWhisper: boolean, isAutoSubmit: boolean, isRetry = false): number {
  if (needsWhisper) {
    return isAutoSubmit ? WHISPER_AUTO_SUBMIT_TIMEOUT_MS : WHISPER_STT_FALLBACK_TIMEOUT_MS;
  }
  if (isRetry) {
    return MULTIMODAL_METRICS_RETRY_TIMEOUT_MS;
  }
  return isAutoSubmit ? MULTIMODAL_METRICS_AUTO_TIMEOUT_MS : MULTIMODAL_METRICS_TIMEOUT_MS;
}

export interface RecordedTurnSegment {
  segmentIndex: number;
  durationSeconds: number;
  spokenText: string;
  emotionTimeline: EmotionSample[];
  totalFramesCaptured: number;
  analysis: MultimodalTurnResult | null;
}

/**
 * Joins a committed/edited transcript prefix with a newly spoken segment transcript
 * without altering the committed text or introducing duplicate whitespace.
 */
export function joinTranscriptSegments(committed: string, segmentText: string): string {
  const base = committed.trim();
  const next = segmentText.trim();
  if (!base) return next;
  if (!next) return base;
  return `${base} ${next}`;
}

/**
 * Aggregates multimodal voice & facial analytics across multiple recorded segments
 * in the same speaking turn without counting pause/editing time and without fabricating fake metrics.
 */
export function mergeMultimodalSegments(
  segments: RecordedTurnSegment[],
  finalConfirmedText: string
): MultimodalTurnResult | null {
  const valid = segments.filter((s) => s.analysis !== null);
  if (valid.length === 0) return null;
  if (valid.length === 1) {
    const single = valid[0].analysis!;
    const confirmed = finalConfirmedText.trim();
    if (!confirmed || single.voice.transcript_text === confirmed) {
      return single;
    }
    return {
      ...single,
      voice: {
        ...single.voice,
        transcript_text: confirmed,
      },
    };
  }

  let totalDuration = 0;
  let totalWords = 0;
  let totalFillers = 0;
  let weightedPaceScore = 0;
  let weightedFluencyScore = 0;
  let totalFramesAnalyzed = 0;
  let totalFaceDetectedFrames = 0;
  let weightedEyeContact = 0;
  let weightedComposure = 0;
  let weightedDemeanor = 0;

  const mergedFillerWords: Record<string, number> = {};
  const mergedEmotionCounts: Record<string, number> = {};

  for (const seg of valid) {
    const a = seg.analysis!;
    const dur = Math.max(1, seg.durationSeconds || a.voice?.duration_seconds || 1);
    totalDuration += dur;

    const v = a.voice;
    if (v) {
      totalWords += Number(v.word_count || 0);
      totalFillers += Number(v.filler_count || 0);
      weightedPaceScore += Number(v.pace_score || 0) * dur;
      weightedFluencyScore += Number(v.fluency_score || 0) * dur;

      if (v.filler_words_found) {
        for (const [word, count] of Object.entries(v.filler_words_found)) {
          mergedFillerWords[word] = (mergedFillerWords[word] || 0) + Number(count || 0);
        }
      }
    }

    const f = a.facial;
    if (f) {
      totalFramesAnalyzed += Math.max(seg.totalFramesCaptured, Number(f.total_frames_analyzed || 0));
      totalFaceDetectedFrames += Number(f.face_detected_frames || 0);
      weightedEyeContact += Number(f.eye_contact_rate || 0) * dur;
      weightedComposure += Number(f.composure_score || 0) * dur;

      if (f.emotion_counts) {
        for (const [emo, count] of Object.entries(f.emotion_counts)) {
          mergedEmotionCounts[emo] = (mergedEmotionCounts[emo] || 0) + Number(count || 0);
        }
      }
    }

    weightedDemeanor += Number(a.overall_demeanor_score || 0) * dur;
  }

  const last = valid[valid.length - 1].analysis!;
  const safeDuration = Math.max(1, totalDuration);
  const confirmedText =
    finalConfirmedText.trim() ||
    valid.map((s) => s.spokenText).filter(Boolean).join(" ").trim();
  const effectiveWords =
    totalWords > 0
      ? totalWords
      : confirmedText
        ? confirmedText.split(/\s+/).filter(Boolean).length
        : 0;
  const wpm = Math.round((effectiveWords / safeDuration) * 60);

  const totalEmotionCount = Object.values(mergedEmotionCounts).reduce((acc, n) => acc + n, 0);
  const mergedEmotionPct: Record<string, number> = {};
  let dominantEmotion = last.facial?.dominant_emotion || "neutral";
  let maxCount = -1;
  for (const [emo, count] of Object.entries(mergedEmotionCounts)) {
    mergedEmotionPct[emo] = totalEmotionCount > 0 ? Math.round((count / totalEmotionCount) * 1000) / 10 : 0;
    if (count > maxCount) {
      maxCount = count;
      dominantEmotion = emo;
    }
  }

  return {
    ...last,
    overall_demeanor_score: Math.round((weightedDemeanor / safeDuration) * 10) / 10,
    voice: {
      ...last.voice,
      transcript_text: confirmedText,
      duration_seconds: safeDuration,
      word_count: effectiveWords,
      wpm,
      pace_score: Math.round((weightedPaceScore / safeDuration) * 10) / 10,
      filler_count: totalFillers,
      filler_words_found: mergedFillerWords,
      fluency_score: Math.round((weightedFluencyScore / safeDuration) * 10) / 10,
    },
    facial: {
      ...last.facial,
      total_frames_analyzed: totalFramesAnalyzed,
      face_detected_frames: totalFaceDetectedFrames,
      eye_contact_rate: Math.round((weightedEyeContact / safeDuration) * 1000) / 1000,
      dominant_emotion: dominantEmotion,
      composure_score: Math.round((weightedComposure / safeDuration) * 10) / 10,
      emotion_counts:
        Object.keys(mergedEmotionCounts).length > 0
          ? mergedEmotionCounts
          : last.facial?.emotion_counts || {},
      emotion_pct:
        Object.keys(mergedEmotionPct).length > 0
          ? mergedEmotionPct
          : last.facial?.emotion_pct || {},
    },
  };
}
