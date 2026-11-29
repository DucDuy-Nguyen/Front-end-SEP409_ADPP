import React from "react";
import { Route, Routes, Navigate } from "react-router-dom";
import OrganizerDashboard from "../pages/organizer/Dashboard/Dashboard";
import OrganizerProfile from "../pages/organizer/Profile/Profile";
import OrganizerCompetitions from "../pages/organizer/Competitions/OrganizerCompetitions";
import OrganizerCompetitionDetail from "../pages/organizer/Competitions/OrganizerCompetitionDetail";
import JudgingQueue from "../pages/organizer/Judging/JudgingQueue";
import MatchReview from "../pages/organizer/Review/MatchReview";
import CompetitionSessions from "../pages/organizer/Sessions/CompetitionSessions";
import SessionsIndex from "../pages/organizer/Sessions/SessionsIndex";
import MatchWatch from "../pages/organizer/Sessions/MatchWatch";
import Payments from "../pages/debater/Payments/Payments";
import DebaterSettings from "../pages/debater/Settings/Settings";
import RoleProtectedRoute from "./RoleProtectedRoute";
import { ROLES } from "../utils/constants";

const OrganizerRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Competition workspace: open to every signed-in user (owners, judges), the API checks rights */}
      <Route index element={<Navigate to="competitions" replace />} />
      <Route path="competitions" element={<OrganizerCompetitions />} />
      <Route path="competitions/:id" element={<OrganizerCompetitionDetail />} />
      <Route path="competitions/:id/matches/:mid/review" element={<MatchReview />} />
      <Route path="competitions/:id/sessions" element={<CompetitionSessions />} />
      <Route path="sessions" element={<SessionsIndex />} />
      <Route path="sessions/:sessionId/watch" element={<MatchWatch />} />
      <Route path="judging" element={<JudgingQueue />} />

      {/* Organizer only. Payments and settings: an Organizer has no /debater access,
          but still tops up credit to create competitions. */}
      <Route element={<RoleProtectedRoute allowedRoles={[ROLES.ORGANIZER]} />}>
        <Route path="dashboard" element={<OrganizerDashboard />} />
        <Route path="profile" element={<OrganizerProfile />} />
        <Route path="payments" element={<Payments />} />
        <Route path="settings" element={<DebaterSettings />} />
      </Route>

      <Route path="*" element={<Navigate to="/organizer/competitions" replace />} />
    </Routes>
  );
};

export default OrganizerRoutes;
