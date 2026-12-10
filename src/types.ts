import type { Json } from "./types/database.types";

export type AppScreen =
  | "welcome"
  | "quiz"
  | "invite"
  | "chat"
  | "goals"
  | "dashboard"
  | "checkin";

export type LoveLanguage =
  | "Quality Time"
  | "Acts of Service"
  | "Words of Affirmation"
  | "Receiving Gifts";

export type MessageType =
  | "TEXT"
  | "TRIVIA"
  | "GOAL"
  | "APPRECIATION"
  | "MEMORY"
  | "CHECKIN"
  | "STREAK"
  | "SYSTEM";

export type MessageContent = Record<string, Json | undefined>;

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  love_language: LoveLanguage | null;
  secondary_love_language: LoveLanguage | null;
  relationship_status: string;
  created_at: string;
}

export interface Couple {
  id: string;
  partner_a: string;
  partner_b: string;
  created_at: string;
}

export interface CoupleSummary {
  couple_id: string;
  partner_id: string;
  partner_name: string;
  partner_avatar_url: string | null;
  created_at: string;
}

export type PartnerInvitationStatus =
  | "pending"
  | "expired"
  | "cancelled"
  | "accepted";

export interface PartnerInvitation {
  invitation_id: string;
  inviter_name: string;
  inviter_avatar_url: string | null;
  expires_at: string;
  status: PartnerInvitationStatus;
}

export interface BondMessage {
  id: string;
  couple_id: string;
  sender_id: string;
  message_type: MessageType;
  content: MessageContent;
  created_at: string;
  reaction?: "heart" | null;
  my_reaction?: "heart" | null;
  read?: boolean;
}

export type TriviaStatus = "waiting" | "answered" | "revealed";

export interface TriviaRound {
  id: string;
  message_id: string;
  couple_id: string;
  asker_id: string;
  question: string;
  category: string;
  created_at: string;
  status: TriviaStatus;
  expected_answer: string | null;
  partner_response: string | null;
  xp_awarded: number;
}

export type GoalStatus = "Active" | "Paused" | "Completed";

export interface DuoGoal {
  id: string;
  couple_id: string;
  title: string;
  description: string;
  progress: number;
  status: GoalStatus;
  target_date: string;
  created_at: string;
}

export interface Streak {
  id: string;
  couple_id: string;
  current_streak: number;
  best_streak: number;
  last_activity: string;
}

export interface CheckInAnswers {
  connection: number;
  wentWell: string;
  improve: string;
}

export interface WeeklyCheckIn {
  yourAnswers: CheckInAnswers;
  partnerAnswers: CheckInAnswers;
  completed_at: string;
}
