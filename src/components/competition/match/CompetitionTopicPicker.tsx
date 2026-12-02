import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import competitionApi from "../../../api/competitionApi";
import topicApi from "../../../api/topicApi";
import type { Topic } from "../../../types";
import type { CompetitionTopicDto } from "../../../types/competitionTopic.types";
import { difficultyLabel, sortForRound, unusableReason } from "../../../utils/competitionTopics";
import { fieldClass } from "../../../pages/organizer/shared/organizerUi";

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

/**
 * Picks the topic of a match from the competition's own set (only usable ones can be chosen).
 * A competition that has no set yet and predates the approval flow keeps using the shared topic bank.
 */
const CompetitionTopicPicker: React.FC<Props> = ({ competitionId, roundNumber, value, onChange, onError, id = "match-topic", label = "Chủ đề cho trận", disabled }) => {
  const [loading, setLoading] = useState(true);
  const [topics, setTopics] = useState<CompetitionTopicDto[]>([]);
  const [legacy, setLegacy] = useState<Topic[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setLegacy(null);
    (async () => {
      try {
        const res = await competitionApi.getTopics(competitionId);
        const list = res?.success && res.data ? res.data.topics : [];
        if (cancelled) return;
        if (list.length > 0) {
          setTopics(list);
          return;
        }
        setTopics([]);
        // No set: an older competition (no approval field) still uses the shared bank
        const detail = await competitionApi.getCompetitionById(competitionId);
        if (cancelled) return;
        if (detail?.data && detail.data.approvalStatus == null) {
          const bank = await topicApi.getAll({ pageSize: 100, isActive: true });
          if (!cancelled) setLegacy(bank?.success && bank.data?.items ? bank.data.items : []);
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

  const sorted = useMemo(() => sortForRound(topics, roundNumber), [topics, roundNumber]);
  const suggested = sorted.filter((t) => t.isUsable && roundNumber != null && t.roundNumber === roundNumber);
  const others = sorted.filter((t) => t.isUsable && !suggested.includes(t));
  const blocked = sorted.filter((t) => !t.isUsable);
  const chosen = topics.find((t) => String(t.topicId) === value);

  const none = !loading && !failed && topics.length === 0 && legacy === null;

  return (
    <div className="space-y-(--s-3)">
      <label htmlFor={id} className="block text-(length:--text-callout) text-label-secondary">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled || loading || none} className={`${fieldClass} cursor-pointer`}>
        <option value="">{loading ? "Đang tải chủ đề..." : none ? "Giải chưa có đề thi" : "Chọn chủ đề"}</option>
        {legacy?.map((t) => (
          <option key={topicIdOf(t)} value={topicIdOf(t)}>
            {t.title}
          </option>
        ))}
        {suggested.length > 0 && (
          <optgroup label="Gợi ý cho vòng này">
            {suggested.map((t) => (
              <option key={t.topicId} value={t.topicId}>
                {t.title}
              </option>
            ))}
          </optgroup>
        )}
        {others.length > 0 && (
          <optgroup label={suggested.length > 0 ? "Đề khác" : "Đề của giải"}>
            {others.map((t) => (
              <option key={t.topicId} value={t.topicId}>
                {t.title}
                {t.roundNumber != null ? ` (Vòng ${t.roundNumber})` : ""}
              </option>
            ))}
          </optgroup>
        )}
        {blocked.length > 0 && (
          <optgroup label="Không chọn được">
            {blocked.map((t) => (
              <option key={t.topicId} value={t.topicId} disabled>
                {t.title} · {unusableReason(t)}
              </option>
            ))}
          </optgroup>
        )}
      </select>

      {none && (
        <p className="text-(length:--text-callout) text-label-secondary">
          Giải chưa có đề thi.{" "}
          <Link to={`/organizer/competitions/${competitionId}/topics`} className="text-accent hover:underline">
            Soạn đề ở tab Đề thi
          </Link>{" "}
          (dành cho chủ giải).
        </p>
      )}

      {chosen && (
        <div data-testid="topic-preview" className="space-y-(--s-2) rounded-ap-md bg-canvas-secondary p-(--s-3) text-(length:--text-callout)">
          <p className="font-medium">
            {chosen.title} <span className="font-normal text-label-secondary">· {difficultyLabel(chosen.difficulty)}</span>
          </p>
          {chosen.roundNumber != null && roundNumber != null && chosen.roundNumber === roundNumber && (
            <p className="text-(length:--text-caption) font-medium text-accent">Gợi ý cho vòng này</p>
          )}
          {chosen.description && <p className="whitespace-pre-line text-label-secondary">{chosen.description}</p>}
          {chosen.proGuide && (
            <p>
              <span className="font-medium">Phe Ủng hộ: </span>
              <span className="text-label-secondary">{chosen.proGuide}</span>
            </p>
          )}
          {chosen.conGuide && (
            <p>
              <span className="font-medium">Phe Phản đối: </span>
              <span className="text-label-secondary">{chosen.conGuide}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default CompetitionTopicPicker;
