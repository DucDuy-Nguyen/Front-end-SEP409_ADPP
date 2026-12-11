import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import JudgeCompetitions from "../pages/judge/JudgeCompetitions";
import JudgeCompetitionDetail from "../pages/judge/JudgeCompetitionDetail";
import { JUDGE_COMPETITIONS_PATH } from "../pages/judge/judgeLogic";

/** /judge/*: the judge's competitions and, in each, their matches and the bracket. The API checks the rights. */
const JudgeRoutes: React.FC = () => (
  <Routes>
    <Route index element={<Navigate to={JUDGE_COMPETITIONS_PATH} replace />} />
    <Route path="competitions" element={<JudgeCompetitions />} />
    <Route path="competitions/:id" element={<JudgeCompetitionDetail />} />
    <Route path="*" element={<Navigate to={JUDGE_COMPETITIONS_PATH} replace />} />
  </Routes>
);

export default JudgeRoutes;
