import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ClipboardCheck, Gavel, Plus, RefreshCw, Trophy, UserCheck, Users } from "lucide-react";
import organizerApi from "../../../api/organizerApi";
import CompetitionFormModal from "../../../components/competition/management/CompetitionFormModal";
import CompetitionTime from "../../../components/competition/common/CompetitionTime";
import { OrganizerCompetitionItem } from "../../../types";
import { useAuth } from "../../../hooks/useAuth";
import { ROLES } from "../../../utils/constants";
import { badge, errorMessage, primaryBtn, roleLabel, secondaryBtn, statusLabel, surface, typeLabel } from "../shared/organizerUi";

/** /organizer: the competitions I own or judge. */
const OrganizerCompetitions: React.FC = () => {
  const [items, setItems] = useState<OrganizerCompetitionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  // Only Organizers (Lecturer maps to Organizer) create competitions; others just judge or own existing ones
  const { role } = useAuth();
  const canCreate = role === ROLES.ORGANIZER;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await organizerApi.getMyCompetitions();
      if (res?.success) setItems(Array.isArray(res.data) ? res.data : []);
      else setError(res?.message || "Không tải được danh sách giải.");
    } catch (err) {
      setError(errorMessage(err, "Không tải được danh sách giải."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-6) pb-(--s-8)">
      <section className="flex flex-col gap-(--s-4) pt-(--s-4) sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-[680px] space-y-(--s-2)">
          <h1 className="text-(length:--text-hero) font-bold leading-(--leading-tight) tracking-(--tracking-display)">Ban tổ chức</h1>
          <p className="text-(length:--text-body) leading-(--leading-body) text-label-secondary">
            Các giải bạn làm chủ giải hoặc giám khảo: duyệt đăng ký, phân công giám khảo, chấm trận.
          </p>
        </div>
        <div className="flex flex-wrap gap-(--s-2)">
          <Link to="/organizer/judging" className={secondaryBtn}>
            <Gavel size={16} aria-hidden="true" />
            Hàng chờ chấm
          </Link>
          {canCreate && (
            <button type="button" onClick={() => setCreateOpen(true)} className={primaryBtn}>
              <Plus size={16} aria-hidden="true" />
              Tạo giải
            </button>
          )}
        </div>
      </section>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-(--s-3) rounded-ap-md bg-ap-danger/10 p-(--s-3) text-(length:--text-callout)">
          <span className="flex items-center gap-(--s-2)">
            <AlertCircle size={16} className="shrink-0 text-ap-danger" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={() => void load()} className="cursor-pointer font-medium text-accent hover:underline">
            Thử lại
          </button>
        </div>
      )}

      {loading ? (
        <div role="status" className={`${surface} flex items-center justify-center gap-(--s-2) py-(--s-8) text-label-secondary`}>
          <RefreshCw size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Đang tải...
        </div>
      ) : items.length === 0 && !error ? (
        <div className={`${surface} space-y-(--s-3) px-(--s-6) py-(--s-8) text-center`}>
          <Trophy size={28} className="mx-auto text-label-tertiary" aria-hidden="true" />
          <p className="text-(length:--text-callout) text-label-secondary">Bạn chưa làm chủ giải hay giám khảo giải nào.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-(--s-4) md:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => {
            const awaiting = c.matchesAwaitingReview ?? 0;
            const type = c.type ?? c.competitionType;
            return (
              <li key={c.competitionId}>
                <Link
                  to={`/organizer/competitions/${c.competitionId}`}
                  className={`${surface} flex h-full flex-col gap-(--s-4) p-(--s-5) transition-shadow duration-(--t-base) hover:shadow-ap-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30`}
                >
                  <div className="flex flex-wrap items-center gap-(--s-2)">
                    <span className={`${badge} ${c.myRole === "Owner" ? "bg-accent-soft text-accent" : "bg-canvas-secondary text-label-secondary"}`}>
                      {roleLabel(c.myRole)}
                    </span>
                    <span className={`${badge} bg-canvas-secondary text-label-secondary`}>{typeLabel(type)}</span>
                    {awaiting > 0 && (
                      <span className={`${badge} bg-ap-danger text-white`} aria-label={`${awaiting} trận chờ chấm`}>
                        {awaiting} chờ chấm
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">{c.title}</h2>
                    <p className="text-(length:--text-callout) text-label-secondary">{statusLabel(c.status)}</p>
                    <CompetitionTime times={c} className="text-(length:--text-callout) text-label-secondary" />
                  </div>
                  <dl className="mt-auto grid grid-cols-3 gap-(--s-2) border-t border-separator pt-(--s-3) text-(length:--text-caption) text-label-secondary">
                    <div className="space-y-0.5">
                      <dt className="flex items-center gap-1">
                        <Users size={13} aria-hidden="true" /> Tham gia
                      </dt>
                      <dd className="text-(length:--text-callout) font-medium tabular-nums text-label">
                        {c.participants ?? 0}
                        {c.maxParticipants ? `/${c.maxParticipants}` : ""}
                      </dd>
                    </div>
                    <div className="space-y-0.5">
                      <dt className="flex items-center gap-1">
                        <ClipboardCheck size={13} aria-hidden="true" /> Chờ duyệt
                      </dt>
                      <dd className="text-(length:--text-callout) font-medium tabular-nums text-label">{c.pendingRegistrations ?? 0}</dd>
                    </div>
                    <div className="space-y-0.5">
                      <dt className="flex items-center gap-1">
                        <UserCheck size={13} aria-hidden="true" /> Giám khảo
                      </dt>
                      <dd className="text-(length:--text-callout) font-medium tabular-nums text-label">{c.judgeCount ?? 0}</dd>
                    </div>
                  </dl>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {canCreate && <CompetitionFormModal isOpen={createOpen} onClose={() => setCreateOpen(false)} onSuccess={() => void load()} />}
    </div>
  );
};

export default OrganizerCompetitions;
