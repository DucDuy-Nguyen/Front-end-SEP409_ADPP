import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import competitionApi from "../../../api/competitionApi";
import topicApi from "../../../api/topicApi";
import type { Topic } from "../../../types";
import type { CompetitionTopicDto } from "../../../types/competitionTopic.types";
import { difficultyLabel, sortForRound, unusableReason } from "../../../utils/competitionTopics";
import { fieldClass } from "../../../pages/organizer/shared/organizerUi";

export type TopicSourceMode = "competition" | "system";

interface Props {
  competitionId: number | string;
  /** The round of the match: topics written for it come first */
  roundNumber?: number | null;
  value: string;
  onChange: (topicId: string) => void;
  /** Called when the list could not be loaded */
  onError?: (message: string) => void;
  id?: string;
  label?: string;
  disabled?: boolean;
}

const topicIdOf = (t: Topic) => Number(t.topicId ?? t.id);

const extractCompetitionTopics = (data: unknown): CompetitionTopicDto[] => {
  if (!data) return [];
  if (Array.isArray(data)) return data as CompetitionTopicDto[];
  const obj = data as { topics?: unknown; items?: unknown };
  if (Array.isArray(obj.topics)) return obj.topics as CompetitionTopicDto[];
  if (Array.isArray(obj.items)) return obj.items as CompetitionTopicDto[];
  return [];
};

/**
 * Picks the topic of a match from either the competition's own set or the shared system topic bank.
 * Defaults to the competition's own set (only usable topics can be chosen); older competitions with no set
 * automatically switch to the system bank, and the organizer can switch between both sources at any time.
 */
const CompetitionTopicPicker: React.FC<Props> = ({ competitionId, roundNumber, value, onChange, onError, id = "match-topic", label = "Chủ đề cho trận", disabled }) => {
  const [source, setSource] = useState<TopicSourceMode>("competition");
  const [loading, setLoading] = useState(true);
  const [systemLoading, setSystemLoading] = useState(false);
  const [topics, setTopics] = useState<CompetitionTopicDto[]>([]);
  const [systemTopics, setSystemTopics] = useState<Topic[] | null>(null);
  const [failed, setFailed] = useState(false);

  const loadSystemTopics = useCallback(async () => {
    setSystemLoading(true);
    try {
      const bank = await topicApi.getAll({ pageSize: 100, isActive: true });
      const items = bank?.success && bank.data?.items ? bank.data.items : [];
      setSystemTopics(items);
    } catch {
      setFailed(true);
      onError?.("Không tải được danh sách chủ đề hệ thống. Vui lòng thử lại.");
    } finally {
      setSystemLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setSystemTopics(null);
    setSource("competition");
    (async () => {
      try {
        const res = await competitionApi.getTopics(competitionId);
        const list = res?.success ? extractCompetitionTopics(res.data) : [];
        if (cancelled) return;
        if (list.length > 0) {
          setTopics(list);
          setSource("competition");
          return;
        }
        setTopics([]);
        // No set: an older competition (no approval field) still defaults to the shared bank
        const detail = await competitionApi.getCompetitionById(competitionId);
        if (cancelled) return;
        if (detail?.data && detail.data.approvalStatus == null) {
          const bank = await topicApi.getAll({ pageSize: 100, isActive: true });
          if (!cancelled) {
            setSystemTopics(bank?.success && bank.data?.items ? bank.data.items : []);
            setSource("system");
          }
        }
      } catch {
        if (cancelled) return;
        setFailed(true);
        onError?.("Không tải được danh sách chủ đề. Đóng hộp thoại và mở lại để thử lại.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [competitionId]);

  const handleSelectSource = (next: TopicSourceMode) => {
    if (next === source || disabled) return;
    setSource(next);
    setFailed(false);
    onChange("");
    if (next === "system" && systemTopics === null && !systemLoading) {
      void loadSystemTopics();
    }
  };

  const sorted = useMemo(() => sortForRound(topics, roundNumber), [topics, roundNumber]);
  const suggested = sorted.filter((t) => t.isUsable && roundNumber != null && t.roundNumber === roundNumber);
  const others = sorted.filter((t) => t.isUsable && !suggested.includes(t));
  const blocked = sorted.filter((t) => !t.isUsable);

  const chosenCompetitionTopic = source === "competition" ? topics.find((t) => String(t.topicId) === value) : undefined;
  const chosenSystemTopic = source === "system" ? systemTopics?.find((t) => String(topicIdOf(t)) === value) : undefined;

  const isCurrentLoading = loading || (source === "system" && systemLoading);
  const noneCompetition = !loading && !failed && source === "competition" && topics.length === 0;
  const noneSystem = !isCurrentLoading && !failed && source === "system" && (systemTopics?.length ?? 0) === 0;
  const none = noneCompetition || noneSystem;

  return (
    <div className="space-y-(--s-3)">
      <div className="space-y-(--s-2)">
        <label htmlFor={id} className="block text-(length:--text-callout) text-label-secondary">
          {label}
        </label>

        {/* Source switcher: Competition topics vs System topics */}
        <div
          role="radiogroup"
          aria-label="Nguồn chủ đề cho trận"
          className="grid grid-cols-2 gap-1 rounded-ap-pill bg-canvas-secondary p-1 text-(length:--text-caption) font-medium"
        >
          <button
            type="button"
            role="radio"
            aria-checked={source === "competition"}
            disabled={disabled || loading}
            onClick={() => handleSelectSource("competition")}
            className={`min-h-8 cursor-pointer rounded-ap-pill px-3 transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
              source === "competition"
                ? "bg-elevated text-accent shadow-ap-sm"
                : "text-label-secondary hover:text-label"
            }`}
          >
            Chủ đề của giải{!loading ? ` (${topics.length})` : ""}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={source === "system"}
            disabled={disabled || loading}
            onClick={() => handleSelectSource("system")}
            className={`min-h-8 cursor-pointer rounded-ap-pill px-3 transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
              source === "system"
                ? "bg-elevated text-accent shadow-ap-sm"
                : "text-label-secondary hover:text-label"
            }`}
          >
            Chủ đề của hệ thống{systemTopics !== null ? ` (${systemTopics.length})` : ""}
          </button>
        </div>
      </div>

      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled || isCurrentLoading || none}
        className={`${fieldClass} cursor-pointer`}
      >
        <option value="">
          {isCurrentLoading
            ? "Đang tải chủ đề..."
            : noneCompetition
              ? "Giải chưa có đề thi"
              : noneSystem
                ? "Hệ thống chưa có chủ đề"
                : "Chọn chủ đề"}
        </option>
        {source === "system" &&
          systemTopics?.map((t) => (
            <option key={topicIdOf(t)} value={topicIdOf(t)}>
              {t.title}
            </option>
          ))}
        {source === "competition" && suggested.length > 0 && (
          <optgroup label="Gợi ý cho vòng này">
            {suggested.map((t) => (
              <option key={t.topicId} value={t.topicId}>
                {t.title}
              </option>
            ))}
          </optgroup>
        )}
        {source === "competition" && others.length > 0 && (
          <optgroup label={suggested.length > 0 ? "Đề khác" : "Đề của giải"}>
            {others.map((t) => (
              <option key={t.topicId} value={t.topicId}>
                {t.title}
                {t.roundNumber != null ? ` (Vòng ${t.roundNumber})` : ""}
              </option>
            ))}
          </optgroup>
        )}
        {source === "competition" && blocked.length > 0 && (
          <optgroup label="Không chọn được">
            {blocked.map((t) => (
              <option key={t.topicId} value={t.topicId} disabled>
                {t.title} · {unusableReason(t)}
              </option>
            ))}
          </optgroup>
        )}
      </select>

      {noneCompetition && (
        <p className="text-(length:--text-callout) text-label-secondary">
          Giải chưa có đề thi.{" "}
          <Link to={`/organizer/competitions/${competitionId}/topics`} className="text-accent hover:underline">
            Soạn đề ở tab Đề thi
          </Link>{" "}
          (dành cho chủ giải) hoặc chuyển sang <strong>Chủ đề của hệ thống</strong>.
        </p>
      )}

      {chosenCompetitionTopic && (
        <div data-testid="topic-preview" className="space-y-(--s-2) rounded-ap-md bg-canvas-secondary p-(--s-3) text-(length:--text-callout)">
          <p className="font-medium">
            {chosenCompetitionTopic.title}{" "}
            <span className="font-normal text-label-secondary">· {difficultyLabel(chosenCompetitionTopic.difficulty)}</span>
          </p>
          {chosenCompetitionTopic.roundNumber != null && roundNumber != null && chosenCompetitionTopic.roundNumber === roundNumber && (
            <p className="text-(length:--text-caption) font-medium text-accent">Gợi ý cho vòng này</p>
          )}
          {chosenCompetitionTopic.description && (
            <p className="whitespace-pre-line text-label-secondary">{chosenCompetitionTopic.description}</p>
          )}
          {chosenCompetitionTopic.proGuide && (
            <p>
              <span className="font-medium">Phe Ủng hộ: </span>
              <span className="text-label-secondary">{chosenCompetitionTopic.proGuide}</span>
            </p>
          )}
          {chosenCompetitionTopic.conGuide && (
            <p>
              <span className="font-medium">Phe Phản đối: </span>
              <span className="text-label-secondary">{chosenCompetitionTopic.conGuide}</span>
            </p>
          )}
        </div>
      )}

      {chosenSystemTopic && (
        <div data-testid="topic-preview" className="space-y-(--s-2) rounded-ap-md bg-canvas-secondary p-(--s-3) text-(length:--text-callout)">
          <p className="font-medium">{chosenSystemTopic.title}</p>
          {chosenSystemTopic.description && (
            <p className="whitespace-pre-line text-label-secondary">{chosenSystemTopic.description}</p>
          )}
        </div>
      )}
    </div>
  );
};

export default CompetitionTopicPicker;
