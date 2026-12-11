import { Ionicons } from "@expo/vector-icons";
import { Session } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { NotificationsSheet } from "../components/NotificationsSheet";
import { mockApi } from "../services/mockApi";
import {
  CoupleDashboardStats,
  loadCoupleDashboard,
  subscribeToDashboardChanges,
} from "../services/goals";
import {
  loadCoupleStreak,
  loadWeeklyCheckIn,
  WeeklyCheckInSnapshot,
} from "../services/checkins";
import { useBondStore } from "../store/useBondStore";
import { colors, font } from "../theme";
import { AppScreen, CoupleSummary } from "../types";

const levels = [
  { name: "New Connection", threshold: 0, icon: "leaf-outline" as const },
  { name: "Growing Together", threshold: 100, icon: "heart-outline" as const },
  { name: "Committed Couple", threshold: 300, icon: "sparkles-outline" as const },
  { name: "Power Couple", threshold: 600, icon: "flash-outline" as const },
  { name: "Soul Partners", threshold: 1000, icon: "infinite-outline" as const },
];

type DashboardData =
  | CoupleDashboardStats
  | Awaited<ReturnType<typeof mockApi.getDashboard>>;

interface DashboardScreenProps {
  onNavigate: (screen: AppScreen) => void;
  session?: Session;
  coupleInfo?: CoupleSummary;
}

export function DashboardScreen({
  onNavigate,
  session,
  coupleInfo,
}: DashboardScreenProps) {
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [realtimeError, setRealtimeError] = useState<string | null>(null);
  const isAuthenticated = Boolean(session && coupleInfo);
  const coupleId = coupleInfo?.couple_id;
  const profile = useBondStore((state) => state.profile);
  const partnerProfile = useBondStore((state) => state.partnerProfile);
  const streak = useBondStore((state) => state.streak);
  const goals = useBondStore((state) => state.goals);
  const xp = useBondStore((state) => state.xp);
  const checkIn = useBondStore((state) => state.checkIn);
  const resetDemo = useBondStore((state) => state.resetDemo);
  const queryClient = useQueryClient();
  const dashboardQuery = useQuery<DashboardData>({
    queryKey: isAuthenticated
      ? ["couple-dashboard", coupleId]
      : ["dashboard"],
    queryFn: async () => {
      if (isAuthenticated && coupleId) {
        return loadCoupleDashboard(coupleId);
      }
      return mockApi.getDashboard();
    },
    enabled: !isAuthenticated || Boolean(coupleId),
  });
  const streakQuery = useQuery({
    queryKey: ["couple-streak", coupleId],
    queryFn: () => {
      if (!coupleId) throw new Error("A connected couple is required.");
      return loadCoupleStreak(coupleId);
    },
    enabled: isAuthenticated && Boolean(coupleId),
    staleTime: 0,
  });
  const weeklyCheckInQuery = useQuery<WeeklyCheckInSnapshot>({
    queryKey: ["weekly-checkin", coupleId, session?.user.id],
    queryFn: () => {
      if (!coupleId) throw new Error("A connected couple is required.");
      return loadWeeklyCheckIn(coupleId);
    },
    enabled: isAuthenticated && Boolean(coupleId),
    staleTime: 0,
  });
  const liveStats =
    dashboardQuery.data && "totalXp" in dashboardQuery.data
      ? dashboardQuery.data
      : undefined;
  const demoStats =
    dashboardQuery.data && "triviaAccuracy" in dashboardQuery.data
      ? dashboardQuery.data
      : undefined;
  useEffect(() => {
    if (!isAuthenticated || !coupleId) return;
    const unsubscribe = subscribeToDashboardChanges(coupleId, () => {
      void queryClient.invalidateQueries({
        queryKey: ["couple-dashboard", coupleId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["couple-streak", coupleId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["weekly-checkin", coupleId],
      });
    }, (status) => {
      if (status === "SUBSCRIBED") {
        setRealtimeError(null);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        setRealtimeError("Live dashboard updates are reconnecting.");
      }
    });
    return unsubscribe;
  }, [coupleId, isAuthenticated, queryClient]);
  const totalXp = isAuthenticated ? liveStats?.totalXp ?? 0 : xp;
  const currentLevel =
    [...levels].reverse().find((item) => totalXp >= item.threshold) ?? levels[0];
  const currentLevelIndex = levels.findIndex((item) => item.name === currentLevel.name);
  const nextLevel = levels[currentLevelIndex + 1];
  const levelProgress = nextLevel
    ? Math.min(100, Math.round(((totalXp - currentLevel.threshold) / (nextLevel.threshold - currentLevel.threshold)) * 100))
    : 100;
  const localActiveGoals = goals.filter((goal) => goal.status !== "Completed");
  const activeGoalCount = isAuthenticated
    ? liveStats?.activeGoals ?? 0
    : localActiveGoals.length;
  const goalProgress = isAuthenticated
    ? liveStats?.averageGoalProgress ?? 0
    : localActiveGoals.length
      ? Math.round(
          localActiveGoals.reduce((sum, goal) => sum + goal.progress, 0) /
            localActiveGoals.length,
        )
      : 0;
  const triviaProgress =
    liveStats && liveStats.triviaRounds > 0
      ? Math.round((liveStats.triviaRevealed / liveStats.triviaRounds) * 100)
      : 0;
  const name = profile?.name || "you";
  const firstName = name.split(" ")[0];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>A LITTLE LOOK AT YOUR US</Text>
          <Text style={styles.title}>Our bond</Text>
        </View>
        <Pressable
          style={styles.notificationButton}
          onPress={() =>
            isAuthenticated
              ? onNavigate("chat")
              : setNotificationsVisible(true)
          }
          accessibilityLabel={isAuthenticated ? "Open shared chat" : "Open notifications"}
        >
          <Ionicons
            name={isAuthenticated ? "chatbubble-ellipses-outline" : "notifications-outline"}
            size={21}
            color={colors.ink}
          />
          {!isAuthenticated ? <View style={styles.notificationDot} /> : null}
        </Pressable>
      </View>

      <View style={styles.streakCard}>
        <View style={styles.streakGlow} />
        {isAuthenticated ? (
          <>
            <View style={styles.streakText}>
              <Text style={styles.streakEyebrow}>SHOWING UP FOR EACH OTHER</Text>
              {streakQuery.isLoading ? (
                <ActivityIndicator
                  color={colors.white}
                  style={{ alignSelf: "flex-start", marginTop: 8 }}
                />
              ) : streakQuery.isError ? (
                <Pressable onPress={() => void streakQuery.refetch()}>
                  <Text style={styles.streakCaption}>
                    Streak unavailable · Tap to retry
                  </Text>
                </Pressable>
              ) : (
                <>
                  <View style={styles.streakNumberRow}>
                    <Text style={styles.streakNumber}>
                      {streakQuery.data?.current ?? 0}
                    </Text>
                    <Text style={styles.streakDays}>days</Text>
                    <Ionicons
                      name="flame"
                      size={25}
                      color="#FFA35B"
                      style={{ marginLeft: 6 }}
                    />
                  </View>
                  <Text style={styles.streakCaption}>
                    A little more connected, every day.
                  </Text>
                </>
              )}
            </View>
            {!streakQuery.isLoading && !streakQuery.isError ? (
              <View style={styles.streakBadge}>
                <Ionicons name="trophy" size={17} color="#E5A94F" />
                <Text style={styles.bestLabel}>BEST</Text>
                <Text style={styles.bestValue}>
                  {streakQuery.data?.best ?? 0}
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <>
            <View style={styles.streakText}>
              <Text style={styles.streakEyebrow}>SHOWING UP FOR EACH OTHER</Text>
              <View style={styles.streakNumberRow}>
                <Text style={styles.streakNumber}>{streak.current_streak}</Text>
                <Text style={styles.streakDays}>days</Text>
                <Ionicons name="flame" size={25} color="#FFA35B" style={{ marginLeft: 6 }} />
              </View>
              <Text style={styles.streakCaption}>A little more connected, every day.</Text>
            </View>
            <View style={styles.streakBadge}>
              <Ionicons name="trophy" size={17} color="#E5A94F" />
              <Text style={styles.bestLabel}>BEST</Text>
              <Text style={styles.bestValue}>{streak.best_streak}</Text>
            </View>
          </>
        )}
      </View>

      <View style={styles.levelCard}>
        <View style={styles.levelHeading}>
          <View style={styles.levelIcon}>
            <Ionicons name={currentLevel.icon} size={19} color={colors.purple} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.levelKicker}>RELATIONSHIP LEVEL</Text>
            <Text style={styles.levelName}>
              {isAuthenticated && dashboardQuery.isLoading
                ? "Loading your level…"
                : currentLevel.name}
            </Text>
          </View>
          <View style={styles.xpPill}>
            <Ionicons name="sparkles" size={12} color={colors.purple} />
            <Text style={styles.xpText}>
              {isAuthenticated && dashboardQuery.isLoading
                ? "— XP"
                : `${totalXp} XP`}
            </Text>
          </View>
        </View>
        <View style={styles.levelProgressTrack}>
          <View style={[styles.levelProgressFill, { width: `${levelProgress}%` }]} />
        </View>
        <View style={styles.levelProgressMeta}>
          <Text style={styles.levelMetaText}>
            {nextLevel
              ? `${nextLevel.threshold - totalXp} XP to ${nextLevel.name}`
              : "You've reached the top together"}
          </Text>
          <Text style={styles.levelMetaText}>{levelProgress}%</Text>
        </View>
      </View>

      {isAuthenticated && dashboardQuery.isError ? (
        <View style={styles.dashboardError} accessibilityRole="alert">
          <Text style={styles.dashboardErrorText}>
            {dashboardQuery.error instanceof Error
              ? dashboardQuery.error.message
              : "Your shared dashboard could not be loaded."}
          </Text>
          <Pressable onPress={() => void dashboardQuery.refetch()}>
            <Text style={styles.dashboardRetry}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
      {isAuthenticated && realtimeError ? (
        <View style={styles.dashboardError} accessibilityRole="alert">
          <Text style={styles.dashboardErrorText}>{realtimeError}</Text>
          <Pressable onPress={() => void dashboardQuery.refetch()}>
            <Text style={styles.dashboardRetry}>Refresh dashboard</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Growing together</Text>
        <Text style={styles.sectionNote}>THIS WEEK</Text>
      </View>
      <View style={styles.widgetGrid}>
        <View style={[styles.widget, styles.widgetGoals]}>
          <View style={styles.widgetTop}>
            <View style={[styles.widgetIcon, { backgroundColor: "#EFFAF3" }]}>
              <Ionicons name="flag" size={16} color={colors.success} />
            </View>
            <Text style={styles.widgetTrend}>↗</Text>
          </View>
          <Text style={styles.widgetValue}>
            {isAuthenticated && !liveStats ? "—" : `${goalProgress}%`}
          </Text>
          <Text style={styles.widgetLabel}>shared goal progress</Text>
          <View style={styles.miniTrack}>
            <View style={[styles.miniFill, { width: `${goalProgress}%`, backgroundColor: colors.success }]} />
          </View>
          <Pressable onPress={() => onNavigate("goals")} style={styles.widgetLink}>
            <Text style={styles.widgetLinkText}>
              {isAuthenticated && !liveStats
                ? "Goal data unavailable"
                : `${activeGoalCount} goals in motion`}
            </Text>
            <Ionicons name="arrow-forward" size={12} color={colors.success} />
          </Pressable>
        </View>
        <View style={[styles.widget, styles.widgetTrivia]}>
          <View style={styles.widgetTop}>
            <View style={[styles.widgetIcon, { backgroundColor: colors.lilac }]}>
              <Ionicons name="sparkles" size={16} color={colors.purple} />
            </View>
            <Ionicons name="game-controller-outline" size={17} color={colors.purple} />
          </View>
          {dashboardQuery.isLoading ? (
            <ActivityIndicator color={colors.purple} style={{ marginTop: 10, alignSelf: "flex-start" }} />
          ) : dashboardQuery.isError ? (
            <Text style={styles.widgetError}>Not available</Text>
          ) : isAuthenticated ? (
            <Text style={styles.widgetValue}>{triviaProgress}%</Text>
          ) : (
            <Text style={styles.widgetValue}>{demoStats?.triviaAccuracy}%</Text>
          )}
          <Text style={styles.widgetLabel}>
            {isAuthenticated ? "trivia rounds revealed" : "trivia accuracy"}
          </Text>
          <View style={styles.miniTrack}>
            <View
              style={[
                styles.miniFill,
                {
                  width: `${isAuthenticated ? triviaProgress : demoStats?.triviaAccuracy ?? 0}%`,
                  backgroundColor: colors.purple,
                },
              ]}
            />
          </View>
          <Pressable onPress={() => onNavigate("chat")} style={styles.widgetLink}>
            <Text style={[styles.widgetLinkText, { color: colors.purple }]}>
              {isAuthenticated
                ? `${liveStats?.triviaRounds ?? 0} questions shared`
                : "Keep discovering"}
            </Text>
            <Ionicons name="arrow-forward" size={12} color={colors.purple} />
          </Pressable>
        </View>
      </View>

      <View style={styles.checkinCard}>
        <View style={styles.checkinIllustration}>
          <Ionicons name="chatbubble-ellipses" size={22} color={colors.pink} />
          <View style={styles.checkinSparkle}>
            <Ionicons name="sparkles" size={10} color={colors.purple} />
          </View>
        </View>
        <View style={styles.checkinCopy}>
          <Text style={styles.checkinKicker}>YOUR WEEKLY PAUSE</Text>
          <Text style={styles.checkinTitle}>
            {isAuthenticated
              ? weeklyCheckInQuery.isError
                ? "Your check-in is unavailable."
                : weeklyCheckInQuery.isLoading
                  ? "Opening your weekly pause…"
                  : weeklyCheckInQuery.data?.completedAt
                    ? "You made space for each other."
                    : weeklyCheckInQuery.data?.mySubmittedAt
                      ? `Waiting for ${coupleInfo?.partner_name ?? "your person"}`
                      : weeklyCheckInQuery.data?.partnerSubmitted
                        ? "Your partner is ready."
                        : "How connected did you feel?"
              : checkIn
                ? "You made space for each other."
                : "How connected did you feel?"}
          </Text>
          <Text style={styles.checkinText}>
            {isAuthenticated
              ? weeklyCheckInQuery.isError
                ? "Your private check-in could not be loaded."
                : weeklyCheckInQuery.isLoading
                  ? "Getting this week's questions ready."
                  : weeklyCheckInQuery.data?.completedAt
                    ? `Your answers are revealed · +${weeklyCheckInQuery.data.completionXp} XP each.`
                    : weeklyCheckInQuery.data?.mySubmittedAt
                      ? "Your answers stay private until your partner checks in too."
                      : weeklyCheckInQuery.data?.partnerSubmitted
                        ? "Share your answers to reveal both together."
                        : "A few thoughtful minutes can make a big difference."
              : checkIn
                ? "Your check-in is complete. Come back next week."
                : "A few thoughtful minutes can make a big difference."}
          </Text>
          {isAuthenticated && weeklyCheckInQuery.isError ? (
            <Pressable
              onPress={() => void weeklyCheckInQuery.refetch()}
              style={styles.checkinButton}
            >
              <Text style={styles.checkinButtonText}>Try again</Text>
              <Ionicons name="refresh" size={13} color={colors.white} />
            </Pressable>
          ) : isAuthenticated &&
            weeklyCheckInQuery.data?.mySubmittedAt &&
            !weeklyCheckInQuery.data.completedAt ? (
            <Pressable
              onPress={() => onNavigate("chat")}
              style={styles.checkinButton}
            >
              <Text style={styles.checkinButtonText}>Nudge in chat</Text>
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={13}
                color={colors.white}
              />
            </Pressable>
          ) : isAuthenticated && !weeklyCheckInQuery.data?.completedAt ? (
            <Pressable
              onPress={() => onNavigate("checkin")}
              style={styles.checkinButton}
              disabled={weeklyCheckInQuery.isLoading}
            >
              <Text style={styles.checkinButtonText}>
                {weeklyCheckInQuery.data?.partnerSubmitted
                  ? "Share your answers"
                  : "Check in together"}
              </Text>
              <Ionicons name="arrow-forward" size={13} color={colors.white} />
            </Pressable>
          ) : !isAuthenticated && !checkIn ? (
            <Pressable
              onPress={() => onNavigate("checkin")}
              style={styles.checkinButton}
            >
              <Text style={styles.checkinButtonText}>Check in together</Text>
              <Ionicons name="arrow-forward" size={13} color={colors.white} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.activitySummary}>
        <View style={styles.activitySummaryIcon}>
          <Ionicons name="chatbubbles" size={16} color={colors.pink} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.activitySummaryTitle}>Little moments add up</Text>
          <Text style={styles.activitySummaryCopy}>
            {isAuthenticated
              ? liveStats?.recentActivity ?? "Your connection, one day at a time"
              : demoStats?.recentActivity ?? "Your connection, one day at a time"}
          </Text>
        </View>
        <Text style={styles.activityCount}>
          {isAuthenticated
            ? liveStats?.weeklyActivities ?? "—"
            : demoStats?.weeklyActivities ?? "—"}
        </Text>
      </View>

      {(!isAuthenticated ||
        (liveStats &&
          (liveStats.totalGoals > 0 || liveStats.triviaRounds > 0))) && (
        <View style={styles.badgesRow}>
          <Text style={styles.sectionTitle}>Little milestones</Text>
          <View style={styles.badges}>
            {(!isAuthenticated || (liveStats?.totalGoals ?? 0) > 0) && (
              <View style={styles.badge}>
                <View style={[styles.badgeIcon, { backgroundColor: colors.blush }]}>
                  <Ionicons name="flag" size={17} color={colors.pink} />
                </View>
                <Text style={styles.badgeName}>First goal</Text>
              </View>
            )}
            {!isAuthenticated && (
              <View style={styles.badge}>
                <View style={[styles.badgeIcon, { backgroundColor: "#FFF5E8" }]}>
                  <Ionicons name="flame" size={17} color="#E5A94F" />
                </View>
                <Text style={styles.badgeName}>7 day streak</Text>
              </View>
            )}
            {(!isAuthenticated || (liveStats?.triviaRounds ?? 0) > 0) && (
              <View style={styles.badge}>
                <View style={[styles.badgeIcon, { backgroundColor: colors.lilac }]}>
                  <Ionicons name="sparkles" size={17} color={colors.purple} />
                </View>
                <Text style={styles.badgeName}>Trivia fans</Text>
              </View>
            )}
          </View>
        </View>
      )}
      {!isAuthenticated && (
        <Pressable
          onPress={resetDemo}
          style={styles.resetButton}
          accessibilityRole="button"
        >
          <Text style={styles.resetText}>Start over with the demo</Text>
        </Pressable>
      )}
      <Text style={styles.footerNote}>
        Little prompts, never pressure. Your space is just for you and {coupleInfo?.partner_name ?? partnerProfile?.name ?? "your person"}.
      </Text>
      {!isAuthenticated && (
        <NotificationsSheet
          visible={notificationsVisible}
          onClose={() => setNotificationsVisible(false)}
          partnerName={partnerProfile?.name ?? "your person"}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: 20, paddingTop: 17, paddingBottom: 25 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 17,
  },
  eyebrow: { color: colors.pink, fontFamily: font.bold, fontSize: 9, letterSpacing: 1.3 },
  title: { color: colors.ink, fontFamily: font.bold, fontSize: 29, letterSpacing: -0.8, marginTop: 3 },
  notificationButton: {
    width: 41,
    height: 41,
    borderRadius: 15,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  notificationDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    position: "absolute",
    right: 9,
    top: 8,
    backgroundColor: colors.pink,
  },
  streakCard: {
    minHeight: 135,
    borderRadius: 22,
    backgroundColor: "#3D3040",
    padding: 17,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
    marginBottom: 12,
  },
  streakGlow: {
    position: "absolute",
    right: -41,
    top: -80,
    width: 205,
    height: 205,
    borderRadius: 103,
    backgroundColor: "#60465B",
  },
  streakText: { flex: 1 },
  streakEyebrow: { color: "#E9C9D7", fontFamily: font.bold, fontSize: 8, letterSpacing: 1.05 },
  streakNumberRow: { flexDirection: "row", alignItems: "center", marginTop: 2 },
  streakNumber: { color: colors.white, fontFamily: font.bold, fontSize: 47, letterSpacing: -2 },
  streakDays: { color: "#F5DCE6", fontFamily: font.semiBold, fontSize: 16, marginLeft: 5, marginTop: 11 },
  streakCaption: { color: "#E9DCE4", fontFamily: font.medium, fontSize: 10, marginTop: -1 },
  streakBadge: {
    width: 54,
    height: 62,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  bestLabel: { color: "#E6D6DF", fontFamily: font.bold, fontSize: 7, letterSpacing: 1, marginTop: 3 },
  bestValue: { color: colors.white, fontFamily: font.bold, fontSize: 15, marginTop: 1 },
  dashboardError: {
    backgroundColor: "#FFF1F1",
    borderRadius: 13,
    padding: 12,
    marginBottom: 15,
  },
  dashboardErrorText: { color: "#A13C49", fontFamily: font.medium, fontSize: 10 },
  dashboardRetry: {
    color: colors.pinkDark,
    fontFamily: font.bold,
    fontSize: 10,
    marginTop: 7,
  },
  levelCard: {
    backgroundColor: colors.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 22,
  },
  levelHeading: { flexDirection: "row", alignItems: "center", gap: 9 },
  levelIcon: {
    width: 39,
    height: 39,
    borderRadius: 14,
    backgroundColor: colors.lilac,
    alignItems: "center",
    justifyContent: "center",
  },
  levelKicker: { color: colors.muted, fontFamily: font.bold, fontSize: 8, letterSpacing: 1 },
  levelName: { color: colors.ink, fontFamily: font.bold, fontSize: 13, marginTop: 2 },
  xpPill: {
    flexDirection: "row",
    gap: 4,
    alignItems: "center",
    backgroundColor: colors.lilac,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },
  xpText: { color: colors.purple, fontFamily: font.bold, fontSize: 9 },
  levelProgressTrack: { height: 5, borderRadius: 3, backgroundColor: "#F1ECF5", marginTop: 13, overflow: "hidden" },
  levelProgressFill: { height: "100%", backgroundColor: colors.purple, borderRadius: 3 },
  levelProgressMeta: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  levelMetaText: { color: colors.muted, fontFamily: font.medium, fontSize: 8 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  sectionTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 16 },
  sectionNote: { color: colors.muted, fontFamily: font.bold, fontSize: 8, letterSpacing: 1 },
  widgetGrid: { flexDirection: "row", gap: 10, marginBottom: 12 },
  widget: {
    flex: 1,
    minHeight: 153,
    borderRadius: 18,
    padding: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  widgetGoals: { backgroundColor: "#FAFFFB" },
  widgetTrivia: { backgroundColor: "#FBFAFF" },
  widgetTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  widgetIcon: { width: 31, height: 31, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  widgetTrend: { color: colors.success, fontFamily: font.bold, fontSize: 15 },
  widgetValue: { color: colors.ink, fontFamily: font.bold, fontSize: 27, marginTop: 8, letterSpacing: -0.5 },
  widgetLabel: { color: colors.body, fontFamily: font.medium, fontSize: 9, marginTop: -1 },
  widgetError: { color: colors.muted, fontFamily: font.bold, fontSize: 14, marginTop: 10 },
  miniTrack: { height: 4, backgroundColor: "#EDE9ED", borderRadius: 2, marginTop: 9, overflow: "hidden" },
  miniFill: { height: "100%", borderRadius: 2 },
  widgetLink: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 9 },
  widgetLinkText: { color: colors.success, fontFamily: font.bold, fontSize: 8 },
  checkinCard: {
    backgroundColor: "#FFF1F6",
    borderRadius: 19,
    padding: 14,
    flexDirection: "row",
    gap: 12,
    marginBottom: 10,
  },
  checkinIllustration: {
    width: 47,
    height: 47,
    borderRadius: 16,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkinSparkle: { position: "absolute", right: 4, top: 3 },
  checkinCopy: { flex: 1 },
  checkinKicker: { color: colors.pink, fontFamily: font.bold, fontSize: 8, letterSpacing: 1 },
  checkinTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 13, marginTop: 4 },
  checkinText: { color: colors.body, fontFamily: font.medium, fontSize: 9, lineHeight: 14, marginTop: 4 },
  checkinButton: {
    alignSelf: "flex-start",
    backgroundColor: colors.pink,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 10,
  },
  checkinButtonText: { color: colors.white, fontFamily: font.bold, fontSize: 9 },
  activitySummary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.white,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 21,
  },
  activitySummaryIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.blush, alignItems: "center", justifyContent: "center" },
  activitySummaryTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 10 },
  activitySummaryCopy: { color: colors.muted, fontFamily: font.medium, fontSize: 9, marginTop: 3 },
  activityCount: { color: colors.pink, fontFamily: font.bold, fontSize: 18, marginRight: 4 },
  badgesRow: { marginBottom: 15 },
  badges: { flexDirection: "row", justifyContent: "space-between", marginTop: 11 },
  badge: { alignItems: "center", gap: 5 },
  badgeIcon: { width: 44, height: 44, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  badgeName: { color: colors.body, fontFamily: font.semiBold, fontSize: 8 },
  resetButton: { alignSelf: "center", paddingVertical: 7 },
  resetText: { color: colors.pinkDark, fontFamily: font.semiBold, fontSize: 10, textDecorationLine: "underline" },
  footerNote: { color: colors.muted, fontFamily: font.medium, fontSize: 9, lineHeight: 14, textAlign: "center", paddingHorizontal: 18, marginTop: 4 },
});
