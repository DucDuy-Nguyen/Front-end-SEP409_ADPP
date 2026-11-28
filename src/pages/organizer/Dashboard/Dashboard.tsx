import React, { useEffect, useState } from "react";
import { FolderKanban, Calendar, Trophy, Users } from "lucide-react";
import topicApi from "../../../api/topicApi";
import competitionApi from "../../../api/competitionApi";
import { AppPageHeader, StatCard } from "../../../components/common";

const OrganizerDashboard: React.FC = () => {
  const [topicCount, setTopicCount] = useState<number>(0);
  const [competitionCount, setCompetitionCount] = useState<number>(0);
  const [activeCompetitionsCount, setActiveCompetitionsCount] = useState<number>(0);
  const [totalParticipantsCount, setTotalParticipantsCount] = useState<number>(0);

  useEffect(() => {
    topicApi
      .getAll({ pageNumber: 1, pageSize: 50 })
      .then((res) => {
        if (res?.success && res.data) {
          const raw = res.data as unknown as { totalCount?: number; items?: unknown[] };
          if (typeof raw.totalCount === "number") {
            setTopicCount(raw.totalCount);
          } else if (Array.isArray(res.data)) {
            setTopicCount(res.data.length);
          } else if (Array.isArray(raw.items)) {
            setTopicCount(raw.items.length);
          }
        }
      })
      .catch(() => {});

    competitionApi
      .getCompetitions()
      .then((res) => {
        if (res?.success && Array.isArray(res.data)) {
          setCompetitionCount(res.data.length);
          setActiveCompetitionsCount(
            res.data.filter(
              (c) =>
                c.status === "OpenRegistration" ||
                c.status === "Ongoing" ||
                c.status === "RegistrationClosed"
            ).length
          );
          const sumParticipants = res.data.reduce(
            (sum, c) =>
              sum + Number((c as { currentParticipantsCount?: number }).currentParticipantsCount || 0),
            0
          );
          setTotalParticipantsCount(sumParticipants);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-8">
      <AppPageHeader
        eyebrow="Cổng Giảng viên & Tổ chức"
        title="Bảng điều khiển Nhà giáo dục"
        subtitle="Quản lý chủ đề tranh biện, sự kiện tập huấn và theo dõi tiến độ học viên."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          label="Chủ đề đã tạo"
          value={topicCount}
          icon={FolderKanban}
          tone="indigo"
          hint="Chủ đề tranh biện"
        />
        <StatCard
          label="Giải đấu đang diễn ra"
          value={activeCompetitionsCount}
          icon={Calendar}
          tone="cyan"
          hint="Đang mở đăng ký / thi đấu"
        />
        <StatCard
          label="Cuộc thi & Giải đấu"
          value={competitionCount}
          icon={Trophy}
          tone="amber"
          hint="Tổng số cuộc thi"
        />
        <StatCard
          label="Tổng thí sinh"
          value={totalParticipantsCount}
          icon={Users}
          tone="emerald"
          hint="Lượt tham gia giải đấu"
        />
      </div>
    </div>
  );
};

export default OrganizerDashboard;
