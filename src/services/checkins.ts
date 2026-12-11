import { RealtimeChannel } from "@supabase/supabase-js";
import { Database } from "../types/database.types";
import { CheckInAnswers } from "../types";
import { getSupabaseClient } from "./supabaseClient";

type WeeklyCheckInRow =
  Database["public"]["Functions"]["get_weekly_checkin"]["Returns"][number];

export interface CoupleStreak {
  current: number;
  best: number;
  lastActivity: string | null;
}

export interface WeeklyCheckInSnapshot {
  id: string;
  weekStart: string;
  questions: {
    connection: string;
    highlight: string;
    nurture: string;
  };
  myAnswers: CheckInAnswers | null;
  mySubmittedAt: string | null;
  partnerSubmitted: boolean;
  partnerAnswers: CheckInAnswers | null;
  completedAt: string | null;
  completionXp: number;
}

function toAnswers(
  connection: number | null,
  wentWell: string | null,
  improve: string | null,
  submitted: boolean,
  label: string,
): CheckInAnswers | null {
  if (!submitted) return null;
  if (connection === null || wentWell === null || improve === null) {
    throw new Error(`The ${label} check-in answers are incomplete.`);
  }
  return { connection, wentWell, improve };
}

function toWeeklyCheckIn(row: WeeklyCheckInRow): WeeklyCheckInSnapshot {
  const completed = row.completed_at !== null;
  return {
    id: row.id,
    weekStart: row.week_start,
    questions: {
      connection: row.question_connection,
      highlight: row.question_highlight,
      nurture: row.question_nurture,
    },
    myAnswers: toAnswers(
      row.my_connection,
      row.my_went_well,
      row.my_improve,
      row.my_submitted_at !== null,
      "your",
    ),
    mySubmittedAt: row.my_submitted_at,
    partnerSubmitted: row.partner_submitted,
    partnerAnswers: toAnswers(
      row.partner_connection,
      row.partner_went_well,
      row.partner_improve,
      completed,
      "partner",
    ),
    completedAt: row.completed_at,
    completionXp: row.completion_xp,
  };
}

export async function loadCoupleStreak(
  coupleId: string,
): Promise<CoupleStreak> {
  const { data, error } = await getSupabaseClient().rpc("get_couple_streak", {
    p_couple_id: coupleId,
  });
  if (error) throw error;
  const streak = data[0];
  if (!streak) throw new Error("Streak data is not available for this couple.");
  return {
    current: streak.current_streak,
    best: streak.best_streak,
    lastActivity: streak.last_activity,
  };
}

export async function loadWeeklyCheckIn(
  coupleId: string,
): Promise<WeeklyCheckInSnapshot> {
  const { data, error } = await getSupabaseClient().rpc("get_weekly_checkin", {
    p_couple_id: coupleId,
  });
  if (error) throw error;
  const row = data[0];
  if (!row) throw new Error("This week's check-in is not available.");
  return toWeeklyCheckIn(row);
}

export async function submitWeeklyCheckIn(
  coupleId: string,
  answers: CheckInAnswers,
): Promise<void> {
  const { data, error } = await getSupabaseClient().rpc(
    "submit_weekly_checkin",
    {
      p_couple_id: coupleId,
      p_connection: answers.connection,
      p_went_well: answers.wentWell,
      p_improve: answers.improve,
    },
  );
  if (error) throw error;
  if (!data) throw new Error("Your weekly check-in could not be submitted.");
}

export function subscribeToWeeklyCheckInChanges(
  coupleId: string,
  onChange: () => void,
  onStatus?: (status: string) => void,
): () => void {
  const client = getSupabaseClient();
  const channel: RealtimeChannel = client
    .channel(`bond:weekly-checkin:${coupleId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "weekly_checkins",
        filter: `couple_id=eq.${coupleId}`,
      },
      onChange,
    )
    .subscribe((status) => onStatus?.(status));

  return () => {
    void client.removeChannel(channel);
  };
}
