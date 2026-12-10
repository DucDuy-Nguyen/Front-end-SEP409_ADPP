import React from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { isJudgeOnly, JUDGE_HOME } from "../utils/judgeOnly";

/** Organizing features (dashboard, verification, knowledge base, payments, the competitions list): never for a judge-only account. */
export const NotJudgeOnly: React.FC = () => {
  const { user } = useAuth();
  return isJudgeOnly(user) ? <Navigate to={JUDGE_HOME} replace /> : <Outlet />;
};

/** The workspace's landing page: the assigned matches for a judge-only account, the competitions otherwise. */
export const OrganizerHome: React.FC = () => {
  const { user } = useAuth();
  return <Navigate to={isJudgeOnly(user) ? JUDGE_HOME : "/organizer/competitions"} replace />;
};
