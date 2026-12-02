import React from "react";
import { Route, Routes, Navigate, useLocation } from "react-router-dom";
import DebaterDashboard from "../pages/debater/Dashboard/Dashboard";
import Topics from "../pages/debater/Topics/Topics";
import TopicDetail from "../pages/debater/Topics/TopicDetail";
import DebatePractice from "../pages/debater/DebatePractice/DebatePractice";
import DebateRoomEntry from "../pages/debater/DebatePractice/DebateRoomEntry";
import DebateResult from "../pages/debater/DebatePractice/DebateResult";
import Debate1v1Result from "../pages/debater/Debate1v1/Debate1v1Result";
import Matches from "../pages/debater/Matches/Matches";
import EvidenceBank from "../pages/debater/Evidence/EvidenceBank";
import Notifications from "../pages/shared/Notifications/Notifications";
import { MATCHES_PATH, type MatchTab } from "../constants/matchesRoutes";
import DebateHistory from "../pages/debater/DebateHistory/DebateHistory";
import Feedback from "../pages/debater/Feedback/Feedback";
import Progress from "../pages/debater/Progress/Progress";
import Events from "../pages/debater/Events/Events";
import CompetitionDetailPage from "../pages/debater/Competitions/CompetitionDetailPage";
import Competitions from "../pages/debater/Competitions/Competitions";
import MatchResultPage from "../pages/debater/Competitions/MatchResultPage";
import Payments from "../pages/debater/Payments/Payments";
import MyCertificatesPage from "../pages/debater/Certificates/MyCertificatesPage";
import DebaterProfile from "../pages/debater/Profile/Profile";
import DebaterSettings from "../pages/debater/Settings/Settings";

/** The old 1 vs 1 / 2 vs 2 / public-rooms pages now live as tabs of "Thi đấu trực tuyến" (other query params kept). */
const ToMatchesTab: React.FC<{ tab: MatchTab }> = ({ tab }) => {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  params.set("tab", tab);
  return <Navigate to={`${MATCHES_PATH}?${params.toString()}`} replace />;
};

const DebaterRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="dashboard" element={<DebaterDashboard />} />
      <Route path="topics" element={<Topics />} />
      <Route path="topics/:id" element={<TopicDetail />} />
      <Route path="evidence" element={<EvidenceBank />} />
      <Route path="notifications" element={<Notifications />} />
      <Route path="debate" element={<DebatePractice />} />
      <Route path="debate-practice" element={<DebatePractice />} />
      <Route path="debate/:sessionId" element={<DebateRoomEntry />} />
      <Route path="debate/:sessionId/result" element={<DebateResult />} />
      <Route path="matches" element={<Matches />} />
      <Route path="debate-1v1" element={<ToMatchesTab tab="1v1" />} />
      <Route path="debate-1v1/:matchId/result" element={<Debate1v1Result />} />
      <Route path="debate-2v2" element={<ToMatchesTab tab="2v2" />} />
      <Route path="debate-2v2/lobby" element={<ToMatchesTab tab="2v2" />} />
      <Route path="public-rooms" element={<ToMatchesTab tab="rooms" />} />
      <Route path="history" element={<DebateHistory />} />
      <Route path="debate-history" element={<DebateHistory />} />
      <Route path="feedback" element={<Feedback />} />
      <Route path="progress" element={<Progress />} />
      <Route path="events" element={<Events />} />
      <Route path="competitions" element={<Competitions />} />
      <Route path="competitions/:id" element={<CompetitionDetailPage />} />
      <Route path="competitions/:id/matches/:matchId/result" element={<MatchResultPage />} />
      <Route path="certificates" element={<MyCertificatesPage />} />
      <Route path="payments" element={<Payments />} />
      <Route path="profile" element={<DebaterProfile />} />
      <Route path="settings" element={<DebaterSettings />} />
      <Route path="*" element={<Navigate to="dashboard" replace />} />
    </Routes>
  );
};

export default DebaterRoutes;
