import React from "react";
import {
  Award,
  Bell,
  CalendarClock,
  CircleCheck,
  CircleX,
  FileCheck2,
  FileClock,
  FileX2,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  ClipboardCheck,
  ClipboardList,
  LogOut,
  Mail,
  MailX,
  Package,
  Sparkles,
  Swords,
  Ticket,
  Trophy,
  Undo2,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

type Tone = "accent" | "success" | "danger" | "warning";

interface IconSpec {
  Icon: LucideIcon;
  tone: Tone;
}

const SPECS: Record<string, IconSpec> = {
  // Competitions
  COMPETITION_STARTED: { Icon: Trophy, tone: "accent" },
  COMPETITION_MATCH_READY: { Icon: Swords, tone: "accent" },
  COMPETITION_MATCH_SCHEDULED: { Icon: CalendarClock, tone: "accent" },
  COMPETITION_MATCH_RESULT: { Icon: ClipboardCheck, tone: "success" },
  COMPETITION_REGISTRATION_APPROVED: { Icon: CircleCheck, tone: "success" },
  COMPETITION_REGISTRATION_REJECTED: { Icon: CircleX, tone: "danger" },
  COMPETITION_REGISTRATION_REMOVED: { Icon: UserMinus, tone: "danger" },
  COMPETITION_PARTICIPANT_ADDED: { Icon: UserPlus, tone: "success" },
  // Organizer
  COMPETITION_REGISTRATION_RECEIVED: { Icon: ClipboardList, tone: "accent" },
  COMPETITION_REGISTRATION_WITHDRAWN: { Icon: UserMinus, tone: "warning" },
  TEAM_REGISTRATION_SUBMITTED: { Icon: Users, tone: "accent" },
  COMPETITION_MATCH_AI_REVIEW_READY: { Icon: Sparkles, tone: "accent" },
  COMPETITION_JUDGE_ADDED: { Icon: UserCheck, tone: "accent" },
  COMPETITION_MATCH_JUDGE_ASSIGNED: { Icon: ClipboardCheck, tone: "accent" },
  // Approval of a competition
  COMPETITION_REVIEW_SUBMITTED: { Icon: FileClock, tone: "warning" },
  COMPETITION_APPROVED: { Icon: FileCheck2, tone: "success" },
  COMPETITION_REVIEW_REJECTED: { Icon: FileX2, tone: "danger" },
  // Organizer verification
  ORGANIZER_VERIFICATION_SUBMITTED: { Icon: FileClock, tone: "warning" },
  ORGANIZER_VERIFICATION_APPROVED: { Icon: FileCheck2, tone: "success" },
  ORGANIZER_VERIFICATION_REJECTED: { Icon: FileX2, tone: "danger" },
  ORGANIZER_VERIFICATION_REVISION_REQUESTED: { Icon: FileClock, tone: "warning" },
  ORGANIZER_VERIFICATION_NEED_REVISION: { Icon: FileClock, tone: "warning" },
  ORGANIZER_VERIFICATION_REVOKED: { Icon: Lock, tone: "danger" },
  // An admin hid or blocked a competition (or undid it)
  COMPETITION_BLOCKED: { Icon: Lock, tone: "danger" },
  COMPETITION_UNBLOCKED: { Icon: LockOpen, tone: "success" },
  COMPETITION_HIDDEN: { Icon: EyeOff, tone: "warning" },
  COMPETITION_UNHIDDEN: { Icon: Eye, tone: "success" },
  // An admin blocked one topic of the competition
  COMPETITION_TOPIC_BLOCKED: { Icon: Lock, tone: "danger" },
  // 2v2 teams
  TEAM_INVITATION_RECEIVED: { Icon: Mail, tone: "accent" },
  TEAM_INVITATION_ACCEPTED: { Icon: UserCheck, tone: "success" },
  TEAM_INVITATION_DECLINED: { Icon: UserX, tone: "danger" },
  TEAM_INVITATION_CANCELLED: { Icon: MailX, tone: "warning" },
  TEAM_MEMBER_LEFT: { Icon: LogOut, tone: "warning" },
  TEAM_MEMBER_REMOVED: { Icon: UserMinus, tone: "danger" },
  TEAM_WITHDRAWN: { Icon: LogOut, tone: "warning" },
  TEAM_APPROVED: { Icon: CircleCheck, tone: "success" },
  TEAM_REJECTED: { Icon: CircleX, tone: "danger" },
  TEAM_REMOVED: { Icon: UserMinus, tone: "danger" },
  // Wallet and packages
  WALLET_TOPPED_UP: { Icon: Wallet, tone: "success" },
  PACKAGE_PURCHASED: { Icon: Package, tone: "success" },
  DEBATE_PASSES_GRANTED: { Icon: Ticket, tone: "success" },
  DEBATE_PASS_REFUNDED: { Icon: Undo2, tone: "accent" },
  // 1v1 challenges & P2P 1v1 / 2v2 rooms
  CHALLENGE_RECEIVED: { Icon: Swords, tone: "accent" },
  CHALLENGE_ACCEPTED: { Icon: UserCheck, tone: "success" },
  CHALLENGE_DECLINED: { Icon: UserX, tone: "danger" },
  CHALLENGE_CANCELLED: { Icon: MailX, tone: "warning" },
  P2P_ROOM_JOINED: { Icon: UserPlus, tone: "accent" },
  P2P_ROOM_READY: { Icon: Users, tone: "success" },
  P2P_ROOM_CANCELLED: { Icon: CircleX, tone: "danger" },
  P2P_PLAYER_LEFT: { Icon: LogOut, tone: "warning" },
  P2P_TEAMMATE_LEFT: { Icon: UserMinus, tone: "warning" },
  P2P_OPPONENT_LEFT: { Icon: UserMinus, tone: "warning" },
  P2P_PLAYER_FORFEITED: { Icon: CircleX, tone: "danger" },
  // AI
  AI_REPORT_READY: { Icon: Sparkles, tone: "accent" },
  // Certificates
  COMPETITION_CERTIFICATES_READY: { Icon: Award, tone: "success" },
  CERTIFICATE_ISSUED: { Icon: Award, tone: "success" },
  CERTIFICATE_REVOKED: { Icon: Award, tone: "danger" },
};

const TONE_CLASS: Record<Tone, string> = {
  accent: "bg-accent-soft text-accent",
  success: "bg-ap-success/10 text-ap-success",
  danger: "bg-ap-danger/10 text-ap-danger",
  warning: "bg-ap-warning/10 text-ap-warning",
};

/** A round icon for a notification `type`; an unknown type gets the plain bell. */
const NotificationIcon: React.FC<{ type: string; size?: number; className?: string }> = ({ type, size = 16, className = "" }) => {
  const { Icon, tone } = SPECS[type] ?? { Icon: Bell, tone: "accent" as Tone };
  return (
    <span
      data-testid="notification-icon"
      data-type={type}
      aria-hidden="true"
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${TONE_CLASS[tone]} ${className}`}
    >
      <Icon size={size} />
    </span>
  );
};

export default NotificationIcon;
