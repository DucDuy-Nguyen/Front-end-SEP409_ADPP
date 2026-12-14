import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Shield,
  Flame,
  Swords,
  CheckCircle2,
  ArrowDown,
  ArrowRight,
  Layers,
  Loader2,
  Inbox,
  AlertCircle,
  Check,
  X,
  RefreshCw,
  Users,
} from "lucide-react";
import { useAuth } from "../../../hooks/useAuth";
import Modal from "../../../components/common/Modal";
import Input from "../../../components/common/Input";
import Button from "../../../components/common/Button";
import TopicSelectCombobox, { SelectedTopicOption } from "../../../components/topic/TopicSelectCombobox";
import P2pMatchHistoryTable from "../../../components/debate/history/P2pMatchHistoryTable";
import OutOfPassesDialog from "../../../components/debate/OutOfPassesDialog";
import { getInsufficientPasses, type InsufficientPassesInfo } from "../../../utils/debatePasses";
import { debateApi } from "../../../api";
import { creditHub } from "../../../services/creditHub";
import { debateHubService } from "../../../services/debateHub";
import { SystemDebateSide, type DebateHistoryItemDto } from "../../../types";
import {
  filterP2pHistoryByMode,
  isActiveP2pSession,
  resolveHistoryStatusMeta,
} from "../../../utils/p2pHistoryFilter";
import { IllustratedPageBanner, AdppMascot } from "../../../components/common";
import debate2v2Bg from "../../../assets/images/banners/debate-2v2-bg.webp";

type SlotRole = "PRO1" | "PRO2" | "CON1" | "CON2";

interface TeamSlotConfig {
  id: SlotRole;
  side: "PRO" | "CON";
  placeholderCode: "P1" | "P2";
  emptyName: string;
  roleLabel: string;
  task: string;
}

const PRO_SLOTS: TeamSlotConfig[] = [
  {
    id: "PRO1",
    side: "PRO",
    placeholderCode: "P1",
    emptyName: "Thành viên PRO 1",
    roleLabel: "PRO 1 · Người mở đầu (First Speaker)",
    task: "Nhiệm vụ: Trình bày định nghĩa kiến nghị & đưa ra 2 luận điểm trọng tâm ban đầu.",
  },
  {
    id: "PRO2",
    side: "PRO",
    placeholderCode: "P2",
    emptyName: "Thành viên PRO 2",
    roleLabel: "PRO 2 · Người phản biện & Củng cố",
    task: "Nhiệm vụ: Trực tiếp phản bác luận điểm của CON 1 và củng cố toàn diện case PRO.",
  },
];

const CON_SLOTS: TeamSlotConfig[] = [
  {
    id: "CON1",
    side: "CON",
    placeholderCode: "P1",
    emptyName: "Thành viên Phản đối 1",
    roleLabel: "Phản đối 1 · Người mở đầu & Bác bỏ",
    task: "Nhiệm vụ: Phản bác định nghĩa của phe Ủng hộ và đưa ra hệ thống luận điểm đối lập.",
  },
  {
    id: "CON2",
    side: "CON",
    placeholderCode: "P2",
    emptyName: "Thành viên Phản đối 2",
    roleLabel: "Phản đối 2 · Người phản biện & Kết luận",
    task: "Nhiệm vụ: Củng cố lập trường bên Phản đối và chốt lại luận cứ then chốt.",
  },
];

const Debate2v2Lobby: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<"create" | "active" | "history">("create");
  const [selectedTopic, setSelectedTopic] = useState<SelectedTopicOption | null>(null);
  const [isUserReady, setIsUserReady] = useState<boolean>(true);
  const [selectedUserRole, setSelectedUserRole] = useState<SlotRole>("PRO1");
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [roomTitle, setRoomTitle] = useState<string>("");
  const [timeLimit, setTimeLimit] = useState<number>(180);
  const [roomVisibility, setRoomVisibility] = useState<"public" | "private" | null>(null);
  const createSubmitRef = useRef<HTMLButtonElement | null>(null);
  const [isSubmitVisible, setIsSubmitVisible] = useState<boolean>(false);

  const isCreateFormReady = Boolean(selectedTopic && roomVisibility !== null);

  useEffect(() => {
    if (activeTab !== "create" || !isCreateFormReady) {
      setIsSubmitVisible(false);
      return;
    }
    const el = createSubmitRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setIsSubmitVisible(false);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsSubmitVisible(entry.isIntersecting);
      },
      { threshold: 0.4 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeTab, isCreateFormReady]);

  const scrollToCreateButton = () => {
    createSubmitRef.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    createSubmitRef.current?.focus?.({ preventScroll: true });
  };

  // 2v2 History & Active Rooms State
  const [historyList, setHistoryList] = useState<DebateHistoryItemDto[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  const fetch2v2History = useCallback(async (opts?: { silent?: boolean }) => {
    if (typeof debateApi.getUserHistory !== "function") return;
    if (!opts?.silent) setHistoryLoading(true);
    try {
      const res = await debateApi.getUserHistory();
      if (res?.success && Array.isArray(res.data)) {
        setHistoryList(res.data);
      }
    } catch {
      // Non-blocking
    } finally {
      if (!opts?.silent) setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetch2v2History();
  }, [fetch2v2History]);

  // Real-time SignalR refresh when rooms change / cancel / complete or on reconnect
  useEffect(() => {
    void creditHub.connect();
    const unsubReconnect = creditHub.onReconnect(() => {
      void fetch2v2History({ silent: true });
    });
    void debateHubService.connectPublicRoomsLobby(() => {
      void fetch2v2History({ silent: true });
    });
    return () => {
      unsubReconnect();
      debateHubService.disconnectPublicRoomsLobby();
    };
  }, [fetch2v2History]);

  // Strictly non-Competition P2P 2v2 matches (never includes 1v1, AI Debate, or Competition)
  const history2v2 = useMemo(() => filterP2pHistoryByMode(historyList, "2v2"), [historyList]);
  const active2v2Rooms = useMemo(() => history2v2.filter(isActiveP2pSession), [history2v2]);

  const handleRecreate2v2 = useCallback((item: DebateHistoryItemDto) => {
    if (item.topicId && (item.title || item.topic)) {
      const titleText = item.title || item.topic;
      setSelectedTopic({
        topicId: item.topicId,
        title: titleText,
        topicText: titleText,
      });
    }
    setRoomTitle(item.title ? item.title.replace(/^\[2v2\]\s*/i, "") : "");
    const isCon = item.userSide === 2 || String(item.userSide).toUpperCase() === "CON";
    setSelectedUserRole(isCon ? "CON1" : "PRO1");
    setTimeLimit(
      item.roundDurationSeconds && item.roundDurationSeconds >= 60 && item.roundDurationSeconds <= 360
        ? item.roundDurationSeconds
        : 180
    );
    setActiveTab("create");
    setFeedbackMsg({
      text: "Đã điền sẵn cấu hình từ trận cũ. Chọn chế độ phòng và bấm Tạo phòng 2vs2 ngay.",
      type: "success",
    });
  }, []);

  // API Call States
  const [isCreating2v2, setIsCreating2v2] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: "success" | "error" } | null>(null);

  // Join 2v2 Room Modal State
  const [showJoinModal, setShowJoinModal] = useState<boolean>(false);
  const [joinSessionId, setJoinSessionId] = useState<string>("");
  const [joinPreferredSide, setJoinPreferredSide] = useState<number | undefined>(undefined);
  const [isJoining, setIsJoining] = useState<boolean>(false);
  const [outOfPasses, setOutOfPasses] = useState<InsufficientPassesInfo | null>(null);

  const handleCreate2v2Session = async () => {
    if (!selectedTopic) {
      setFeedbackMsg({ text: "Vui lòng chọn một chủ đề tranh biện hợp lệ từ danh sách.", type: "error" });
      return;
    }
    if (!roomVisibility) {
      setFeedbackMsg({ text: "Vui lòng chọn chế độ phòng Công khai (Public) hoặc Riêng tư (Private).", type: "error" });
      return;
    }

    setIsCreating2v2(true);
    setFeedbackMsg(null);
    try {
      const userSide = selectedUserRole.startsWith("PRO") ? SystemDebateSide.PRO : SystemDebateSide.CON;
      const title = roomTitle.trim()
        ? (roomTitle.toLowerCase().includes("2v2") || roomTitle.toLowerCase().includes("2 vs 2")
            ? roomTitle.trim()
            : `[2v2] ${roomTitle.trim()}`)
        : `[2v2] ${selectedTopic.title.slice(0, 180)}`;

      const res = await debateApi.create2v2Session({
        topicId: selectedTopic.topicId,
        title,
        topic: selectedTopic.topicText,
        userSide,
        turnTimeLimitSeconds: timeLimit,
        isPublic: roomVisibility === "public",
      });

      if (res?.success && res.data?.sessionId) {
        setFeedbackMsg({ text: `Đã tạo phòng 2v2 #${res.data.sessionId}! Đang chuyển hướng...`, type: "success" });
        navigate(`/debater/debate/${res.data.sessionId}?mode=2v2`);
      } else {
        const passes = getInsufficientPasses(res);
        if (passes) {
          setOutOfPasses(passes);
        } else {
          setFeedbackMsg({ text: res?.message || "Không thể tạo phòng tranh biện 2 vs 2.", type: "error" });
        }
      }
    } catch (err: unknown) {
      const passes = getInsufficientPasses(err);
      if (passes) {
        setOutOfPasses(passes);
      } else {
        const e = err as { message?: string };
        setFeedbackMsg({ text: e.message || "Lỗi khi tạo phòng tranh biện 2 vs 2.", type: "error" });
      }
    } finally {
      setIsCreating2v2(false);
    }
  };

  const handleJoin2v2Session = async () => {
    const cleanedCode = joinSessionId.trim().replace(/^#/, "").toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(cleanedCode) && !/^\d+$/.test(cleanedCode)) {
      setFeedbackMsg({ text: "Vui lòng nhập mã phòng hợp lệ (6 ký tự chữ hoặc số).", type: "error" });
      return;
    }

    setIsJoining(true);
    try {
      const res = await debateApi.join2v2SessionByCode(cleanedCode, {
        preferredSide: joinPreferredSide,
      });

      if (res?.success && res.data?.sessionId) {
        setShowJoinModal(false);
        navigate(`/debater/debate/${res.data.sessionId}?mode=2v2`);
      } else {
        const passes = getInsufficientPasses(res);
        if (passes) {
          setShowJoinModal(false);
          setOutOfPasses(passes);
        } else {
          setFeedbackMsg({ text: res?.message || "Không thể tham gia phòng này (có thể đã đủ 4 người hoặc không tồn tại).", type: "error" });
        }
      }
    } catch (err: unknown) {
      const passes = getInsufficientPasses(err);
      if (passes) {
        setShowJoinModal(false);
        setOutOfPasses(passes);
      } else {
        const e = err as { message?: string };
        setFeedbackMsg({ text: e.message || "Lỗi khi tham gia phòng 2 vs 2.", type: "error" });
      }
    } finally {
      setIsJoining(false);
    }
  };

  const fieldClass =
    "h-12 w-full rounded-ap-md border border-transparent bg-canvas-secondary px-(--s-4) text-(length:--text-body) text-label placeholder:text-label-tertiary outline-none transition-[box-shadow,border-color] duration-(--t-fast) ease-ap focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/25";
  const labelClass = "mb-(--s-2) block text-(length:--text-caption) font-medium text-label-secondary";
  const surface = "rounded-ap-xl bg-elevated p-(--s-6) shadow-ap-sm";
  const textAction =
    "inline-flex min-h-11 cursor-pointer items-center gap-(--s-2) text-(length:--text-callout) font-medium text-accent hover:underline focus-visible:outline-none focus-visible:underline";
  const slotTag = "rounded-full bg-canvas-secondary px-(--s-3) py-1 text-(length:--text-caption) text-label-secondary";
  const roleButton = (active: boolean) =>
    `min-h-9 cursor-pointer rounded-full px-(--s-4) text-(length:--text-callout) font-medium transition-colors duration-(--t-fast) focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
      active ? "bg-accent text-accent-contrast" : "bg-canvas-secondary text-label-secondary hover:text-label"
    }`;

  /** Renders either the occupied current-user card or a clickable empty slot placeholder. */
  const renderSlotCard = (slot: TeamSlotConfig) => {
    const isOccupied = selectedUserRole === slot.id;
    const isPro = slot.side === "PRO";
    const displayName = user?.fullName?.trim() || "Người dùng";
    const initials = displayName.slice(0, 2).toUpperCase();
    const showAvatarImg = Boolean(user?.avatarUrl && user.avatarUrl !== failedAvatarUrl);

    if (isOccupied) {
      return (
        <div
          key={slot.id}
          data-testid={`slot-card-${slot.id}`}
          data-occupied="true"
          className={`space-y-(--s-3) rounded-ap-lg bg-elevated p-(--s-4) shadow-ap-sm ring-1 transition-all duration-200 ${
            isPro ? "ring-accent/30" : "ring-ap-danger/30"
          }`}
        >
          <div className="flex items-center justify-between gap-(--s-3)">
            <div className="flex min-w-0 items-center gap-(--s-3)">
              {showAvatarImg ? (
                <img
                  src={user!.avatarUrl}
                  alt={displayName}
                  onError={() => setFailedAvatarUrl(user!.avatarUrl ?? null)}
                  className="h-10 w-10 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-(length:--text-callout) font-semibold ${
                    isPro
                      ? "bg-gradient-to-br from-(--accent) to-(--accent-2) text-accent-contrast"
                      : "bg-ap-danger text-white"
                  }`}
                >
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <p className="flex items-center gap-(--s-2) text-(length:--text-callout) font-semibold">
                  <span className="truncate">{displayName}</span>
                  <span
                    className={`rounded-full px-2 text-(length:--text-caption) font-medium ${
                      isPro ? "bg-accent-soft text-accent" : "bg-ap-danger/15 text-ap-danger"
                    }`}
                  >
                    Bạn
                  </span>
                </p>
                <p className="text-(length:--text-caption) text-label-secondary">{slot.roleLabel}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsUserReady(!isUserReady)}
              aria-pressed={isUserReady}
              className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full px-(--s-4) text-(length:--text-caption) font-medium transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                isUserReady
                  ? "bg-accent text-accent-contrast"
                  : "bg-canvas-secondary text-label-secondary hover:text-label"
              }`}
            >
              {isUserReady ? <CheckCircle2 size={14} aria-hidden="true" /> : null}
              <span>{isUserReady ? "Đã sẵn sàng" : "Chưa sẵn sàng"}</span>
            </button>
          </div>
          <p className="text-(length:--text-caption) leading-(--leading-body) text-label-secondary">
            {slot.task}
          </p>
        </div>
      );
    }

    return (
      <div
        key={slot.id}
        role="button"
        tabIndex={0}
        data-testid={`slot-card-${slot.id}`}
        data-occupied="false"
        onClick={() => setSelectedUserRole(slot.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setSelectedUserRole(slot.id);
          }
        }}
        aria-label={`Chọn vị trí ${slot.id}`}
        className="cursor-pointer space-y-(--s-3) rounded-ap-lg bg-elevated/60 p-(--s-4) transition-all duration-200 hover:bg-elevated/90 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30"
      >
        <div className="flex items-center justify-between gap-(--s-3)">
          <div className="flex items-center gap-(--s-3)">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-canvas-secondary text-(length:--text-callout) font-medium text-label-tertiary">
              {slot.placeholderCode}
            </div>
            <div>
              <p className="text-(length:--text-callout) font-semibold">{slot.emptyName}</p>
              <p className="text-(length:--text-caption) text-label-secondary">{slot.roleLabel}</p>
            </div>
          </div>
          <span className={slotTag}>Chờ ghép đội</span>
        </div>
        <p className="text-(length:--text-caption) leading-(--leading-body) text-label-secondary">
          {slot.task}
        </p>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-(--s-7) pb-(--s-8) animate-fade-in motion-reduce:animate-none">
      {/* Feedback Banner */}
      {feedbackMsg && (
        <div
          role={feedbackMsg.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-(--s-3) rounded-ap-md p-(--s-3) text-(length:--text-callout) ${
            feedbackMsg.type === "success" ? "bg-accent-soft text-label" : "bg-ap-danger/10 text-label"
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

      {/* ─────────────  1. ILLUSTRATED HEADER BANNER  ───────────── */}
      <IllustratedPageBanner
        theme="dark"
        backgroundImage={debate2v2Bg}
        backgroundAlt="Minh họa 3D tranh biện đồng đội 2vs2"
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-cyan-200 backdrop-blur">
            Miễn phí tham gia • Chuẩn đồng đội WSDC
          </span>
        }
        title="Tranh biện đồng đội 2vs2"
        description="Phối hợp cùng đồng đội, xây dựng chiến thuật và bảo vệ quan điểm trước đội đối lập."
        primaryAction={
          <button
            type="button"
            onClick={handleCreate2v2Session}
            disabled={isCreating2v2 || !selectedTopic}
            data-testid="create-2v2-header-btn"
            className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-xs sm:text-sm font-semibold text-[#172554] shadow-md transition hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isCreating2v2 ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Swords size={16} aria-hidden="true" />}
            <span>Tạo phòng 2vs2</span>
          </button>
        }
        secondaryAction={
          <button
            type="button"
            onClick={() => setShowJoinModal(true)}
            className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border border-white/30 bg-white/10 px-5 text-xs sm:text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
          >
            <Inbox size={16} aria-hidden="true" />
            <span>Nhập mã vào phòng</span>
          </button>
        }
        foregroundIllustration={<AdppMascot mood="welcome" size="xs" />}
      />

      {/* Tabs đồng nhất với giao diện 1v1 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Các mục tranh biện 2 vs 2"
          className="inline-flex max-w-full gap-1 overflow-x-auto rounded-ap-pill bg-canvas-secondary p-1"
        >
          {(
            [
              { id: "create" as const, label: "Tạo phòng 2v2", count: null, highlight: false },
              {
                id: "active" as const,
                label: "Phòng đang tham gia",
                count: active2v2Rooms.length,
                highlight: active2v2Rooms.length > 0,
              },
              {
                id: "history" as const,
                label: "Lịch sử đối kháng 2v2",
                count: history2v2.length,
                highlight: false,
              },
            ]
          ).map((tab) => (
            <button
              key={tab.id}
              id={`d2v2-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls={`d2v2-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-(--s-2) rounded-ap-pill px-(--s-4) text-(length:--text-callout) font-medium transition-[background-color,box-shadow,color] duration-(--t-base) ease-ap focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/30 ${
                activeTab === tab.id
                  ? "bg-elevated text-label shadow-ap-sm"
                  : "text-label-secondary hover:text-label"
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== null && tab.count > 0 && (
                <span
                  data-testid={`d2v2-tab-badge-${tab.id}`}
                  className={`rounded-full px-2 text-(length:--text-caption) ${
                    tab.highlight ? "bg-accent text-accent-contrast" : "bg-accent-soft text-accent"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void fetch2v2History()}
          disabled={historyLoading}
          aria-label="Làm mới danh sách 2v2"
          title="Làm mới"
          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-label-secondary transition-colors hover:bg-canvas-secondary hover:text-label disabled:opacity-60"
        >
          <RefreshCw size={16} className={historyLoading ? "animate-spin" : ""} aria-hidden="true" />
        </button>
      </div>

      {activeTab === "active" && (
        <div
          id="d2v2-panel-active"
          role="tabpanel"
          aria-labelledby="d2v2-tab-active"
          data-testid="d2v2-active-rooms-panel"
          className="space-y-(--s-4)"
        >
          {historyLoading ? (
            <div role="status" className="rounded-ap-xl bg-elevated shadow-ap-sm space-y-3 px-6 py-8 text-center">
              <Loader2 size={26} className="mx-auto animate-spin text-accent" aria-hidden="true" />
              <p className="text-sm font-medium text-label-secondary">Đang tải phòng 2v2 đang tham gia...</p>
            </div>
          ) : active2v2Rooms.length === 0 ? (
            <div className="rounded-ap-xl bg-elevated shadow-ap-sm space-y-3 px-6 py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-canvas-secondary text-label-tertiary">
                <Users size={22} aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-label">Bạn hiện chưa có phòng 2v2 nào đang hoạt động.</p>
              <p className="text-xs text-label-secondary">
                Tạo phòng mới hoặc nhập mã phòng từ đồng đội để tham gia ngay.
              </p>
              <div className="flex justify-center gap-2 pt-1">
                <Button variant="primary" size="sm" onClick={() => setActiveTab("create")}>
                  Tạo phòng 2v2
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setShowJoinModal(true)}>
                  Nhập mã phòng
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-3">
              {active2v2Rooms.map((room) => {
                const statusMeta = resolveHistoryStatusMeta(room);
                return (
                  <article
                    key={room.sessionId}
                    data-testid={`d2v2-active-room-${room.sessionId}`}
                    className="rounded-ap-xl bg-elevated shadow-ap-sm border border-slate-200/70 dark:border-slate-800 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          title={room.title || room.topic}
                          className="min-w-0 break-words line-clamp-2 font-bold text-sm text-label"
                        >
                          {room.title || room.topic}
                        </span>
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                          {statusMeta.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-label-secondary">
                        <span className="whitespace-nowrap">Mã trận: #{room.sessionId}</span>
                        {room.roomCode && <span className="whitespace-nowrap">Mã phòng: <strong>{room.roomCode}</strong></span>}
                        <span className="whitespace-nowrap">Thành viên: {room.participantCount ?? 1}/{room.maxParticipants ?? 4}</span>
                      </div>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => navigate(`/debater/debate/${room.sessionId}?mode=2v2`)}
                      className="text-xs shrink-0 whitespace-nowrap self-end sm:self-auto"
                    >
                      {statusMeta.key === "waiting" ? "Vào phòng" : "Tiếp tục trận đấu"}
                      <ArrowRight size={13} />
                    </Button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "history" && (
        <div
          id="d2v2-panel-history"
          role="tabpanel"
          aria-labelledby="d2v2-tab-history"
          className="space-y-(--s-4)"
        >
          <P2pMatchHistoryTable
            mode="2v2"
            items={history2v2}
            loading={historyLoading}
            onRecreate2v2={handleRecreate2v2}
          />
        </div>
      )}

      {activeTab === "create" && (
      <div id="d2v2-panel-create" role="tabpanel" aria-labelledby="d2v2-tab-create" className="space-y-(--s-7)">
      <section className="space-y-(--s-5)">
        {/* How it goes: three quiet steps */}
        <ol className="grid grid-cols-1 gap-(--s-4) rounded-ap-xl bg-canvas-secondary p-(--s-5) sm:grid-cols-3" aria-label="Quy trình phòng 2 vs 2">
          {[
            { n: 1, title: "Chọn chủ đề", text: "Chọn kiến nghị từ hệ thống và cấu hình phòng." },
            { n: 2, title: "Tạo phòng", text: "Nhấn “Tạo phòng 2vs2 ngay” để mở phòng chờ và chia sẻ mã phòng." },
            { n: 3, title: "Bắt đầu", text: "Khi đủ 4 người (2 PRO, 2 CON), chủ phòng bấm “Bắt đầu trận tranh biện ngay”." },
          ].map((step) => (
            <li key={step.n} className="flex gap-(--s-3)">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-elevated text-(length:--text-callout) font-medium text-accent shadow-ap-sm">
                {step.n}
              </span>
              <div>
                <p className="text-(length:--text-callout) font-semibold">{step.title}</p>
                <p className="text-(length:--text-callout) leading-(--leading-body) text-label-secondary">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ─────────────  2. TOPIC & ROOM  ───────────── */}
      <section className={`${surface} space-y-(--s-5)`}>
        <div className="flex items-center justify-between gap-(--s-3)">
          <h2 className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">Thiết lập chủ đề &amp; cấu hình phòng 2 vs 2</h2>
          {selectedTopic && (
            <span className="text-(length:--text-caption) text-label-tertiary">Topic ID #{selectedTopic.topicId}</span>
          )}
        </div>

        <TopicSelectCombobox
          label="Chủ đề tranh biện *"
          selectedTopicId={selectedTopic?.topicId ?? null}
          onSelect={setSelectedTopic}
          placeholder="Tìm kiếm và chọn chủ đề tranh biện 2 vs 2 từ hệ thống..."
        />

        <div className="grid grid-cols-1 gap-(--s-4) sm:grid-cols-3">
          <div>
            <label htmlFor="d2v2-title" className={labelClass}>Tên phòng (Tùy chọn)</label>
            <input
              id="d2v2-title"
              type="text"
              value={roomTitle}
              onChange={(e) => setRoomTitle(e.target.value)}
              placeholder="Mặc định dùng tên chủ đề đã chọn..."
              className={fieldClass}
            />
          </div>
          <div>
            <label htmlFor="d2v2-side" className={labelClass}>Phe của bạn (Chủ phòng)</label>
            <select
              id="d2v2-side"
              value={selectedUserRole.startsWith("PRO") ? "PRO" : "CON"}
              onChange={(e) => {
                const isSecond = selectedUserRole.endsWith("2");
                setSelectedUserRole(
                  e.target.value === "PRO" ? (isSecond ? "PRO2" : "PRO1") : isSecond ? "CON2" : "CON1"
                );
              }}
              aria-label="Phe của bạn"
              className={fieldClass}
            >
              <option value="PRO">Đội Ủng hộ</option>
              <option value="CON">Đội Phản đối</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Thời gian mỗi lượt (giây)</label>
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

        <div className="space-y-2">
          <label className={labelClass}>
            Chế độ phòng <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setRoomVisibility("public")}
              className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                roomVisibility === "public"
                  ? "border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20"
                  : "border-slate-200 dark:border-slate-700 hover:border-slate-300"
              }`}
            >
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Công khai</p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Hiển thị trong Danh sách các trận đấu để người khác vào thẳng không cần mã phòng.
              </p>
            </button>
            <button
              type="button"
              onClick={() => setRoomVisibility("private")}
              className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                roomVisibility === "private"
                  ? "border-[#0B5ED7] bg-blue-50/80 dark:bg-blue-950/40 ring-2 ring-[#0B5ED7]/20"
                  : "border-slate-200 dark:border-slate-700 hover:border-slate-300"
              }`}
            >
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">Riêng tư</p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Ẩn khỏi danh sách công khai, chỉ người có Mã phòng mới tham gia được.
              </p>
            </button>
          </div>
          {roomVisibility === null && (
            <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
              Vui lòng chọn Công khai hoặc Riêng tư trước khi tạo phòng 2 vs 2.
            </p>
          )}
        </div>
      </section>

      {/* ─────────────  3. TEAMS  ───────────── */}
      <section aria-label="Hai đội" className="grid grid-cols-1 items-stretch gap-(--s-4) lg:grid-cols-[1fr_auto_1fr] lg:gap-(--s-5)">
        {/* TEAM PRO */}
        <div className="flex flex-col justify-between gap-(--s-5) rounded-ap-xl bg-accent-soft p-(--s-6)">
          <div className="space-y-(--s-4)">
            <div className="flex items-center justify-between gap-(--s-3)">
              <div className="flex items-center gap-(--s-3)">
                <div className="flex h-10 w-10 items-center justify-center rounded-ap-md bg-accent text-accent-contrast">
                  <Shield size={20} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">Đội Ủng hộ</h3>
                  <p className="text-(length:--text-caption) text-label-secondary">Phe khẳng định kiến nghị</p>
                </div>
              </div>
              <span className="text-(length:--text-caption) font-semibold text-accent">Ủng hộ</span>
            </div>

            {PRO_SLOTS.map(renderSlotCard)}
          </div>

          <div className="flex items-center justify-between gap-(--s-3) text-(length:--text-callout) text-label-secondary">
            <span>Vai trò chọn:</span>
            <div className="flex items-center gap-(--s-2)">
              <button type="button" onClick={() => setSelectedUserRole("PRO1")} aria-pressed={selectedUserRole === "PRO1"} className={roleButton(selectedUserRole === "PRO1")}>
                PRO 1
              </button>
              <button type="button" onClick={() => setSelectedUserRole("PRO2")} aria-pressed={selectedUserRole === "PRO2"} className={roleButton(selectedUserRole === "PRO2")}>
                PRO 2
              </button>
            </div>
          </div>
        </div>

        {/* VS */}
        <div className="flex items-center justify-center py-(--s-2) lg:py-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-elevated text-label-secondary shadow-ap-md">
            <Swords size={20} aria-hidden="true" />
          </div>
        </div>

        {/* TEAM CON */}
        <div className="flex flex-col justify-between gap-(--s-5) rounded-ap-xl bg-ap-danger/10 p-(--s-6)">
          <div className="space-y-(--s-4)">
            <div className="flex items-center justify-between gap-(--s-3)">
              <div className="flex items-center gap-(--s-3)">
                <div className="flex h-10 w-10 items-center justify-center rounded-ap-md bg-ap-danger text-white">
                  <Flame size={20} aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">Đội Phản đối</h3>
                  <p className="text-(length:--text-caption) text-label-secondary">Phe bác bỏ kiến nghị</p>
                </div>
              </div>
              <span className="text-(length:--text-caption) font-semibold text-label">Phản đối</span>
            </div>

            {CON_SLOTS.map(renderSlotCard)}
          </div>

          <div className="flex items-center justify-between gap-(--s-3) text-(length:--text-callout) text-label-secondary">
            <span>Vai trò chọn:</span>
            <div className="flex items-center gap-(--s-2)">
              <button
                type="button"
                onClick={() => setSelectedUserRole("CON1")}
                aria-pressed={selectedUserRole === "CON1"}
                className={roleButton(selectedUserRole === "CON1")}
              >
                CON 1
              </button>
              <button
                type="button"
                onClick={() => setSelectedUserRole("CON2")}
                aria-pressed={selectedUserRole === "CON2"}
                className={roleButton(selectedUserRole === "CON2")}
              >
                CON 2
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────  4. RULES  ───────────── */}
      <section className="rounded-ap-xl bg-elevated shadow-ap-sm" aria-label="Quy cách trận đấu 2v2">
        <div className="flex items-center gap-(--s-3) px-(--s-6) pt-(--s-5)">
          <Layers size={18} className="text-label-tertiary" aria-hidden="true" />
          <h2 className="text-(length:--text-headline) font-semibold leading-(--leading-snug)">Quy cách trận đấu 2v2</h2>
        </div>
        <dl className="grid grid-cols-2 divide-separator p-(--s-3) sm:grid-cols-4 sm:divide-x">
          {[
            { label: "Định dạng", value: "2v2 (Đồng đội)", accent: false },
            { label: "Thời gian mỗi lượt", value: `${timeLimit} giây`, accent: true },
            { label: "Số vòng đấu", value: "3 vòng chuẩn", accent: false },
            { label: "Giám sát & Chấm điểm", value: "AI & Giám khảo", accent: false },
          ].map((item) => (
            <div key={item.label} className="space-y-(--s-1) px-(--s-4) py-(--s-3)">
              <dt className="text-(length:--text-caption) text-label-secondary">{item.label}</dt>
              <dd className={`text-(length:--text-callout) font-semibold ${item.accent ? "text-accent" : ""}`}>{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ─────────────  5. ACTIONS  ───────────── */}
      <div className="flex flex-col items-stretch justify-between gap-(--s-3) sm:flex-row sm:items-center">
        <button type="button" onClick={() => navigate("/debater/dashboard")} className={textAction}>
          Quay lại Tổng quan
        </button>

        <div className="flex flex-col items-stretch gap-(--s-3) sm:flex-row sm:items-center sm:gap-(--s-5)">
          <button type="button" onClick={() => setShowJoinModal(true)} className={`${textAction} justify-center`}>
            <Inbox size={16} aria-hidden="true" />
            <span>Nhập mã phòng</span>
          </button>
          <button
            ref={createSubmitRef}
            type="button"
            onClick={handleCreate2v2Session}
            disabled={isCreating2v2 || !selectedTopic || roomVisibility === null}
            data-testid="create-2v2-submit-btn"
            className="inline-flex h-12 cursor-pointer items-center justify-center gap-(--s-2) rounded-ap-pill bg-accent px-(--s-6) text-(length:--text-body) font-medium text-accent-contrast transition-[background-color,transform] duration-(--t-fast) ease-ap hover:bg-accent-hover active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isCreating2v2 ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Swords size={18} aria-hidden="true" />}
            <span>Tạo phòng 2vs2 ngay</span>
          </button>
        </div>
      </div>

      {isCreateFormReady && !isSubmitVisible && (
        <button
          type="button"
          data-testid="d2v2-floating-scroll-create-btn"
          onClick={scrollToCreateButton}
          className="fixed bottom-6 right-6 z-40 inline-flex cursor-pointer items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-contrast shadow-xl ring-4 ring-accent/20 transition-all hover:bg-accent-hover active:scale-[0.97]"
        >
          <span className="inline-flex items-center rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">2/2</span>
          <span>Đi tới nút Tạo phòng</span>
          <ArrowDown size={16} className="animate-bounce motion-reduce:animate-none" aria-hidden="true" />
        </button>
      )}
      </div>
      )}

      {/* Modal: Tham gia phòng 2v2 bằng ID */}
      <Modal
        isOpen={showJoinModal}
        onClose={() => setShowJoinModal(false)}
        title="Tham gia phòng 2 vs 2"
        closeOnOutsideClick={false}
        disableClose={isJoining}
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowJoinModal(false)}>Hủy</Button>
            <Button
              variant="primary"
              size="sm"
              disabled={isJoining || !joinSessionId.trim()}
              onClick={handleJoin2v2Session}
            >
              {isJoining ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
              <span>Tham gia ngay</span>
            </Button>
          </>
        }
      >
        <div className="space-y-(--s-4)">
          <p className="text-(length:--text-callout) leading-(--leading-body) text-label-secondary">
            Nhập mã phòng tranh biện 2v2 do bạn bè hoặc ban tổ chức chia sẻ. Bạn có thể chọn phe ưu tiên hoặc để hệ thống tự động cân bằng số lượng thành viên (2 Ủng hộ / 2 Phản đối).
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

          <div>
            <label htmlFor="d2v2-join-side" className={labelClass}>Phe mong muốn tham gia</label>
            <select
              id="d2v2-join-side"
              value={joinPreferredSide ?? ""}
              onChange={(e) => setJoinPreferredSide(e.target.value ? Number(e.target.value) : undefined)}
              className={fieldClass}
            >
              <option value="">Tự động xếp cân bằng (Khuyến nghị)</option>
              <option value={SystemDebateSide.PRO}>Phe Ủng hộ</option>
              <option value={SystemDebateSide.CON}>Phe Phản đối</option>
            </select>
          </div>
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

export default Debate2v2Lobby;
