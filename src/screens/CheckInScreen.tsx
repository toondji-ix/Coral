import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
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
import { CheckInAnswers } from "../types";

const feelingLabels = ["Not much", "A little", "Okay", "Close", "So close"];

function AnswerCard({
  name,
  answers,
  mine,
}: {
  name: string;
  answers: CheckInAnswers;
  mine: boolean;
}) {
  return (
    <View style={[styles.answerCard, mine ? styles.myAnswer : styles.partnerAnswer]}>
      <View style={styles.answerHeader}>
        <View style={[styles.answerAvatar, mine ? styles.myAvatar : styles.partnerAvatar]}>
          <Text style={[styles.answerInitial, !mine && { color: colors.purple }]}>
            {name.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <Text style={styles.answerName}>{name}</Text>
        <View style={styles.connectionBadge}>
          <Ionicons name="heart" size={10} color={colors.pink} />
          <Text style={styles.connectionValue}>{answers.connection}/5</Text>
        </View>
      </View>
      <Text style={styles.answerPrompt}>A LITTLE HIGHLIGHT</Text>
      <Text style={styles.answerCopy}>{answers.wentWell}</Text>
      <Text style={styles.answerPrompt}>ONE THING TO NURTURE</Text>
      <Text style={styles.answerCopy}>{answers.improve}</Text>
    </View>
  );
}

export function CheckInScreen() {
  const [connection, setConnection] = useState(4);
  const [wentWell, setWentWell] = useState("");
  const [improve, setImprove] = useState("");
  const profile = useBondStore((state) => state.profile);
  const partnerProfile = useBondStore((state) => state.partnerProfile);
  const couple = useBondStore((state) => state.couple);
  const checkIn = useBondStore((state) => state.checkIn);
  const completeCheckIn = useBondStore((state) => state.completeCheckIn);
  const awardXp = useBondStore((state) => state.awardXp);
  const recordActivity = useBondStore((state) => state.recordActivity);
  const addMessage = useBondStore((state) => state.addMessage);
  const firstName = profile?.name.split(" ")[0] || "You";
  const partnerName = partnerProfile?.name ?? "your person";
  const canSubmit = wentWell.trim().length > 0 && improve.trim().length > 0;

  const submitCheckIn = async () => {
    if (!canSubmit || checkIn) return;
    const answers: CheckInAnswers = {
      connection,
      wentWell: wentWell.trim(),
      improve: improve.trim(),
    };
    completeCheckIn(answers);
    awardXp(20);
    recordActivity();
    const message = await mockApi.createMessage(
      couple?.id ?? mockIds.couple,
      profile?.id ?? mockIds.user,
      "CHECKIN",
      { text: "You both made space for a weekly check-in.", completed: true },
    );
    addMessage(message);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.top}>
          <View style={styles.topIcon}>
            <Ionicons name="heart" size={19} color={colors.pink} />
          </View>
          <Text style={styles.topLabel}>A MOMENT FOR YOU TWO</Text>
          <View style={{ flex: 1 }} />
          <Text style={styles.weekLabel}>THIS WEEK</Text>
        </View>
        {checkIn ? (
          <>
            <Text style={styles.eyebrow}>THANKS FOR SHOWING UP</Text>
            <Text style={styles.title}>Look what you{"\n"}shared.</Text>
            <Text style={styles.description}>
              Honest little moments help you find your way back to each other.
            </Text>
            <View style={styles.revealBanner}>
              <Ionicons name="lock-open" size={16} color={colors.success} />
              <Text style={styles.revealText}>You both checked in · +20 XP</Text>
              <Ionicons name="sparkles" size={15} color={colors.purple} />
            </View>
            <AnswerCard name={firstName} answers={checkIn.yourAnswers} mine />
            <AnswerCard name={partnerName} answers={checkIn.partnerAnswers} mine={false} />
            <View style={styles.gentleNote}>
              <Ionicons name="chatbubbles-outline" size={16} color={colors.purple} />
              <Text style={styles.gentleNoteText}>
                Keep the conversation going in your shared chat.
              </Text>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.eyebrow}>NO PERFECT ANSWERS HERE</Text>
            <Text style={styles.title}>How connected{"\n"}did you feel?</Text>
            <Text style={styles.description}>
              Take a breath, think about this week, then answer in your own words.
            </Text>
            <View style={styles.questionCard}>
              <Text style={styles.questionNumber}>01 / 03</Text>
              <Text style={styles.questionTitle}>
                How connected did you feel this week?
              </Text>
              <View style={styles.ratingRow}>
                {feelingLabels.map((label, index) => {
                  const value = index + 1;
                  const selected = connection === value;
                  return (
                    <Pressable
                      key={label}
                      onPress={() => setConnection(value)}
                      style={styles.ratingItem}
                      accessibilityRole="button"
                      accessibilityLabel={`${value}: ${label}`}
                      accessibilityState={{ selected }}
                    >
                      <View style={[styles.ratingCircle, selected && styles.ratingSelected]}>
                        <Text style={[styles.ratingHeart, selected && styles.ratingHeartSelected]}>
                          {value < 3 ? "♡" : "♥"}
                        </Text>
                      </View>
                      <Text style={[styles.ratingLabel, selected && styles.ratingLabelSelected]}>
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={styles.questionCard}>
              <Text style={styles.questionNumber}>02 / 03</Text>
              <Text style={styles.questionTitle}>What went well between you?</Text>
              <TextInput
                value={wentWell}
                onChangeText={setWentWell}
                placeholder="A moment you want to remember…"
                placeholderTextColor={colors.muted}
                style={styles.answerInput}
                multiline
                accessibilityLabel="What went well this week"
              />
            </View>
            <View style={styles.questionCard}>
              <Text style={styles.questionNumber}>03 / 03</Text>
              <Text style={styles.questionTitle}>What could feel even better?</Text>
              <TextInput
                value={improve}
                onChangeText={setImprove}
                placeholder="Something to try together next week…"
                placeholderTextColor={colors.muted}
                style={styles.answerInput}
                multiline
                accessibilityLabel="What you would like to improve"
              />
            </View>
            <View style={styles.reassurance}>
              <Ionicons name="lock-closed-outline" size={14} color={colors.purple} />
              <Text style={styles.reassuranceText}>
                {partnerName}'s answers stay private until you both check in.
              </Text>
            </View>
            <Pressable
              onPress={submitCheckIn}
              disabled={!canSubmit}
              style={[styles.submitButton, !canSubmit && styles.submitDisabled]}
            >
              <Text style={styles.submitText}>Share & reveal together · 20 XP</Text>
              <Ionicons name="arrow-forward" size={16} color={colors.white} />
            </Pressable>
            <Text style={styles.demoNote}>
              Demo mode: {partnerName}'s sample answers are revealed when you submit.
            </Text>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { paddingHorizontal: 21, paddingTop: 17, paddingBottom: 27 },
  top: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 28 },
  topIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.blush, alignItems: "center", justifyContent: "center" },
  topLabel: { color: colors.ink, fontFamily: font.bold, fontSize: 9, letterSpacing: 1 },
  weekLabel: { color: colors.pink, fontFamily: font.bold, fontSize: 8, letterSpacing: 1 },
  eyebrow: { color: colors.pink, fontFamily: font.bold, fontSize: 9, letterSpacing: 1.2 },
  title: { color: colors.ink, fontFamily: font.bold, fontSize: 33, lineHeight: 37, letterSpacing: -1, marginTop: 8 },
  description: { color: colors.body, fontFamily: font.medium, fontSize: 12, lineHeight: 18, marginTop: 8, maxWidth: 300 },
  questionCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    padding: 14,
    marginTop: 13,
  },
  questionNumber: { color: colors.pink, fontFamily: font.bold, fontSize: 8, letterSpacing: 1.1 },
  questionTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 14, lineHeight: 19, marginTop: 6 },
  ratingRow: { flexDirection: "row", justifyContent: "space-between", marginTop: 13 },
  ratingItem: { alignItems: "center", width: "19%" },
  ratingCircle: {
    width: 37,
    height: 37,
    borderRadius: 14,
    backgroundColor: "#F8F3F6",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
  },
  ratingSelected: { backgroundColor: colors.blush, borderColor: "#FFC8D8" },
  ratingHeart: { color: "#C9B9C2", fontSize: 18 },
  ratingHeartSelected: { color: colors.pink },
  ratingLabel: { color: colors.muted, fontFamily: font.medium, fontSize: 7, marginTop: 5 },
  ratingLabelSelected: { color: colors.pinkDark, fontFamily: font.bold },
  answerInput: {
    minHeight: 68,
    backgroundColor: colors.canvas,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingTop: 10,
    marginTop: 10,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 11,
    lineHeight: 16,
    textAlignVertical: "top",
  },
  reassurance: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 14 },
  reassuranceText: { color: colors.muted, fontFamily: font.medium, fontSize: 9 },
  submitButton: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.pink,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 14,
  },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: colors.white, fontFamily: font.bold, fontSize: 11 },
  demoNote: { color: colors.muted, fontFamily: font.medium, fontSize: 9, textAlign: "center", marginTop: 10 },
  revealBanner: {
    backgroundColor: "#EFFAF3",
    borderRadius: 13,
    paddingHorizontal: 11,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 18,
    marginBottom: 12,
  },
  revealText: { color: colors.success, fontFamily: font.bold, fontSize: 10, flex: 1 },
  answerCard: { backgroundColor: colors.white, borderRadius: 18, padding: 14, marginTop: 10, borderWidth: 1 },
  myAnswer: { borderColor: "#FFDCE6" },
  partnerAnswer: { borderColor: "#E6E0FF" },
  answerHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 13 },
  answerAvatar: { width: 31, height: 31, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  myAvatar: { backgroundColor: colors.blush },
  partnerAvatar: { backgroundColor: colors.lilac },
  answerInitial: { color: colors.pinkDark, fontFamily: font.bold, fontSize: 12 },
  answerName: { color: colors.ink, fontFamily: font.bold, fontSize: 12, flex: 1 },
  connectionBadge: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.blush, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9 },
  connectionValue: { color: colors.pinkDark, fontFamily: font.bold, fontSize: 9 },
  answerPrompt: { color: colors.muted, fontFamily: font.bold, fontSize: 7, letterSpacing: 1, marginTop: 3 },
  answerCopy: { color: colors.body, fontFamily: font.medium, fontSize: 11, lineHeight: 16, marginTop: 4, marginBottom: 7 },
  gentleNote: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 17, paddingHorizontal: 4 },
  gentleNoteText: { color: colors.purple, fontFamily: font.semiBold, fontSize: 10 },
});
