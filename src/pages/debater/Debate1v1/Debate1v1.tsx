import React, { useState, useEffect, useMemo, useCallback } from "react";
import { UserCodeTag } from "../../../components/common/UserCode";
import { isUserCode, normalizeUserCode, USER_CODE_NOT_FOUND } from "../../../utils/userCode";
import { useLocation, useNavigate } from "react-router-dom";
import { creditHub } from "../../../services/creditHub";
import { clearActiveDebateSession, readActiveDebateSession } from "../../../hooks/useDebateNavigationGuard";
import Button from "../../../components/common/Button";
import Modal from "../../../components/common/Modal";
import Input from "../../../components/common/Input";
import P2pMatchHistoryTable from "../../../components/debate/history/P2pMatchHistoryTable";
import OutOfPassesDialog from "../../../components/debate/OutOfPassesDialog";
import { getInsufficientPasses, type InsufficientPassesInfo } from "../../../utils/debatePasses";
import { filterP2pHistoryByMode } from "../../../utils/p2pHistoryFilter";
import TopicSelectCombobox, {
  SelectedTopicOption,
} from "../../../components/topic/TopicSelectCombobox";
import { IllustratedPageBanner, AdppMascot } from "../../../components/common";
import debate1v1Bg from "../../../assets/images/banners/debate-1v1-bg.webp";
import {
  Plus,
  Check,
  Swords,
  AlertCircle,
  RefreshCw,
  Loader2,
  Send,
  X,
  Inbox,
  ArrowRight,
} from "lucide-react";
import { debateApi } from "../../../api";
import {
  ChallengeResponse,
  SystemDebateSide,
  CreateChallengeRequest,
  CreateP2pSessionRequest,
  DebateHistoryItemDto,
} from "../../../types";

const USER_CODE_FORMAT_ERROR = "ID phải gồm đúng 5 ký tự chữ hoặc số.";
/** The Backend's "Không tìm thấy người dùng có ID này." (shown under the ID input, not as a banner). */
const isUserNotFound = (message?: string | null) => Boolean(message && message.includes(USER_CODE_NOT_FOUND.replace(/\.$/, "")));

interface RematchPrefillState {
  opponentUserCode?: string | null;
  topicId?: number | null;
  topicTitle?: string | null;
  preferredSide?: number | null;
  turnTimeLimitSeconds?: number | null;
}

/**
 * Resolves the authoritative display lifecycle of a P2P challenge from Backend fields
 * (effectiveStatus + sessionStatus + legacy status fallback).
 * Never treats an Accepted challenge with a Cancelled/Completed DebateSession as enterable.
 */
export function resolveChallengeLifecycle(challenge: ChallengeResponse): {
  effectiveStatus: string;
  canEnterRoom: boolean;
  canViewResult: boolean;
  canRematch: boolean;
  isActive: boolean;
} {
  const rawSessionStatus = challenge.sessionStatus;
  const sessionNorm =
    rawSessionStatus === 4 || String(rawSessionStatus).toLowerCase() === "cancelled"
      ? "Cancelled"
      : rawSessionStatus === 3 || String(rawSessionStatus).toLowerCase() === "completed"
        ? "Completed"
        : rawSessionStatus === 2 || String(rawSessionStatus).toLowerCase() === "inprogress"
          ? "InProgress"
          : rawSessionStatus === 1 || String(rawSessionStatus).toLowerCase() === "waiting"
            ? "Waiting"
            : null;

  let effectiveStatus = challenge.effectiveStatus || "";
  if (!effectiveStatus) {
    if (challenge.status === 2) {
      if (sessionNorm === "Cancelled") effectiveStatus = "Cancelled";
      else if (sessionNorm === "Completed") effectiveStatus = "Completed";
      else if (sessionNorm === "Waiting") effectiveStatus = "Waiting";
      else if (sessionNorm === "InProgress") effectiveStatus = "InProgress";
      else effectiveStatus = challenge.debateSessionId ? "Accepted" : "Cancelled";
    } else if (challenge.status === 3) {
      effectiveStatus = "Rejected";
    } else if (challenge.status === 4) {
      effectiveStatus = "Cancelled";
    } else if (challenge.status === 5) {
      effectiveStatus = "Expired";
    } else {
      effectiveStatus = "Pending";
    }
  }

  const canEnterRoom =
    typeof challenge.canEnterRoom === "boolean"
      ? challenge.canEnterRoom
      : Boolean(
        challenge.debateSessionId &&
        (effectiveStatus === "Accepted" ||
          effectiveStatus === "Waiting" ||
          effectiveStatus === "InProgress")
      );
  const canViewResult = Boolean(challenge.debateSessionId && effectiveStatus === "Completed");
  const canRematch =
    typeof challenge.canRematch === "boolean"
      ? challenge.canRematch
      : effectiveStatus === "Cancelled" ||
      effectiveStatus === "Expired" ||
      effectiveStatus === "Rejected";
  const isActive =
    effectiveStatus === "Pending" ||
    effectiveStatus === "Accepted" ||
    effectiveStatus === "Waiting" ||
    effectiveStatus === "InProgress";

  return { effectiveStatus, canEnterRoom, canViewResult, canRematch, isActive };
}

const Debate1v1: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [outOfPasses, setOutOfPasses] = useState<InsufficientPassesInfo | null>(null);
  const [activeTab, setActiveTab] = useState<"received" | "sent" | "find" | "history">("received");
  const [activeDebateSession, setActiveDebateSession] = useState(() => readActiveDebateSession());

  // State for Challenges
  const [receivedChallenges, setReceivedChallenges] = useState<ChallengeResponse[]>([]);
  const [sentChallenges, setSentChallenges] = useState<ChallengeResponse[]>([]);
  const [historyList, setHistoryList] = useState<DebateHistoryItemDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Create Challenge Modal / Tab State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [targetUserCode, setTargetUserCode] = useState<string>("");
  // Under the ID input: not 5 letters/digits, or "Không tìm thấy người dùng có ID này." from the Backend
  const [targetError, setTargetError] = useState<string | null>(null);
  const changeTarget = (value: string) => {
    setTargetUserCode(value);
    if (targetError) setTargetError(null);
  };
  const [selectedChallengeTopic, setSelectedChallengeTopic] = useState<SelectedTopicOption | null>(null);
  const [challengerSide, setChallengerSide] = useState<number>(SystemDebateSide.PRO);
  const [timeLimit, setTimeLimit] = useState<number>(180);
  const [isRematchMode, setIsRematchMode] = useState<boolean>(false);
  const [isSubmittingChallenge, setIsSubmittingChallenge] = useState(false);

  // P2P Direct Room State (POST /api/Debate/p2p)
  const [showCreateP2pModal, setShowCreateP2pModal] = useState(false);
  const [p2pTitle, setP2pTitle] = useState<string>("");
  const [selectedP2pTopic, setSelectedP2pTopic] = useState<SelectedTopicOption | null>(null);
  const [p2pSide, setP2pSide] = useState<number>(SystemDebateSide.PRO);
  const [p2pTimeLimit, setP2pTimeLimit] = useState<number>(180);
  const [p2pVisibility, setP2pVisibility] = useState<"public" | "private" | null>(null);
  const [isSubmittingP2p, setIsSubmittingP2p] = useState(false);

  // Join P2P Room by ID State (POST /api/Debate/{id}/join)
  const [showJoinP2pModal, setShowJoinP2pModal] = useState(false);
  const [joinSessionId, setJoinSessionId] = useState<string>("");
  const [isSubmittingJoin, setIsSubmittingJoin] = useState(false);

  const fetchAllData = useCallback(async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) setLoading(true);
    try {
      const [recRes, sentRes, histRes] = await Promise.allSettled([
        debateApi.getReceivedChallenges(),
        debateApi.getSentChallenges(),
        debateApi.getUserHistory(),
      ]);

      if (recRes.status === "fulfilled" && recRes.value?.success && Array.isArray(recRes.value.data)) {
        setReceivedChallenges(recRes.value.data);
      }
      if (sentRes.status === "fulfilled" && sentRes.value?.success && Array.isArray(sentRes.value.data)) {
        setSentChallenges(sentRes.value.data);
      }
      if (histRes.status === "fulfilled" && histRes.value?.success && Array.isArray(histRes.value.data)) {
        setHistoryList(histRes.value.data);
        // Clear stale active-session recovery banner if that session is now Cancelled or Completed
        const stored = readActiveDebateSession();
        if (stored) {
          const match = histRes.value.data.find((h) => String(h.sessionId) === String(stored.sessionId));
          if (
            match &&
            (match.status === 4 ||
              String(match.status) === "Cancelled" ||
              match.status === 3 ||
              String(match.status) === "Completed")
          ) {
            clearActiveDebateSession(stored.sessionId);
            setActiveDebateSession(null);
          }
        }
      }
    } catch (err) {
      console.warn("Failed fetching challenge data:", err);
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAllData();
  }, [fetchAllData]);

  // Real-time SignalR sync for ChallengeUpdated (no F5 needed) + re-sync on reconnect
  useEffect(() => {
    void creditHub.connect();
    const unsubChallenge = creditHub.onChallengeUpdated((evt) => {
      const updated = evt?.challenge;
      if (!updated) return;

      const patchList = (list: ChallengeResponse[]) => {
        const idx = list.findIndex((c) => c.challengeId === updated.challengeId);
        if (idx >= 0) {
          const next = [...list];
          next[idx] = updated;
          return next;
        }
        return list;
      };

      setReceivedChallenges(patchList);
      setSentChallenges(patchList);

      if (
        updated.debateSessionId &&
        (updated.effectiveStatus === "Cancelled" ||
          updated.effectiveStatus === "Expired" ||
          updated.effectiveStatus === "Completed")
      ) {
        clearActiveDebateSession(String(updated.debateSessionId));
        setActiveDebateSession((prev) =>
          prev && String(prev.sessionId) === String(updated.debateSessionId) ? null : prev
        );
      }

      // Silently refresh full lists + history so newly created challenges and cancelled sessions move to history immediately
      void fetchAllData({ silent: true });
    });

    const unsubReconnect = creditHub.onReconnect(() => {
      void fetchAllData({ silent: true });
    });

    return () => {
      unsubChallenge();
      unsubReconnect();
    };
  }, [fetchAllData]);

  const openRematchModal = useCallback((prefill: RematchPrefillState) => {
    setTargetUserCode(prefill.opponentUserCode ? normalizeUserCode(prefill.opponentUserCode) : "");
    setTargetError(null);
    if (prefill.topicId && prefill.topicTitle) {
      setSelectedChallengeTopic({
        topicId: prefill.topicId,
        title: prefill.topicTitle,
        topicText: prefill.topicTitle,
      });
    } else {
      setSelectedChallengeTopic(null);
    }
    setChallengerSide(
      prefill.preferredSide === SystemDebateSide.CON ? SystemDebateSide.CON : SystemDebateSide.PRO
    );
    const secs = prefill.turnTimeLimitSeconds;
    setTimeLimit(secs && secs >= 60 && secs <= 360 ? secs : 180);
    setIsRematchMode(true);
    setShowCreateModal(true);
  }, []);

  // Support navigating here from a Cancelled DebateRoom with rematch prefill state
  useEffect(() => {
    const state = location.state as { rematch?: RematchPrefillState } | null;
    if (state?.rematch) {
      openRematchModal(state.rematch);
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location.pathname, location.search, location.state, navigate, openRematchModal]);

  // History tab: strictly non-Competition Human-vs-Human 1v1 matches (excludes 2v2, AI Practice, Competition)
  const history1v1 = useMemo(() => filterP2pHistoryByMode(historyList, "1v1"), [historyList]);

  const handleCreateChallenge = async () => {
    if (isSubmittingChallenge) return;
    // The public ID: exactly 5 letters or digits (never the numeric userId)
    if (!isUserCode(targetUserCode)) {
      setTargetError(USER_CODE_FORMAT_ERROR);
      return;
    }
    if (!selectedChallengeTopic) {
      setFeedbackMsg({ text: "Vui lòng chọn một chủ đề tranh biện từ danh sách.", type: "error" });
      return;
    }
    setTargetError(null);

    setIsSubmittingChallenge(true);
    try {
      const payload: CreateChallengeRequest = {
        challengedUserCode: normalizeUserCode(targetUserCode),
        topicId: selectedChallengeTopic.topicId,
        topic: selectedChallengeTopic.topicText,
        challengerPreferredSide: challengerSide,
        turnTimeLimitSeconds: timeLimit,
      };

      const res = await debateApi.createChallenge(payload);
      if (res?.success) {
        setFeedbackMsg({ text: "Đã gửi lời mời thách đấu thành công!", type: "success" });
        setShowCreateModal(false);
        setSelectedChallengeTopic(null);
        setTargetUserCode("");
        setActiveTab("sent");
        fetchAllData();
      } else if (isUserNotFound(res?.message)) {
        setTargetError(res?.message || USER_CODE_NOT_FOUND);
      } else {
        setFeedbackMsg({ text: res?.message || "Không thể tạo lời mời thách đấu.", type: "error" });
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      // "Không tìm thấy người dùng có ID này.": under the input, where the ID was typed
      if (isUserNotFound(e.message)) setTargetError(e.message || USER_CODE_NOT_FOUND);
      else setFeedbackMsg({ text: e.message || "Lỗi khi gửi lời mời thách đấu.", type: "error" });
    } finally {
      setIsSubmittingChallenge(false);
    }
  };

  const handleCreateP2pRoom = async () => {
    if (!selectedP2pTopic || !selectedP2pTopic.topicId) {
      setFeedbackMsg({ text: "Vui lòng chọn một chủ đề tranh biện hợp lệ từ danh sách.", type: "error" });
      return;
    }
    if (!p2pVisibility) {
      setFeedbackMsg({ text: "Vui lòng chọn chế độ phòng Công khai (Public) hoặc Riêng tư (Private).", type: "error" });
      return;
    }

    setIsSubmittingP2p(true);
    try {
      const payload: CreateP2pSessionRequest = {
        topicId: selectedP2pTopic.topicId,
        title: p2pTitle.trim() || selectedP2pTopic.title,
        topic: selectedP2pTopic.topicText,
        userSide: p2pSide,
        turnTimeLimitSeconds: p2pTimeLimit,
        isPublic: p2pVisibility === "public",
      };

      const res = await debateApi.createP2pSession(payload);
      if (res?.success && res.data?.sessionId) {
        setFeedbackMsg({ text: `Đã tạo phòng P2P #${res.data.sessionId}! Đang vào phòng...`, type: "success" });
        setShowCreateP2pModal(false);
        setP2pTitle("");
        setSelectedP2pTopic(null);
        navigate(`/debater/debate/${res.data.sessionId}?mode=1v1`);
      } else {
        const passes = getInsufficientPasses(res);
        if (passes) {
          setShowCreateP2pModal(false);
          setOutOfPasses(passes);
        } else {
          setFeedbackMsg({ text: res?.message || "Không thể tạo phòng tranh biện P2P.", type: "error" });
        }
      }
    } catch (err: unknown) {
      const passes = getInsufficientPasses(err);
      if (passes) {
        setShowCreateP2pModal(false);
        setOutOfPasses(passes);
      } else {
        const e = err as { message?: string };
        setFeedbackMsg({ text: e.message || "Lỗi khi tạo phòng tranh biện P2P.", type: "error" });
      }
    } finally {
      setIsSubmittingP2p(false);
    }
  };

  const handleJoinP2pRoom = async () => {
    const cleanedCode = joinSessionId.trim().replace(/^#/, "").toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(cleanedCode) && !/^\d+$/.test(cleanedCode)) {
      setFeedbackMsg({ text: "Vui lòng nhập mã phòng hợp lệ (6 ký tự chữ hoặc số).", type: "error" });
      return;
    }

    setIsSubmittingJoin(true);
    try {
      const res = await debateApi.joinP2pSessionByCode(cleanedCode);
      if (res?.success && res.data?.sessionId) {
        setFeedbackMsg({ text: `Đã tham gia phòng ${res.data.roomCode || `#${res.data.sessionId}`}! Đang chuyển hướng...`, type: "success" });
        setShowJoinP2pModal(false);
        setJoinSessionId("");
        navigate(`/debater/debate/${res.data.sessionId}?mode=1v1`);
      } else {
        const passes = getInsufficientPasses(res);
        if (passes) {
          setShowJoinP2pModal(false);
          setOutOfPasses(passes);
        } else {
          setFeedbackMsg({
            text:
              res?.message ||
              "Không thể tham gia phòng này (có thể phòng đã đủ người hoặc không tồn tại).",
            type: "error",
          });
        }
      }
    } catch (err: unknown) {
      const passes = getInsufficientPasses(err);
      if (passes) {
        setShowJoinP2pModal(false);
        setOutOfPasses(passes);
      } else {
        const e = err as { message?: string };
        setFeedbackMsg({ text: e.message || "Lỗi khi tham gia phòng P2P.", type: "error" });
      }
    } finally {
      setIsSubmittingJoin(false);
    }
  };

  const handleAcceptChallenge = async (challengeId: number) => {
    setActionLoadingId(challengeId);
    try {
      const res = await debateApi.acceptChallenge(challengeId);
      if (res?.success) {
        setFeedbackMsg({ text: "Đã chấp nhận thách đấu! Chuyển tới phiên tranh biện...", type: "success" });
        if (res.data?.debateSessionId) {
          navigate(`/debater/debate/${res.data.debateSessionId}?mode=1v1`);
        } else {
          fetchAllData();
        }
      } else {
        const passes = getInsufficientPasses(res);
        if (passes) {
          setOutOfPasses(passes);
        } else {
          setFeedbackMsg({ text: res?.message || "Không thể chấp nhận thách đấu.", type: "error" });
        }
      }
    } catch (err: unknown) {
      const passes = getInsufficientPasses(err);
      if (passes) {
        setOutOfPasses(passes);
      } else {
        const e = err as { message?: string };
        setFeedbackMsg({ text: e.message || "Lỗi khi chấp nhận thách đấu.", type: "error" });
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectChallenge = async (challengeId: number) => {
    setActionLoadingId(challengeId);
    try {
      const res = await debateApi.rejectChallenge(challengeId);
      if (res?.success) {
        setFeedbackMsg({ text: "Đã từ chối lời mời thách đấu.", type: "success" });
        fetchAllData();
      } else {
        setFeedbackMsg({ text: res?.message || "Không thể từ chối thách đấu.", type: "error" });
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setFeedbackMsg({ text: e.message || "Lỗi khi từ chối thách đấu.", type: "error" });
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCancelChallenge = async (challengeId: number) => {
    setActionLoadingId(challengeId);
    try {
      const res = await debateApi.cancelChallenge(challengeId);
      if (res?.success) {
        setFeedbackMsg({ text: "Đã hủy lời mời thách đấu thành công.", type: "success" });
        fetchAllData();
      } else {
        setFeedbackMsg({ text: res?.message || "Không thể hủy lời mời.", type: "error" });
      }
    } catch (err: unknown) {
      const e = err as { message?: string };
      setFeedbackMsg({ text: e.message || "Lỗi khi hủy lời mời.", type: "error" });
    } finally {
      setActionLoadingId(null);
    }
  };

  const getChallengeStatusBadge = (challenge: ChallengeResponse) => {
    const base = "rounded-full px-2.5 py-0.5 text-(length:--text-caption) font-medium";
    const { effectiveStatus } = resolveChallengeLifecycle(challenge);
    switch (effectiveStatus) {
      case "Pending":
        return <span className={`${base} bg-ap-warning/15 text-label`}>Chờ chấp nhận</span>;
      case "Waiting":
        return <span className={`${base} bg-accent-soft text-accent`}>Chờ người chơi</span>;
      case "InProgress":
        return <span className={`${base} bg-accent-soft text-accent`}>Đang tranh biện</span>;
      case "Accepted":
        return <span className={`${base} bg-accent-soft text-accent`}>Đã chấp nhận</span>;
      case "Completed":
        return <span className={`${base} bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300`}>Đã kết thúc</span>;
      case "Rejected":
        return <span className={`${base} bg-ap-danger/10 text-label`}>Đã từ chối</span>;
      case "Cancelled":
        return <span className={`${base} bg-canvas-secondary text-label-secondary`}>Đã hủy</span>;
      case "Expired":
        return <span className={`${base} bg-canvas-secondary text-label-tertiary`}>Hết hạn</span>;
      default:
        return <span className={`${base} bg-canvas-secondary text-label-secondary`}>Khác</span>;
    }
  };

  const activeReceivedCount = receivedChallenges.filter((c) => resolveChallengeLifecycle(c).isActive).length;
  const activeSentCount = sentChallenges.filter((c) => resolveChallengeLifecycle(c).isActive).length;

  const TABS = [
    { id: "received" as const, label: "Lời mời nhận được", count: activeReceivedCount, highlight: activeReceivedCount > 0 },
    { id: "sent" as const, label: "Thách đấu đã gửi", count: activeSentCount, highlight: false },
    { id: "find" as const, label: "Tạo thách đấu mới", count: null, highlight: false },
    { id: "history" as const, label: "Lịch sử đối kháng 1v1", count: history1v1.length, highlight: false },
  ];

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TABS.length - 1;
    if (next >= 0) {
      event.preventDefault();
      setActiveTab(TABS[next].id);
      document.getElementById(`d1v1-tab-${TABS[next].id}`)?.focus();
    }
  };

  const fieldClass =
    "h-12 w-full rounded-ap-md border border-transparent bg-canvas-secondary px-(--s-4) text-(length:--text-body) text-label placeholder:text-label-tertiary outline-none transition-[box-shadow,border-color] duration-(--t-fast) ease-ap focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25";
  const labelClass = "mb-(--s-2) block text-(length:--text-caption) font-medium text-label-secondary";
  const card = "rounded-ap-xl bg-elevated shadow-ap-sm";
  const emptyCard = `${card} space-y-(--s-3) px-(--s-6) py-(--s-8) text-center`;
  const emptyIcon = "mx-auto flex h-14 w-14 items-center justify-center rounded-ap-lg bg-canvas-secondary text-label-tertiary";
  const quietButton =
    "inline-flex h-10 cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium shadow-[inset_0_0_0_1px_var(--separator)] transition-colors duration-(--t-fast) hover:bg-canvas-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60";
  const sideLabel = (side: number | undefined) => (side === 1 ? "Ủng hộ (PRO)" : "Phản đối (CON)");
  const formatWhen = (iso: string) =>
    new Date(iso).toLocaleDateString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

  const renderChallengeCard = (challenge: ChallengeResponse, mode: "received" | "sent") => {
    const isActionLoading = actionLoadingId === challenge.challengeId;
    const lifecycle = resolveChallengeLifecycle(challenge);
    const isPending = lifecycle.effectiveStatus === "Pending";
    const person = mode === "received" ? challenge.challenger : challenge.challenged;
    const name =
      mode === "received"
        ? person?.fullName || "Người dùng"
        : `Gửi tới: ${challenge.challenged?.fullName || "người được thách đấu"}`;
    const initial = (person?.fullName || "?").trim().charAt(0).toUpperCase() || "?";

    const preferredSideForRematch =
      mode === "sent"
        ? challenge.challengerPreferredSide
        : challenge.challengerPreferredSide === SystemDebateSide.PRO
          ? SystemDebateSide.CON
          : SystemDebateSide.PRO;

    return (
      <article
        key={challenge.challengeId}
        data-testid={`challenge-card-${challenge.challengeId}`}
        className={`${card} flex flex-col gap-(--s-4) p-(--s-6) transition-shadow duration-(--t-base) hover:shadow-ap-md sm:flex-row sm:items-center sm:justify-between`}
      >
        <div className="flex min-w-0 flex-1 gap-(--s-4)">
          <div
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-(--accent) to-(--accent-2) text-(length:--text-callout) font-semibold text-accent-contrast"
          >
            {initial}
          </div>
          <div className="min-w-0 flex-1 space-y-(--s-2)">
            <div className="flex flex-wrap items-center gap-(--s-2)">
              <span className="min-w-0 max-w-full truncate text-(length:--text-callout) font-semibold" title={name}>
                {name}
              </span>
              <UserCodeTag code={person?.userCode} copyable className="shrink-0 text-(length:--text-caption) text-label-secondary" />
              {person?.email && (
                <span
                  title={person.email}
                  className="min-w-0 max-w-[220px] truncate text-(length:--text-caption) text-label-tertiary"
                >
                  ({person.email})
                </span>
              )}
              {getChallengeStatusBadge(challenge)}
            </div>
            <p className="min-w-0 break-words text-(length:--text-callout) leading-(--leading-body)">&ldquo;{challenge.topic}&rdquo;</p>
            <div className="flex flex-wrap items-center gap-x-(--s-4) gap-y-1 text-(length:--text-caption) text-label-secondary">
              <span>
                {mode === "received" ? "Phe đối thủ:" : "Phe của bạn:"}{" "}
                <strong className="font-medium text-label">{sideLabel(challenge.challengerPreferredSide)}</strong>
              </span>
              <span>
                {mode === "received" ? "Thời gian lượt:" : "Giới hạn lượt:"}{" "}
                <strong className="font-medium text-label">{challenge.turnTimeLimitSeconds}s</strong>
              </span>
              <span>
                {mode === "received" ? "Gửi lúc:" : "Thời gian:"} {formatWhen(challenge.createdAt)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-(--s-2) self-end sm:self-auto">
          {isPending && mode === "received" ? (
            <>
              <Button variant="secondary" size="sm" disabled={isActionLoading} onClick={() => handleRejectChallenge(challenge.challengeId)} className="text-xs">
                Từ chối
              </Button>
              <Button variant="primary" size="sm" disabled={isActionLoading} onClick={() => handleAcceptChallenge(challenge.challengeId)} className="text-xs">
                {isActionLoading ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                Chấp nhận
              </Button>
            </>
          ) : isPending && mode === "sent" ? (
            <button
              type="button"
              disabled={isActionLoading}
              onClick={() => handleCancelChallenge(challenge.challengeId)}
              className={`${quietButton} text-ap-danger`}
            >
              {isActionLoading ? "Đang hủy..." : "Hủy lời mời"}
            </button>
          ) : lifecycle.canEnterRoom && challenge.debateSessionId ? (
            <Button
              variant="primary"
              size="sm"
              data-testid={`challenge-enter-room-${challenge.challengeId}`}
              onClick={() => navigate(`/debater/debate/${challenge.debateSessionId}?mode=1v1`)}
              className="text-xs"
            >
              {lifecycle.effectiveStatus === "InProgress" ? "Vào lại phòng" : "Vào phòng đấu"} <ArrowRight size={13} />
            </Button>
          ) : lifecycle.canViewResult && challenge.debateSessionId ? (
            <Button
              variant="secondary"
              size="sm"
              data-testid={`challenge-view-result-${challenge.challengeId}`}
              onClick={() => navigate(`/debater/debate/${challenge.debateSessionId}/result`)}
              className="text-xs"
            >
              Xem kết quả
            </Button>
          ) : lifecycle.canRematch ? (
            <Button
              variant="secondary"
              size="sm"
              data-testid={`challenge-rematch-${challenge.challengeId}`}
              onClick={() =>
                openRematchModal({
                  opponentUserCode: person?.userCode,
                  topicId: challenge.topicId,
                  topicTitle: challenge.topic,
                  preferredSide: preferredSideForRematch,
                  turnTimeLimitSeconds: challenge.turnTimeLimitSeconds,
                })
              }
              className="text-xs"
            >
              <Swords size={13} />
              Thách đấu lại
            </Button>
          ) : null}
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-7) pb-(--s-8) animate-fade-in motion-reduce:animate-none">
      {/* Illustrated 1vs1 Arena Banner */}
      <IllustratedPageBanner
        theme="dark"
        backgroundImage={debate1v1Bg}
        backgroundAlt="Minh họa 3D hai người tranh biện đối đầu 1vs1"
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-cyan-200 backdrop-blur">
            Miễn phí tham gia • P2P 1vs1
          </span>
        }
        title="Tranh biện 1vs1"
        description="Thử thách khả năng lập luận, đối đầu trực tiếp và nâng cao kỹ năng phản biện."
        primaryAction={
          <button
            type="button"
            data-testid="open-create-p2p-1v1-modal-btn"
            onClick={() => setShowCreateP2pModal(true)}
            className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-xs sm:text-sm font-semibold text-[#172554] shadow-md transition hover:bg-cyan-50"
          >
            <Swords size={17} aria-hidden="true" />
            <span>Tạo phòng P2P</span>
          </button>
        }
        secondaryAction={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowJoinP2pModal(true)}
              className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 text-xs sm:text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
            >
              <Inbox size={15} aria-hidden="true" />
              <span>Nhập mã vào phòng</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRematchMode(false);
                setShowCreateModal(true);
              }}
              className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 text-xs sm:text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
            >
              <Plus size={15} aria-hidden="true" />
              <span>Thách đấu User</span>
            </button>
          </div>
        }
        foregroundIllustration={<AdppMascot mood="welcome" size="xs" />}
      />

      <section className="space-y-(--s-5)">
        <div className="flex flex-wrap items-center justify-end gap-x-(--s-5) gap-y-(--s-2)">
          <button
            type="button"
            onClick={() => void fetchAllData()}
            disabled={loading}
            aria-label="Làm mới"
            title="Làm mới"
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-colors hover:bg-canvas-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 disabled:opacity-60"
          >
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Notification banner */}
      {feedbackMsg && (
        <div
          role={feedbackMsg.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-(--s-3) rounded-ap-md p-(--s-3) text-(length:--text-callout) ${feedbackMsg.type === "success" ? "bg-accent-soft text-label" : "bg-ap-danger/10 text-label"
            }`}
        >
          <div className="flex items-center gap-(--s-3)">
            {feedbackMsg.type === "success" ? (
              <Check size={18} className="shrink-0 text-accent" aria-hidden="true" />
            ) : (
              <AlertCircle size={18} className="shrink-0 text-ap-danger" aria-hidden="true" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            aria-label="Đóng thông báo"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-label-secondary hover:text-label focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Active Debate Recovery Banner */}
      {activeDebateSession && (
        <div
          data-testid="active-debate-recovery-banner"
          className="flex flex-col gap-(--s-3) rounded-ap-lg bg-accent-soft p-(--s-4) sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 space-y-0.5">
            <p className="text-(length:--text-callout) font-semibold text-accent">Bạn đang có một trận tranh biện đang diễn ra</p>
            <p className="truncate text-(length:--text-callout) text-label-secondary">&ldquo;{activeDebateSession.topicTitle}&rdquo;</p>
          </div>
          <button
            type="button"
            data-testid="resume-active-debate-btn"
            onClick={() => navigate(activeDebateSession.url)}
            className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-5) text-(length:--text-callout) font-medium text-accent-contrast transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
          >
            <span>Tiếp tục trận tranh biện</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div role="tablist" aria-label="Các mục tranh biện 1 vs 1" className="inline-flex max-w-full gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1">
        {TABS.map((tab, index) => (
          <button
            key={tab.id}
            id={`d1v1-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`d1v1-panel-${tab.id}`}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={(e) => onTabKeyDown(e, index)}
            className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-(--s-2) rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${activeTab === tab.id ? "bg-elevated text-label shadow-ap-sm" : "text-label-secondary hover:text-label"
              }`}
          >
            <span>{tab.label}</span>
            {tab.count !== null && tab.count > 0 && (
              <span
                className={`rounded-full px-2 text-(length:--text-caption) ${tab.highlight ? "bg-accent text-accent-contrast" : "bg-accent-soft text-accent"
                  }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── Tab 1: Lời mời nhận được ── */}
      {activeTab === "received" && (
        <div id="d1v1-panel-received" role="tabpanel" aria-labelledby="d1v1-tab-received" className="space-y-(--s-4)">
          {loading ? (
            <div role="status" className={emptyCard}>
              <Loader2 size={28} className="mx-auto animate-spin text-accent" aria-hidden="true" />
              <p className="text-(length:--text-callout) font-medium">Đang tải lời mời thách đấu...</p>
            </div>
          ) : receivedChallenges.length === 0 ? (
            <div className={emptyCard}>
              <div className={emptyIcon}>
                <Inbox size={26} aria-hidden="true" />
              </div>
              <p className="text-(length:--text-callout) font-semibold">Hiện chưa có lời mời thách đấu nào gửi tới bạn.</p>
              <p className="text-(length:--text-callout) text-label-secondary">Bạn có thể chủ động tạo lời thách đấu gửi tới người học khác!</p>
            </div>
          ) : (
            <div className="grid gap-(--s-3)">{receivedChallenges.map((c) => renderChallengeCard(c, "received"))}</div>
          )}
        </div>
      )}

      {/* ── Tab 2: Thách đấu đã gửi ── */}
      {activeTab === "sent" && (
        <div id="d1v1-panel-sent" role="tabpanel" aria-labelledby="d1v1-tab-sent" className="space-y-(--s-4)">
          {loading ? (
            <div role="status" className={emptyCard}>
              <Loader2 size={28} className="mx-auto animate-spin text-accent" aria-hidden="true" />
              <p className="text-(length:--text-callout) font-medium">Đang tải thách đấu đã gửi...</p>
            </div>
          ) : sentChallenges.length === 0 ? (
            <div className={emptyCard}>
              <div className={emptyIcon}>
                <Send size={26} aria-hidden="true" />
              </div>
              <p className="text-(length:--text-callout) font-semibold">Bạn chưa gửi lời mời thách đấu nào.</p>
              <Button variant="primary" size="sm" onClick={() => setShowCreateModal(true)} className="mt-2">
                Tạo lời thách đấu ngay
              </Button>
            </div>
          ) : (
            <div className="grid gap-(--s-3)">{sentChallenges.map((c) => renderChallengeCard(c, "sent"))}</div>
          )}
        </div>
      )}

      {/* ── Tab 3: Tạo thách đấu mới ── */}
      {activeTab === "find" && (
        <div id="d1v1-panel-find" role="tabpanel" aria-labelledby="d1v1-tab-find" className={`${card} mx-auto max-w-2xl space-y-(--s-5) p-(--s-6) sm:p-(--s-7)`}>
          <div>
            <h2 className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">Thiết lập lời mời thách đấu 1 vs 1</h2>
            <p className="mt-(--s-1) text-(length:--text-callout) text-label-secondary">
              Nhập ID 5 ký tự của người bạn muốn thách đấu (xem ở trang Hồ sơ của họ) và chọn chủ đề.
            </p>
          </div>

          <div className="space-y-(--s-4)">
            <div>
              <label htmlFor="d1v1-target" className={labelClass}>
                ID người dùng (5 ký tự)<span className="sr-only"> (bắt buộc)</span>
              </label>
              <input
                id="d1v1-target"
                type="text"
                inputMode="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={5}
                placeholder="Ví dụ: 47TH5"
                value={targetUserCode}
                onChange={(e) => changeTarget(e.target.value)}
                aria-invalid={targetError ? true : undefined}
                aria-describedby={targetError ? "d1v1-target-error" : undefined}
                className={`${fieldClass} font-mono uppercase tracking-wide placeholder:font-sans placeholder:normal-case placeholder:tracking-normal ${targetError ? "ring-2 ring-ap-danger/50" : ""
                  }`}
              />
              {targetError && (
                <p id="d1v1-target-error" role="alert" data-testid="challenge-target-error" className="mt-(--s-1) text-(length:--text-caption) text-ap-danger">
                  {targetError}
                </p>
              )}
            </div>

            <TopicSelectCombobox
              selectedTopicId={selectedChallengeTopic?.topicId ?? null}
              onSelect={setSelectedChallengeTopic}
              label="Chủ đề tranh biện"
              placeholder="Chọn chủ đề tranh biện từ danh sách..."
              required
            />

            <div className="grid grid-cols-1 gap-(--s-3) sm:grid-cols-2">
              <div>
                <label htmlFor="d1v1-side" className={labelClass}>Phe của bạn</label>
                <select id="d1v1-side" value={challengerSide} onChange={(e) => setChallengerSide(Number(e.target.value))} className={fieldClass}>
                  <option value={SystemDebateSide.PRO}>Ủng hộ (PRO)</option>
                  <option value={SystemDebateSide.CON}>Phản đối (CON)</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Thời gian mỗi lượt</label>
                <select
                  value={timeLimit}
                  onChange={(e) => setTimeLimit(Number(e.target.value))}
                  className={fieldClass}
                >
                  <option value={180}>180 giây (3 phút — Tiêu chuẩn)</option>
                  <option value={240}>240 giây (4 phút)</option>
                  <option value={300}>300 giây (5 phút)</option>
                </select>
              </div>
            </div>

            <Button
              variant="primary"
              size="md"
              disabled={isSubmittingChallenge || !targetUserCode || !selectedChallengeTopic}
              onClick={handleCreateChallenge}
              className="mt-2 w-full"
            >
              {isSubmittingChallenge ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              <span>Gửi lời mời thách đấu</span>
            </Button>
          </div>
        </div>
      )}

      {/* ── Tab 4: Lịch sử đối kháng 1v1 ── */}
      {activeTab === "history" && (
        <div id="d1v1-panel-history" role="tabpanel" aria-labelledby="d1v1-tab-history" className="space-y-(--s-4)">
          <P2pMatchHistoryTable
            mode="1v1"
            items={history1v1}
            loading={loading}
            onRematch1v1={(item) =>
              openRematchModal({
                opponentUserCode: item.opponentUserCode ?? null,
                topicId: item.topicId ?? null,
                topicTitle: item.title || item.topic,
                preferredSide:
                  item.userSide === 2 || String(item.userSide).toUpperCase() === "CON"
                    ? SystemDebateSide.CON
                    : SystemDebateSide.PRO,
                turnTimeLimitSeconds: item.roundDurationSeconds ?? 180,
              })
            }
          />
        </div>
      )}

      {/* Modal Quick Create Challenge / Rematch */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setIsRematchMode(false);
        }}
        title={isRematchMode ? "Thách đấu lại 1 vs 1" : "Gửi thách đấu 1 vs 1"}
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setShowCreateModal(false);
                setIsRematchMode(false);
              }}
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              data-testid="submit-challenge-btn"
              disabled={isSubmittingChallenge || !targetUserCode || !selectedChallengeTopic}
              onClick={handleCreateChallenge}
            >
              {isSubmittingChallenge ? "Đang gửi..." : "Gửi lời mời"}
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <Input
            label="ID người dùng (5 ký tự)"
            name="targetUserCode"
            type="text"
            autoComplete="off"
            maxLength={5}
            placeholder="Ví dụ: 47TH5"
            value={targetUserCode}
            onChange={(e) => changeTarget(e.target.value)}
            error={targetError ?? undefined}
            required
          />
          <TopicSelectCombobox
            selectedTopicId={selectedChallengeTopic?.topicId ?? null}
            onSelect={setSelectedChallengeTopic}
            label="Chủ đề tranh biện"
            placeholder="Chọn chủ đề từ ngân hàng đề..."
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Phe của bạn</label>
              <select
                value={challengerSide}
                onChange={(e) => setChallengerSide(Number(e.target.value))}
                className={fieldClass}
              >
                <option value={SystemDebateSide.PRO}>Ủng hộ (PRO)</option>
                <option value={SystemDebateSide.CON}>Phản đối (CON)</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Thời gian mỗi lượt</label>
              <select
                value={timeLimit}
                onChange={(e) => setTimeLimit(Number(e.target.value))}
                className={fieldClass}
              >
                <option value={120}>120 giây (2 phút)</option>
                <option value={180}>180 giây (3 phút — Tiêu chuẩn)</option>
                <option value={240}>240 giây (4 phút)</option>
                <option value={300}>300 giây (5 phút)</option>
              </select>
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal 1: Tạo phòng P2P 1 vs 1 (Clean & Compact with Real Topics API Selection) */}
      <Modal
        isOpen={showCreateP2pModal}
        onClose={() => setShowCreateP2pModal(false)}
        title="Khởi tạo phòng P2P (1 vs 1)"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowCreateP2pModal(false)}>
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              data-testid="submit-create-p2p-1v1-btn"
              disabled={isSubmittingP2p || !selectedP2pTopic || p2pVisibility === null}
              onClick={handleCreateP2pRoom}
            >
              {isSubmittingP2p ? <Loader2 size={15} className="animate-spin" /> : <Swords size={15} />}
              <span>Tạo phòng ngay</span>
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div className="rounded-ap-md bg-accent-soft p-(--s-3) text-(length:--text-callout) leading-(--leading-body) text-label">
            Phòng đấu 1v1 khởi tạo ở trạng thái <strong>Chờ đối thủ</strong>. Sau khi tạo, chia sẻ Mã phòng cho đối phương và bấm bắt đầu khi đủ 2 người.
          </div>

          <TopicSelectCombobox
            selectedTopicId={selectedP2pTopic?.topicId ?? null}
            onSelect={setSelectedP2pTopic}
            label="Chủ đề / Kiến nghị tranh biện"
            placeholder="Chọn chủ đề từ ngân hàng đề..."
            required
          />

          <Input
            label="Tiêu đề phòng (Tùy chọn)"
            name="p2pTitle"
            placeholder="Mặc định lấy theo tiêu đề chủ đề đã chọn..."
            value={p2pTitle}
            onChange={(e) => setP2pTitle(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>
                Phe bạn chọn (Chủ phòng)
              </label>
              <select
                value={p2pSide}
                onChange={(e) => setP2pSide(Number(e.target.value))}
                className={fieldClass}
              >
                <option value={SystemDebateSide.PRO}>Ủng hộ</option>
                <option value={SystemDebateSide.CON}>Phản đối</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>
                Thời gian mỗi lượt
              </label>
              <select
                value={p2pTimeLimit}
                onChange={(e) => setP2pTimeLimit(Number(e.target.value))}
                className={fieldClass}
              >
                <option value={180}>180 giây (3 phút — Tiêu chuẩn)</option>
                <option value={240}>240 giây (4 phút)</option>
                <option value={300}>300 giây (5 phút)</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className={labelClass}>
              Chế độ phòng <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setP2pVisibility("public")}
                className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${p2pVisibility === "public"
                    ? "border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20"
                    : "border-slate-200 dark:border-slate-700 hover:border-slate-300"
                  }`}
              >
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Công khai</p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Hiển thị trong Danh sách các trận đấu, ai cũng có thể vào không cần mã.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setP2pVisibility("private")}
                className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${p2pVisibility === "private"
                    ? "border-[#0B5ED7] bg-blue-50/80 dark:bg-blue-950/40 ring-2 ring-[#0B5ED7]/20"
                    : "border-slate-200 dark:border-slate-700 hover:border-slate-300"
                  }`}
              >
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Riêng tư</p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Không hiện công khai, chỉ vào được bằng Mã phòng.
                </p>
              </button>
            </div>
            {p2pVisibility === null && (
              <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                Vui lòng chọn Công khai hoặc Riêng tư trước khi tạo phòng.
              </p>
            )}
          </div>
        </div>
      </Modal>

      {/* Modal 2: Tham gia phòng P2P bằng ID */}
      <Modal
        isOpen={showJoinP2pModal}
        onClose={() => setShowJoinP2pModal(false)}
        title="Tham gia phòng P2P bằng Mã phòng"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowJoinP2pModal(false)}>
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={isSubmittingJoin || !joinSessionId.trim()}
              onClick={handleJoinP2pRoom}
            >
              {isSubmittingJoin ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <ArrowRight size={16} />
              )}
              <span>Tham gia ngay</span>
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-(length:--text-callout) leading-(--leading-body) text-label-secondary">
            Nhập mã ID phòng tranh biện (do người tạo phòng cung cấp). Hệ thống sẽ tự động xếp bạn vào phe đối diện với chủ phòng.
          </p>
          <Input
            label="Mã phòng (6 ký tự chữ hoặc số) *"
            name="joinSessionId"
            type="text"
            maxLength={6}
            placeholder="Ví dụ: A7K9P2"
            value={joinSessionId}
            onChange={(e) => setJoinSessionId(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())}
            required
            autoFocus
          />
        </div>
      </Modal>

      <OutOfPassesDialog
        open={outOfPasses !== null}
        currentPasses={outOfPasses?.currentPasses ?? null}
        onClose={() => setOutOfPasses(null)}
      />
    </div>
  );
};

export default Debate1v1;
