import React, { useState, useEffect, useCallback } from "react";
import competitionApi from "../../../api/competitionApi";
import {
  CompetitionDetail,
  CompetitionRegistration,
  CompetitionTeamDetail,
  CompetitionTeamRequest,
  CompetitionJudge,
  User,
} from "../../../types";

export type CompetitionDetailTab = "overview" | "registration" | "teams" | "judges" | "bracket" | "schedule";

interface Options {
  competitionId: number | null;
  /** Loads when true (the modal passes isOpen, the page passes true). */
  isOpen: boolean;
  currentUser: User | null;
  initialTab?: CompetitionDetailTab;
  onStatusChanged?: () => void;
}

/** Data and actions of one competition for a participant: registration, teams, judges. */
export const useCompetitionDetail = ({ competitionId, isOpen, currentUser, initialTab, onStatusChanged }: Options) => {
  const [activeTab, setActiveTab] = useState<CompetitionDetailTab>(initialTab || "overview");
  const [competition, setCompetition] = useState<CompetitionDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Individual registration state
  const [myRegistration, setMyRegistration] = useState<CompetitionRegistration | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [showCancelModal, setShowCancelModal] = useState(false);

  // Team state
  const [teams, setTeams] = useState<CompetitionTeamDetail[]>([]);
  const [myTeam, setMyTeam] = useState<CompetitionTeamDetail | null>(null);
  const [isCaptain, setIsCaptain] = useState(false);
  const [myInvitations, setMyInvitations] = useState<CompetitionTeamRequest[]>([]);
  const [teamJoinRequests, setTeamJoinRequests] = useState<CompetitionTeamRequest[]>([]);

  // Team action modals
  const [showCreateTeamModal, setShowCreateTeamModal] = useState(false);
  const [newTeamName, setNewTeamName] = useState("");
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteUserId, setInviteUserId] = useState<string>("");

  // Judges
  const [judges, setJudges] = useState<CompetitionJudge[]>([]);

  const currentUserId = currentUser?.userId ? Number(currentUser.userId) : null;
  const isCreator = Boolean(competition && currentUserId && competition.createdBy === currentUserId);
  const isJudge = Boolean(currentUserId && judges.some((j) => j.userId === currentUserId));
  const isOrganizerOrJudge = isCreator || isJudge;

  const isParticipantApproved = Boolean(
    (competition?.competitionType === "INDIVIDUAL" && myRegistration?.status === "Approved") ||
    (competition?.competitionType === "TEAM" && myTeam != null && myTeam.status !== "Withdrawn")
  );

  const isParticipantPending = Boolean(
    competition?.competitionType === "INDIVIDUAL" && myRegistration?.status === "Pending"
  );

  const isRegistrationPhase =
    competition?.status === "OpenRegistration" || competition?.status === "RegistrationClosed";

  const canCancelRegistration = Boolean(
    myRegistration &&
      (myRegistration.status === "Pending" || myRegistration.status === "Approved") &&
      isRegistrationPhase
  );

  const canModifyTeam = Boolean(myTeam && isRegistrationPhase);

  const loadData = useCallback(async () => {
    if (!competitionId) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      // 1. Fetch competition details
      const detailRes = await competitionApi.getCompetitionById(competitionId);
      if (detailRes.success && detailRes.data) {
        setCompetition(detailRes.data);

        // 2. If INDIVIDUAL, fetch user's registration
        if (detailRes.data.competitionType === "INDIVIDUAL" && currentUserId) {
          const regRes = await competitionApi.getMyRegistration(competitionId, currentUserId);
          if (regRes.success) {
            setMyRegistration(regRes.data || null);
          }
        }

        // 3. If TEAM, fetch teams, invitations, and user's team details
        if (detailRes.data.competitionType === "TEAM") {
          const teamsRes = await competitionApi.getTeams(competitionId);
          if (teamsRes.success && teamsRes.data) {
            // Fetch detail for each team to get member list
            const detailedTeams: CompetitionTeamDetail[] = await Promise.all(
              teamsRes.data.map(async (t) => {
                try {
                  const d = await competitionApi.getTeamById(competitionId, t.teamId);
                  return d.data || { ...t, captainName: "", members: [] };
                } catch {
                  return { ...t, captainName: "", members: [] };
                }
              })
            );
            setTeams(detailedTeams);

            // Determine if current user belongs to any active team
            if (currentUserId) {
              const activeTeam = detailedTeams.find(
                (t) =>
                  t.status === "Active" &&
                  (t.captainUserId === currentUserId ||
                    t.members?.some((m) => m.userId === currentUserId))
              );
              setMyTeam(activeTeam || null);
              const userIsCaptain = activeTeam?.captainUserId === currentUserId;
              setIsCaptain(userIsCaptain);

              // If captain, fetch incoming join requests
              if (activeTeam && userIsCaptain) {
                try {
                  const reqRes = await competitionApi.getTeamJoinRequests(competitionId, activeTeam.teamId);
                  if (reqRes.success && reqRes.data) {
                    setTeamJoinRequests(reqRes.data as unknown as CompetitionTeamRequest[]);
                  }
                } catch {
                  setTeamJoinRequests([]);
                }
              }

              // Fetch my invitations
              try {
                const invRes = await competitionApi.getMyInvitations(competitionId);
                if (invRes.success && invRes.data) {
                  setMyInvitations(invRes.data as unknown as CompetitionTeamRequest[]);
                }
              } catch {
                setMyInvitations([]);
              }
            }
          }
        }

        // 4. Fetch judges
        try {
          const judgeRes = await competitionApi.getJudges(competitionId);
          if (judgeRes.success && judgeRes.data) {
            setJudges(judgeRes.data);
          }
        } catch {
          setJudges([]);
        }
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setErrorMsg(e.message || "Không thể tải thông tin cuộc thi.");
    } finally {
      setLoading(false);
    }
  }, [competitionId, currentUserId]);

  useEffect(() => {
    if (isOpen && competitionId) {
      loadData();
      setActiveTab(initialTab || "overview");
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen, competitionId, loadData, initialTab]);

  const showNotification = (msg: string, isError = false) => {
    if (isError) {
      setErrorMsg(msg);
      setSuccessMsg(null);
    } else {
      setSuccessMsg(msg);
      setErrorMsg(null);
      setTimeout(() => setSuccessMsg(null), 4000);
    }
  };

  // ── Individual Actions ─────────────────────────────────────
  const handleRegisterIndividual = async () => {
    if (!competitionId) return;
    setActionLoading(true);
    setErrorMsg(null);
    try {
      const res = await competitionApi.registerIndividual(competitionId);
      if (res.success) {
        showNotification("Đăng ký cá nhân thành công! Trạng thái: Đang chờ duyệt.");
        await loadData();
        onStatusChanged?.();
      } else {
        showNotification(res.message || "Đăng ký không thành công.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Đăng ký thất bại.", true);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelRegistration = async () => {
    if (!competitionId) return;
    if (!canCancelRegistration) {
      showNotification("Không thể hủy đăng ký khi cuộc thi đã diễn ra hoặc đã kết thúc.", true);
      return;
    }
    setActionLoading(true);
    try {
      const res = await competitionApi.cancelMyRegistration(
        competitionId,
        cancelReason || "Thí sinh tự hủy đăng ký"
      );
      if (res.success) {
        showNotification("Đã hủy đăng ký thành công.");
        setShowCancelModal(false);
        setCancelReason("");
        await loadData();
        onStatusChanged?.();
      } else {
        showNotification(res.message || "Hủy đăng ký thất bại.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Hủy đăng ký thất bại.", true);
    } finally {
      setActionLoading(false);
    }
  };

  // ── Team Actions ───────────────────────────────────────────
  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!competitionId || !newTeamName.trim()) return;
    setActionLoading(true);
    try {
      const res = await competitionApi.createTeam(competitionId, { teamName: newTeamName.trim() });
      if (res.success) {
        showNotification(`Tạo đội "${newTeamName}" thành công! Bạn là Đội trưởng.`);
        setShowCreateTeamModal(false);
        setNewTeamName("");
        await loadData();
        onStatusChanged?.();
      } else {
        showNotification(res.message || "Không thể tạo đội.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Không thể tạo đội.", true);
    } finally {
      setActionLoading(false);
    }
  };

  const handleWithdrawTeam = async () => {
    if (!competitionId || !myTeam) return;
    if (!canModifyTeam) {
      showNotification("Không thể rút đội khi cuộc thi đã diễn ra hoặc đã kết thúc.", true);
      return;
    }
    if (!window.confirm("Bạn có chắc chắn muốn rút đội khỏi cuộc thi? Hành động này không thể hoàn tác.")) return;

    setActionLoading(true);
    try {
      const res = await competitionApi.withdrawTeam(competitionId, myTeam.teamId);
      if (res.success) {
        showNotification("Đã rút đội khỏi cuộc thi thành công.");
        await loadData();
        onStatusChanged?.();
      } else {
        showNotification(res.message || "Rút đội thất bại.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Rút đội thất bại.", true);
    } finally {
      setActionLoading(false);
    }
  };

  const handleLeaveTeam = async () => {
    if (!competitionId || !myTeam) return;
    if (!canModifyTeam) {
      showNotification("Không thể rời đội khi cuộc thi đã diễn ra hoặc đã kết thúc.", true);
      return;
    }
    if (!window.confirm("Bạn có chắc chắn muốn rời khỏi đội?")) return;

    setActionLoading(true);
    try {
      const res = await competitionApi.leaveTeam(competitionId, myTeam.teamId);
      if (res.success) {
        showNotification("Đã rời đội thành công.");
        await loadData();
        onStatusChanged?.();
      } else {
        showNotification(res.message || "Rời đội thất bại.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Rời đội thất bại.", true);
    } finally {
      setActionLoading(false);
    }
  };

  const handleKickMember = async (memberUserId: number) => {
    if (!competitionId || !myTeam) return;
    if (!window.confirm("Bạn có chắc chắn muốn mời thành viên này ra khỏi đội?")) return;

    setActionLoading(true);
    try {
      const res = await competitionApi.removeTeamMember(competitionId, myTeam.teamId, memberUserId);
      if (res.success) {
        showNotification("Đã xóa thành viên khỏi đội.");
        await loadData();
        onStatusChanged?.();
      } else {
        showNotification(res.message || "Không thể xóa thành viên.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Không thể xóa thành viên.", true);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!competitionId || !myTeam || !inviteUserId.trim()) return;

    const targetUserId = parseInt(inviteUserId.trim(), 10);
    if (isNaN(targetUserId)) {
      showNotification("User ID phải là số hợp lệ.", true);
      return;
    }

    setActionLoading(true);
    try {
      const res = await competitionApi.sendTeamInvitation(competitionId, myTeam.teamId, {
        userId: targetUserId,
      });
      if (res.success) {
        showNotification("Đã gửi lời mời tham gia đội thành công.");
        setShowInviteModal(false);
        setInviteUserId("");
        await loadData();
      } else {
        showNotification(res.message || "Gửi lời mời thất bại.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Gửi lời mời thất bại.", true);
    } finally {
      setActionLoading(false);
    }
  };

  const handleAcceptInvitation = async (invitationId: number) => {
    if (!competitionId) return;
    setActionLoading(true);
    try {
      const res = await competitionApi.acceptInvitation(competitionId, invitationId);
      if (res.success) {
        showNotification("Đã tham gia đội thành công!");
        await loadData();
        onStatusChanged?.();
      } else {
        showNotification(res.message || "Chấp nhận lời mời thất bại.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Chấp nhận lời mời thất bại.", true);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectInvitation = async (invitationId: number) => {
    if (!competitionId) return;
    setActionLoading(true);
    try {
      const res = await competitionApi.rejectInvitation(competitionId, invitationId);
      if (res.success) {
        showNotification("Đã từ chối lời mời.");
        await loadData();
      } else {
        showNotification(res.message || "Từ chối lời mời thất bại.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Từ chối lời mời thất bại.", true);
    } finally {
      setActionLoading(false);
    }
  };

  const handleJoinRequest = async (teamId: number) => {
    if (!competitionId) return;
    setActionLoading(true);
    try {
      const res = await competitionApi.createJoinRequest(competitionId, teamId);
      if (res.success) {
        showNotification("Đã gửi yêu cầu gia nhập đội! Vui lòng chờ Đội trưởng duyệt.");
        await loadData();
      } else {
        showNotification(res.message || "Gửi yêu cầu gia nhập thất bại.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Gửi yêu cầu thất bại.", true);
    } finally {
      setActionLoading(false);
    }
  };

  const handleApproveJoinRequest = async (teamId: number, requestId: number) => {
    if (!competitionId) return;
    setActionLoading(true);
    try {
      const res = await competitionApi.approveJoinRequest(competitionId, teamId, requestId);
      if (res.success) {
        showNotification("Đã duyệt thành viên vào đội thành công!");
        await loadData();
        onStatusChanged?.();
      } else {
        showNotification(res.message || "Duyệt yêu cầu thất bại.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Duyệt yêu cầu thất bại.", true);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectJoinRequest = async (teamId: number, requestId: number) => {
    if (!competitionId) return;
    setActionLoading(true);
    try {
      const res = await competitionApi.rejectJoinRequest(competitionId, teamId, requestId);
      if (res.success) {
        showNotification("Đã từ chối yêu cầu gia nhập.");
        await loadData();
      } else {
        showNotification(res.message || "Từ chối yêu cầu thất bại.", true);
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      showNotification(e.message || "Từ chối yêu cầu thất bại.", true);
    } finally {
      setActionLoading(false);
    }
  };

  return {
    activeTab,
    setActiveTab,
    competition,
    setCompetition,
    loading,
    setLoading,
    actionLoading,
    setActionLoading,
    errorMsg,
    setErrorMsg,
    successMsg,
    setSuccessMsg,
    myRegistration,
    setMyRegistration,
    cancelReason,
    setCancelReason,
    showCancelModal,
    setShowCancelModal,
    teams,
    setTeams,
    myTeam,
    setMyTeam,
    isCaptain,
    setIsCaptain,
    myInvitations,
    setMyInvitations,
    teamJoinRequests,
    setTeamJoinRequests,
    showCreateTeamModal,
    setShowCreateTeamModal,
    newTeamName,
    setNewTeamName,
    showInviteModal,
    setShowInviteModal,
    inviteUserId,
    setInviteUserId,
    judges,
    setJudges,
    currentUserId,
    isCreator,
    isJudge,
    isOrganizerOrJudge,
    isParticipantApproved,
    isParticipantPending,
    isRegistrationPhase,
    canCancelRegistration,
    canModifyTeam,
    loadData,
    showNotification,
    handleRegisterIndividual,
    handleCancelRegistration,
    handleCreateTeam,
    handleWithdrawTeam,
    handleLeaveTeam,
    handleKickMember,
    handleSendInvitation,
    handleAcceptInvitation,
    handleRejectInvitation,
    handleJoinRequest,
    handleApproveJoinRequest,
    handleRejectJoinRequest,
  };
};

export type CompetitionDetailState = ReturnType<typeof useCompetitionDetail>;
