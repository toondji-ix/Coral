import { RealtimeChannel } from "@supabase/supabase-js";
import { Database } from "../types/database.types";
import { DuoGoal, GoalStatus } from "../types";
import { getSupabaseClient } from "./supabaseClient";

type GoalRow = Database["public"]["Tables"]["duo_goals"]["Row"];

export interface CoupleDashboardStats {
  totalGoals: number;
  activeGoals: number;
  averageGoalProgress: number;
  triviaRounds: number;
  triviaRevealed: number;
  totalXp: number;
  weeklyActivities: number;
  recentActivity: string;
}

export type DuoGoalAction = "progress" | "pause" | "resume" | "complete";

function toGoalStatus(status: string): GoalStatus {
  switch (status) {
    case "active":
      return "Active";
    case "paused":
      return "Paused";
    case "completed":
      return "Completed";
    default:
      throw new Error(`Unsupported duo goal status: ${status}`);
  }
}

function toDuoGoal(row: GoalRow): DuoGoal {
  return {
    id: row.id,
    couple_id: row.couple_id,
    title: row.title,
    description: row.description,
    progress: row.progress,
    status: toGoalStatus(row.status),
    target_date: row.target_date,
    created_at: row.created_at,
  };
}

export async function loadDuoGoals(coupleId: string): Promise<DuoGoal[]> {
  const { data, error } = await getSupabaseClient()
    .from("duo_goals")
    .select(
      "id, couple_id, created_by, client_nonce, title, description, progress, status, target_date, created_at, updated_at, completed_at",
    )
    .eq("couple_id", coupleId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(toDuoGoal);
}

export async function createDuoGoal(
  coupleId: string,
  title: string,
  description: string,
  targetDate: string,
  clientNonce: string,
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc("create_duo_goal", {
    p_couple_id: coupleId,
    p_title: title,
    p_description: description,
    p_target_date: targetDate,
    p_client_nonce: clientNonce,
  });
  if (error) throw error;
  if (!data) throw new Error("The shared goal could not be created.");
  return data;
}

export async function updateDuoGoal(
  goalId: string,
  action: DuoGoalAction,
  progress: number | null,
  clientNonce: string,
): Promise<void> {
  const { data, error } = await getSupabaseClient().rpc("update_duo_goal", {
    p_goal_id: goalId,
    p_action: action,
    p_progress: progress,
    p_client_nonce: clientNonce,
  });
  if (error) throw error;
  if (!data) throw new Error("The shared goal could not be updated.");
}

export async function loadCoupleDashboard(
  coupleId: string,
): Promise<CoupleDashboardStats> {
  const { data, error } = await getSupabaseClient().rpc(
    "get_couple_dashboard",
    { p_couple_id: coupleId },
  );
  if (error) throw error;
  const stats = data[0];
  if (!stats) throw new Error("Dashboard data is not available for this couple.");
  return {
    totalGoals: stats.total_goals,
    activeGoals: stats.active_goals,
    averageGoalProgress: stats.average_goal_progress,
    triviaRounds: stats.trivia_rounds,
    triviaRevealed: stats.trivia_revealed,
    totalXp: stats.total_xp,
    weeklyActivities: stats.weekly_activities,
    recentActivity: stats.recent_activity,
  };
}

export function subscribeToGoalChanges(
  coupleId: string,
  onChange: () => void,
  onStatus?: (status: string) => void,
): () => void {
  const client = getSupabaseClient();
  const channel: RealtimeChannel = client
    .channel(`bond:duo-goals:${coupleId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "duo_goals",
        filter: `couple_id=eq.${coupleId}`,
      },
      onChange,
    )
    .subscribe((status) => onStatus?.(status));

  return () => {
    void client.removeChannel(channel);
  };
}

export function subscribeToDashboardChanges(
  coupleId: string,
  onChange: () => void,
  onStatus?: (status: string) => void,
): () => void {
  const client = getSupabaseClient();
  const channel = client.channel(`bond:dashboard:${coupleId}`);
  for (const table of [
    "duo_goals",
    "duo_goal_xp_awards",
    "messages",
    "trivia_rounds",
    "trivia_xp_awards",
    "couple_activity_days",
    "activity_xp_awards",
    "weekly_checkins",
    "weekly_checkin_xp_awards",
  ] as const) {
    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table,
        filter: `couple_id=eq.${coupleId}`,
      },
      onChange,
    );
  }
  channel.subscribe((status) => onStatus?.(status));
  return () => {
    void client.removeChannel(channel);
  };
}
