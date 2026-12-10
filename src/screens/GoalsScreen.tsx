import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { mockApi, mockIds } from "../services/mockApi";
import { useBondStore } from "../store/useBondStore";
import { colors, font } from "../theme";
import { DuoGoal } from "../types";

function GoalCard({
  goal,
  onProgress,
  onPause,
  onComplete,
}: {
  goal: DuoGoal;
  onProgress: () => void;
  onPause: () => void;
  onComplete: () => void;
}) {
  const completed = goal.status === "Completed";
  const dueDate = new Date(`${goal.target_date}T12:00:00`).toLocaleDateString(
    [],
    { month: "short", day: "numeric" },
  );
  return (
    <View style={[styles.goalCard, completed && styles.goalCardComplete]}>
      <View style={styles.cardTop}>
        <View
          style={[
            styles.goalIcon,
            completed ? styles.completedIcon : styles.activeIcon,
          ]}
        >
          <Ionicons
            name={completed ? "checkmark" : "flag"}
            size={18}
            color={completed ? colors.success : colors.pink}
          />
        </View>
        <View style={styles.goalTitleWrap}>
          <Text style={styles.goalTitle}>{goal.title}</Text>
          <Text style={styles.goalDescription}>{goal.description}</Text>
        </View>
        <Pressable onPress={onPause} hitSlop={9} accessibilityLabel="Pause or resume goal">
          <Ionicons
            name={goal.status === "Paused" ? "play-circle-outline" : "ellipsis-horizontal"}
            size={21}
            color={colors.muted}
          />
        </Pressable>
      </View>
      <View style={styles.progressMeta}>
        <Text style={styles.progressPercent}>{goal.progress}%</Text>
        <Text style={styles.dueDate}>
          {completed ? "You did it together" : `Aiming for ${dueDate}`}
        </Text>
      </View>
      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${goal.progress}%`,
              backgroundColor: completed ? colors.success : colors.pink,
            },
          ]}
        />
      </View>
      {!completed && (
        <View style={styles.goalActions}>
          <Pressable onPress={onProgress} style={styles.progressButton}>
            <Ionicons name="add" size={16} color={colors.pink} />
            <Text style={styles.progressButtonText}>Update progress</Text>
          </Pressable>
          <Pressable onPress={onComplete} style={styles.completeButton}>
            <Text style={styles.completeButtonText}>Complete</Text>
          </Pressable>
        </View>
      )}
      {goal.status === "Paused" && (
        <View style={styles.pausedLabel}>
          <Ionicons name="pause-circle-outline" size={13} color={colors.muted} />
          <Text style={styles.pausedText}>Paused for now</Text>
        </View>
      )}
    </View>
  );
}

export function GoalsScreen() {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const goals = useBondStore((state) => state.goals);
  const couple = useBondStore((state) => state.couple);
  const profile = useBondStore((state) => state.profile);
  const addGoal = useBondStore((state) => state.addGoal);
  const updateGoal = useBondStore((state) => state.updateGoal);
  const addMessage = useBondStore((state) => state.addMessage);
  const awardXp = useBondStore((state) => state.awardXp);
  const activeGoals = goals.filter((goal) => goal.status !== "Completed");
  const completedGoals = goals.filter((goal) => goal.status === "Completed");

  const createGoal = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      const goal = await mockApi.createGoal(
        couple?.id ?? mockIds.couple,
        title.trim(),
        description.trim() || "A little thing to work toward together",
        "2026-12-31",
      );
      addGoal(goal);
      awardXp(15);
      const message = await mockApi.createMessage(
        couple?.id ?? mockIds.couple,
        profile?.id ?? mockIds.user,
        "GOAL",
        {
          title: goal.title,
          description: goal.description,
          progress: goal.progress,
        },
      );
      addMessage(message);
      setTitle("");
      setDescription("");
      setAdding(false);
    } finally {
      setSaving(false);
    }
  };

  const completeGoal = (goal: DuoGoal) => {
    if (goal.status === "Completed") return;
    updateGoal(goal.id, { status: "Completed", progress: 100 });
    awardXp(50);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>SMALL STEPS, SHARED</Text>
          <Text style={styles.title}>Our goals</Text>
        </View>
        <View style={styles.headerBadge}>
          <Ionicons name="people" size={15} color={colors.purple} />
          <Text style={styles.headerBadgeText}>Just us</Text>
        </View>
      </View>
      <View style={styles.heroCard}>
        <View style={styles.heroOrb}>
          <Ionicons name="sparkles" size={23} color={colors.purple} />
        </View>
        <View style={styles.heroCopy}>
          <Text style={styles.heroTitle}>A plan is sweeter together.</Text>
          <Text style={styles.heroText}>
            Celebrate the little wins on the way to your big ones.
          </Text>
        </View>
      </View>
      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>In progress</Text>
        <Text style={styles.countText}>{activeGoals.length} goals</Text>
      </View>
      {activeGoals.length === 0 && (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>A fresh page, together</Text>
          <Text style={styles.emptyText}>Add a shared goal to start dreaming up your next little adventure.</Text>
        </View>
      )}
      {activeGoals.map((goal) => (
        <GoalCard
          key={goal.id}
          goal={goal}
          onProgress={() =>
            updateGoal(goal.id, { progress: Math.min(goal.progress + 10, 100) })
          }
          onPause={() =>
            updateGoal(goal.id, {
              status: goal.status === "Paused" ? "Active" : "Paused",
            })
          }
          onComplete={() => completeGoal(goal)}
        />
      ))}
      {adding ? (
        <View style={styles.addForm}>
          <View style={styles.addFormHeading}>
            <Text style={styles.addFormTitle}>Dream up a goal</Text>
            <Pressable onPress={() => setAdding(false)} hitSlop={10}>
              <Ionicons name="close" size={20} color={colors.muted} />
            </Pressable>
          </View>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="What would you love to do together?"
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel="Goal title"
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="A small next step (optional)"
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel="Goal description"
          />
          <Pressable
            onPress={createGoal}
            disabled={!title.trim() || saving}
            style={[
              styles.addGoalButton,
              (!title.trim() || saving) && styles.buttonDisabled,
            ]}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <>
                <Text style={styles.addGoalText}>Add to our goals · 15 XP</Text>
                <Ionicons name="arrow-forward" size={15} color={colors.white} />
              </>
            )}
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => setAdding(true)} style={styles.newGoalButton}>
          <View style={styles.newGoalIcon}>
            <Ionicons name="add" size={21} color={colors.pink} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.newGoalTitle}>Add a duo goal</Text>
            <Text style={styles.newGoalCopy}>Something you want to do, be, or become</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
      )}
      {completedGoals.length > 0 && (
        <>
          <View style={[styles.sectionHeading, { marginTop: 24 }]}>
            <Text style={styles.sectionTitle}>Little wins</Text>
            <Ionicons name="sparkles" size={16} color="#E5A94F" />
          </View>
          {completedGoals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              onProgress={() => undefined}
              onPause={() => undefined}
              onComplete={() => undefined}
            />
          ))}
        </>
      )}
      <Text style={styles.footerNote}>
        Goals you create appear in your shared chat, where the good stuff happens.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: 20, paddingTop: 17, paddingBottom: 28 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 17,
  },
  eyebrow: {
    color: colors.pink,
    fontFamily: font.bold,
    fontSize: 9,
    letterSpacing: 1.4,
  },
  title: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 29,
    letterSpacing: -0.8,
    marginTop: 3,
  },
  headerBadge: {
    height: 31,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: 11,
    backgroundColor: colors.lilac,
  },
  headerBadgeText: { color: colors.purple, fontFamily: font.bold, fontSize: 10 },
  heroCard: {
    backgroundColor: "#F1EDFF",
    minHeight: 105,
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 22,
  },
  heroOrb: {
    width: 48,
    height: 48,
    borderRadius: 17,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  heroCopy: { flex: 1 },
  heroTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 13 },
  heroText: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  sectionHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 17 },
  countText: { color: colors.muted, fontFamily: font.semiBold, fontSize: 10 },
  goalCard: {
    backgroundColor: colors.white,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
    marginBottom: 10,
  },
  goalCardComplete: { borderColor: "#E1EFE5" },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  goalIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  activeIcon: { backgroundColor: colors.blush },
  completedIcon: { backgroundColor: "#EFFAF3" },
  goalTitleWrap: { flex: 1 },
  goalTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 13 },
  goalDescription: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 10,
    marginTop: 3,
  },
  progressMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 7,
  },
  progressPercent: { color: colors.ink, fontFamily: font.bold, fontSize: 11 },
  dueDate: { color: colors.muted, fontFamily: font.medium, fontSize: 9 },
  progressTrack: {
    height: 6,
    borderRadius: 4,
    backgroundColor: "#F5EFF2",
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 4 },
  goalActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
  },
  progressButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingVertical: 4,
  },
  progressButtonText: { color: colors.pinkDark, fontFamily: font.bold, fontSize: 10 },
  completeButton: {
    borderRadius: 10,
    backgroundColor: "#F0FAF3",
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  completeButtonText: { color: colors.success, fontFamily: font.bold, fontSize: 9 },
  pausedLabel: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 9 },
  pausedText: { color: colors.muted, fontFamily: font.semiBold, fontSize: 9 },
  newGoalButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: "#F4D9E2",
    borderStyle: "dashed",
    borderRadius: 17,
    padding: 12,
    gap: 10,
    marginTop: 2,
  },
  newGoalIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: colors.blush,
    alignItems: "center",
    justifyContent: "center",
  },
  newGoalTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 11 },
  newGoalCopy: { color: colors.muted, fontFamily: font.medium, fontSize: 9, marginTop: 3 },
  addForm: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    marginTop: 3,
  },
  addFormHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 11,
  },
  addFormTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 14 },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.canvas,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 11,
    paddingHorizontal: 11,
    marginBottom: 8,
  },
  addGoalButton: {
    height: 43,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: colors.pink,
    borderRadius: 13,
    marginTop: 3,
  },
  addGoalText: { color: colors.white, fontFamily: font.bold, fontSize: 11 },
  buttonDisabled: { opacity: 0.52 },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    marginBottom: 12,
  },
  emptyTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 13 },
  emptyText: { color: colors.body, fontFamily: font.medium, fontSize: 11, lineHeight: 16, marginTop: 6 },
  footerNote: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
    paddingHorizontal: 20,
    marginTop: 17,
  },
});
