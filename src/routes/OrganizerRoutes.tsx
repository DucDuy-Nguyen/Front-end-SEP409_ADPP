import React from "react";
import { Route, Routes, Navigate } from "react-router-dom";
import OrganizerDashboard from "../pages/organizer/Dashboard/Dashboard";
import OrganizerVerificationPage from "../pages/organizer/Verification/OrganizerVerificationPage";
import OrganizerProfile from "../pages/organizer/Profile/Profile";
import OrganizerCompetitions from "../pages/organizer/Competitions/OrganizerCompetitions";
import OrganizerCompetitionDetail from "../pages/organizer/Competitions/OrganizerCompetitionDetail";
import JudgingQueue from "../pages/organizer/Judging/JudgingQueue";
import MatchReview from "../pages/organizer/Review/MatchReview";
import MatchWatch from "../pages/organizer/Sessions/MatchWatch";
import Payments from "../pages/debater/Payments/Payments";
import DebaterSettings from "../pages/debater/Settings/Settings";
import Notifications from "../pages/shared/Notifications/Notifications";
import KnowledgeBaseManagement from "../pages/shared/KnowledgeBase/KnowledgeBaseManagement";
import RoleProtectedRoute from "./RoleProtectedRoute";
import { ROLES } from "../utils/constants";
import { NotJudgeOnly, OrganizerHome } from "./JudgeOnlyGuard";

const OrganizerRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Competition workspace: open to every signed-in user (owners, judges), the API checks rights */}
      <Route index element={<OrganizerHome />} />
      <Route element={<NotJudgeOnly />}>
        <Route path="competitions" element={<OrganizerCompetitions />} />
      </Route>
      {/* One competition = one workspace; each tab has its URL (…/sessions is its live sessions board) */}
      <Route path="competitions/:id" element={<OrganizerCompetitionDetail />} />
      <Route path="competitions/:id/:tab" element={<OrganizerCompetitionDetail />} />
      <Route path="competitions/:id/matches/:mid/review" element={<MatchReview />} />
      {/* Sessions are run inside each competition ("Phiên thi đấu" tab); the old list redirects there */}
      <Route path="sessions" element={<Navigate to="/organizer/competitions" replace />} />
      <Route path="sessions/:sessionId/watch" element={<MatchWatch />} />
      {/* "Chấm điểm": waiting matches and the history of graded ones (?view=done) */}
      <Route path="judging" element={<JudgingQueue />} />
      <Route path="notifications" element={<Notifications />} />

      {/* Organizer only. Payments and settings: an Organizer has no /debater access,
          but still tops up credit to create competitions. */}
      <Route element={<RoleProtectedRoute allowedRoles={[ROLES.ORGANIZER]} />}>
        <Route element={<NotJudgeOnly />}>
          <Route path="dashboard" element={<OrganizerDashboard />} />
          <Route path="verification" element={<OrganizerVerificationPage />} />
          <Route path="knowledge-base" element={<KnowledgeBaseManagement />} />
          <Route path="payments" element={<Payments workspace="organizer" />} />
        </Route>
        <Route path="profile" element={<OrganizerProfile />} />
        <Route path="settings" element={<DebaterSettings />} />
      </Route>

      <Route path="*" element={<OrganizerHome />} />
    </Routes>
  );
};

export default OrganizerRoutes;
