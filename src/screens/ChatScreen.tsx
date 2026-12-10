import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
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
import { BondMessage, MessageContent, MessageType } from "../types";
import { NotificationsSheet } from "../components/NotificationsSheet";

type ComposerKind = "trivia" | "goal" | "appreciation" | "checkin";

const categories = [
  "Favorites",
  "Childhood",
  "Dreams",
  "Relationship",
  "Lifestyle",
  "Custom",
];

function messageText(message: BondMessage) {
  return String(message.content.text ?? "");
}

function MessageCard({
  message,
  mine,
  partnerName,
  onReact,
  onReveal,
}: {
  message: BondMessage;
  mine: boolean;
  partnerName: string;
  onReact: () => void;
  onReveal: () => void;
}) {
  if (message.message_type === "SYSTEM") {
    return (
      <View style={styles.systemRow}>
        <View style={styles.systemLine} />
        <Text style={styles.systemText}>{messageText(message)}</Text>
        <View style={styles.systemLine} />
      </View>
    );
  }

  if (message.message_type === "TRIVIA") {
    const answered = message.content.status === "answered";
    const revealed = message.content.status === "revealed";
    return (
      <View style={[styles.activityCard, mine ? styles.myActivity : styles.theirActivity]}>
        <View style={styles.activityTop}>
          <View style={styles.activityIcon}>
            <Ionicons name="sparkles" size={16} color={colors.purple} />
          </View>
          <Text style={styles.activityType}>A LITTLE TRIVIA</Text>
          <Text style={styles.category}>{String(message.content.category ?? "Dreams")}</Text>
        </View>
        <Text style={styles.activityQuestion}>
          {String(message.content.question ?? "What makes you feel most at home?")}
        </Text>
        {revealed ? (
          <View style={styles.answerReveal}>
            <Text style={styles.answerLabel}>THE ANSWER</Text>
            <Text style={styles.answerText}>
              {String(message.content.answer ?? "A little time together")}
            </Text>
            <Text style={styles.xpLabel}>+10 XP · NICE KNOWING EACH OTHER</Text>
          </View>
        ) : answered ? (
          <View style={styles.partnerAnswered}>
            <Text style={styles.partnerAnswerText}>
              {partnerName} answered: “{String(message.content.partner_answer ?? "Something lovely")}”
            </Text>
            {mine && (
              <Pressable onPress={onReveal} style={styles.revealButton}>
                <Text style={styles.revealButtonText}>Reveal the answer</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.white} />
              </Pressable>
            )}
          </View>
        ) : (
          <View style={styles.waitingAnswer}>
            <ActivityIndicator size="small" color={colors.purple} />
            <Text style={styles.waitingText}>Waiting for {partnerName}…</Text>
          </View>
        )}
        {message.reaction && (
          <View style={styles.activityReaction}>
            <Text style={{ fontSize: 12 }}>❤️</Text>
          </View>
        )}
      </View>
    );
  }

  if (message.message_type === "GOAL") {
    return (
      <View style={[styles.activityCard, styles.goalMessageCard, mine ? styles.myActivity : styles.theirActivity]}>
        <View style={styles.activityTop}>
          <View style={[styles.activityIcon, { backgroundColor: "#EFFAF3" }]}>
            <Ionicons name="flag" size={15} color={colors.success} />
          </View>
          <Text style={[styles.activityType, { color: colors.success }]}>DUOGOAL</Text>
        </View>
        <Text style={styles.activityQuestion}>{String(message.content.title ?? "A goal together")}</Text>
        <Text style={styles.activityDescription}>{String(message.content.description ?? "")}</Text>
        <View style={styles.goalProgressTrack}>
          <View
            style={[
              styles.goalProgressFill,
              { width: `${Number(message.content.progress ?? 0)}%` },
            ]}
          />
        </View>
        <Text style={styles.goalProgressCopy}>{Number(message.content.progress ?? 0)}% of the way there · together</Text>
      </View>
    );
  }

  if (message.message_type === "APPRECIATION") {
    return (
      <View style={[styles.appreciationCard, mine ? styles.myAppreciation : styles.theirAppreciation]}>
        <Text style={styles.appreciationEyebrow}>A NOTE FOR YOU</Text>
        <Text style={styles.appreciationTitle}>
          {String(message.content.title ?? "Little thing, big feeling")}
        </Text>
        <Text style={styles.appreciationText}>
          {String(message.content.text ?? "I appreciate you, always.")}
        </Text>
        <Text style={styles.appreciationEmoji}>{String(message.content.emoji ?? "💌")}</Text>
        {message.reaction && <Text style={styles.appreciationHeart}>❤️</Text>}
      </View>
    );
  }

  const text = messageText(message);
  return (
    <View style={[styles.messageRow, mine && styles.messageRowMine]}>
      {!mine && (
        <View style={styles.tinyAvatar}>
          <Text style={styles.tinyAvatarLetter}>{partnerName.slice(0, 1).toUpperCase()}</Text>
        </View>
      )}
      <View style={[styles.bubbleWrap, mine && styles.bubbleWrapMine]}>
        <Pressable
          onLongPress={onReact}
          onPress={onReact}
          accessibilityLabel="React with a heart"
          style={[styles.bubble, mine ? styles.myBubble : styles.theirBubble]}
        >
          <Text style={[styles.bubbleText, mine && styles.myBubbleText]}>{text}</Text>
        </Pressable>
        <View style={[styles.messageMeta, mine && styles.metaMine]}>
          {message.reaction && <Text style={styles.reactionPill}>❤️</Text>}
          <Text style={styles.messageTime}>
            {new Date(message.created_at).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })}
          </Text>
          {mine && message.read && (
            <Ionicons name="checkmark-done" size={13} color={colors.purple} />
          )}
        </View>
      </View>
    </View>
  );
}

export function ChatScreen() {
  const [text, setText] = useState("");
  const [composer, setComposer] = useState<ComposerKind | null>(null);
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [category, setCategory] = useState("Favorites");
  const [goalTitle, setGoalTitle] = useState("");
  const [goalDescription, setGoalDescription] = useState("");
  const [note, setNote] = useState("");
  const [posting, setPosting] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const profile = useBondStore((state) => state.profile);
  const partnerProfile = useBondStore((state) => state.partnerProfile);
  const couple = useBondStore((state) => state.couple);
  const localMessages = useBondStore((state) => state.messages);
  const addMessage = useBondStore((state) => state.addMessage);
  const updateMessage = useBondStore((state) => state.updateMessage);
  const toggleReaction = useBondStore((state) => state.toggleReaction);
  const addGoal = useBondStore((state) => state.addGoal);
  const updateGoal = useBondStore((state) => state.updateGoal);
  const awardXp = useBondStore((state) => state.awardXp);
  const recordActivity = useBondStore((state) => state.recordActivity);
  const partnerName = partnerProfile?.name ?? "your person";

  const messagesQuery = useQuery({
    queryKey: ["messages", couple?.id, partnerProfile?.id],
    queryFn: () =>
      mockApi.listMessages(
        couple?.id ?? mockIds.couple,
        partnerProfile?.id ?? mockIds.partner,
      ),
  });
  const messages = useMemo(() => {
    const merged = new Map<string, BondMessage>();
    (messagesQuery.data ?? []).forEach((item) => merged.set(item.id, item));
    localMessages.forEach((item) => merged.set(item.id, item));
    return [...merged.values()].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  }, [localMessages, messagesQuery.data]);

  const sendMutation = useMutation({
    mutationFn: (body: string) =>
      mockApi.createMessage(
        couple?.id ?? mockIds.couple,
        profile?.id ?? mockIds.user,
        "TEXT",
        { text: body },
      ),
    onSuccess: (message) => {
      addMessage(message);
      recordActivity();
      setText("");
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    },
  });

  const postMessage = async (type: MessageType, content: MessageContent) => {
    const message = await mockApi.createMessage(
      couple?.id ?? mockIds.couple,
      profile?.id ?? mockIds.user,
      type,
      content,
    );
    addMessage(message);
    recordActivity();
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    return message;
  };

  const createActivity = async () => {
    if (composer === "trivia" && question.trim() && answer.trim()) {
      setPosting(true);
      try {
        const challenge = await postMessage("TRIVIA", {
          question: question.trim(),
          answer: answer.trim(),
          category,
          difficulty: "Easy",
          status: "sent",
        });
        setComposer(null);
        setQuestion("");
        setAnswer("");
        setTimeout(() => {
          const answered: BondMessage = {
            ...challenge,
            content: {
              ...challenge.content,
              status: "answered",
              partner_answer: String(challenge.content.answer),
            },
          };
          updateMessage(challenge.id, answered);
        }, 1300);
      } finally {
        setPosting(false);
      }
    } else if (composer === "goal" && goalTitle.trim()) {
      setPosting(true);
      try {
        const goal = await mockApi.createGoal(
          couple?.id ?? mockIds.couple,
          goalTitle.trim(),
          goalDescription.trim() || "A little thing to work toward together",
          "2026-12-31",
        );
        addGoal(goal);
        awardXp(15);
        await postMessage("GOAL", {
          title: goal.title,
          description: goal.description,
          progress: goal.progress,
        });
        setComposer(null);
        setGoalTitle("");
        setGoalDescription("");
      } finally {
        setPosting(false);
      }
    } else if (composer === "appreciation" && note.trim()) {
      setPosting(true);
      try {
        await postMessage("APPRECIATION", {
          title: "Little thing, big feeling",
          text: note.trim(),
          emoji: "💌",
        });
        setComposer(null);
        setNote("");
      } finally {
        setPosting(false);
      }
    }
  };

  const revealTrivia = (message: BondMessage) => {
    if (message.content.status !== "answered") return;
    const revealed = {
      ...message,
      content: { ...message.content, status: "revealed" },
    };
    updateMessage(message.id, revealed);
    awardXp(10);
  };

  const composerLabel =
    composer === "trivia"
      ? "Ask a little question"
      : composer === "goal"
        ? "Make a goal together"
        : composer === "appreciation"
          ? "Send a little love"
          : "Weekly check-in";

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 7 : 0}
    >
      <View style={styles.header}>
        <View style={styles.headerIdentity}>
          <View style={styles.avatarPair}>
            <View style={styles.avatarAlex}>
              <Text style={styles.avatarText}>
                {profile?.name.charAt(0).toUpperCase() ?? "Y"}
              </Text>
            </View>
            <View style={styles.avatarMaya}>
              <Text style={styles.avatarTextMaya}>
                {partnerName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={styles.onlineDot} />
          </View>
          <View>
            <Text style={styles.chatTitle}>
              {profile?.name ?? "You"} <Text style={styles.titleAmp}>&</Text> {partnerName}
            </Text>
            <View style={styles.statusRow}>
              <View style={styles.statusDot} />
              <Text style={styles.statusCopy}>Your little corner of the world</Text>
            </View>
          </View>
        </View>
        <Pressable
          style={styles.headerButton}
          onPress={() => setNotificationsVisible(true)}
          accessibilityLabel="Open notifications"
        >
          <Ionicons name="notifications-outline" size={21} color={colors.ink} />
          <View style={styles.notificationDot} />
        </Pressable>
      </View>
      <View style={styles.dayMarker}>
        <View style={styles.dayLine} />
        <Text style={styles.dayText}>TODAY, A LITTLE CLOSER</Text>
        <View style={styles.dayLine} />
      </View>
      {messagesQuery.isLoading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.pink} />
        </View>
      ) : messagesQuery.isError ? (
        <View style={styles.loading}>
          <Text style={styles.emptyCopy}>Your chat couldn't load. Try again in a moment.</Text>
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          style={styles.feed}
          contentContainerStyle={styles.feedContent}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((message) => {
            const mine =
              message.sender_id === profile?.id ||
              message.sender_id === mockIds.user;
            return (
              <MessageCard
                key={message.id}
                message={message}
                mine={mine}
                partnerName={partnerName}
                onReact={() => toggleReaction(message.id)}
                onReveal={() => revealTrivia(message)}
              />
            );
          })}
          <View style={styles.typingRow}>
            <View style={styles.typingDots}>
              <View style={styles.typingDot} />
              <View style={styles.typingDot} />
              <View style={styles.typingDot} />
            </View>
            <Text style={styles.typingText}>{partnerName} is around</Text>
          </View>
        </ScrollView>
      )}
      <View style={styles.composerDock}>
        <Pressable
          style={styles.addButton}
          onPress={() => setComposer("trivia")}
          accessibilityLabel="Open shared activities"
        >
          <Ionicons name="add" size={24} color={colors.pink} />
        </Pressable>
        <View style={styles.inputWrap}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Say something lovely…"
            placeholderTextColor={colors.muted}
            style={styles.chatInput}
            onSubmitEditing={() => {
              if (text.trim()) sendMutation.mutate(text.trim());
            }}
            returnKeyType="send"
            accessibilityLabel="Write a message"
          />
          <Pressable
            style={styles.quickHeart}
            onPress={() => setComposer("appreciation")}
            accessibilityLabel="Send appreciation"
          >
            <Ionicons name="heart-outline" size={18} color={colors.pink} />
          </Pressable>
        </View>
        <Pressable
          style={[styles.sendButton, (!text.trim() || sendMutation.isPending) && styles.sendDisabled]}
          onPress={() => text.trim() && sendMutation.mutate(text.trim())}
          disabled={!text.trim() || sendMutation.isPending}
          accessibilityLabel="Send message"
        >
          {sendMutation.isPending ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <Ionicons name="arrow-up" size={20} color={colors.white} />
          )}
        </Pressable>
      </View>
      <View style={styles.activityShortcuts}>
        <Pressable onPress={() => setComposer("trivia")} style={styles.shortcut}>
          <Ionicons name="sparkles-outline" size={14} color={colors.purple} />
          <Text style={styles.shortcutText}>Trivia</Text>
        </Pressable>
        <Pressable onPress={() => setComposer("goal")} style={styles.shortcut}>
          <Ionicons name="flag-outline" size={14} color={colors.success} />
          <Text style={styles.shortcutText}>DuoGoal</Text>
        </Pressable>
        <Pressable onPress={() => setComposer("checkin")} style={styles.shortcut}>
          <Ionicons name="calendar-outline" size={14} color={colors.pink} />
          <Text style={styles.shortcutText}>Check-in</Text>
        </Pressable>
      </View>

      <Modal
        visible={composer !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setComposer(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setComposer(null)}>
          <Pressable style={styles.composerSheet} onPress={(event) => event.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetTitleRow}>
              <View>
                <Text style={styles.sheetEyebrow}>MAKE A MOMENT</Text>
                <Text style={styles.sheetTitle}>{composerLabel}</Text>
              </View>
              <Pressable onPress={() => setComposer(null)} hitSlop={12}>
                <Ionicons name="close" size={22} color={colors.body} />
              </Pressable>
            </View>
            {composer === "trivia" && (
              <>
                <Text style={styles.formLabel}>YOUR QUESTION</Text>
                <TextInput
                  value={question}
                  onChangeText={setQuestion}
                  placeholder="What always makes me smile?"
                  placeholderTextColor={colors.muted}
                  style={styles.sheetInput}
                  autoFocus
                />
                <Text style={styles.formLabel}>THE ANSWER</Text>
                <TextInput
                  value={answer}
                  onChangeText={setAnswer}
                  placeholder="Add the answer for later"
                  placeholderTextColor={colors.muted}
                  style={styles.sheetInput}
                />
                <Text style={styles.formLabel}>PICK A CATEGORY</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                  {categories.map((item) => (
                    <Pressable
                      key={item}
                      onPress={() => setCategory(item)}
                      style={[styles.choiceChip, category === item && styles.choiceChipActive]}
                    >
                      <Text style={[styles.choiceText, category === item && styles.choiceTextActive]}>{item}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}
            {composer === "goal" && (
              <>
                <Text style={styles.formLabel}>GOAL TITLE</Text>
                <TextInput
                  value={goalTitle}
                  onChangeText={setGoalTitle}
                  placeholder="A little thing to work toward"
                  placeholderTextColor={colors.muted}
                  style={styles.sheetInput}
                  autoFocus
                />
                <Text style={styles.formLabel}>WHAT DOES IT LOOK LIKE?</Text>
                <TextInput
                  value={goalDescription}
                  onChangeText={setGoalDescription}
                  placeholder="One phone-free date every week"
                  placeholderTextColor={colors.muted}
                  style={styles.sheetInput}
                />
                <Text style={styles.helperCopy}>Creating a shared goal earns you 15 XP.</Text>
              </>
            )}
            {composer === "appreciation" && (
              <>
                <Text style={styles.formLabel}>A NOTE FOR YOUR PERSON</Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Tell them the little thing you love…"
                  placeholderTextColor={colors.muted}
                  style={[styles.sheetInput, styles.noteInput]}
                  multiline
                  autoFocus
                />
              </>
            )}
            {composer === "checkin" && (
              <View style={styles.checkinTeaser}>
                <View style={styles.checkinTeaserIcon}>
                  <Ionicons name="heart" size={23} color={colors.pink} />
                </View>
                <Text style={styles.checkinTeaserTitle}>A few honest minutes, once a week.</Text>
                <Text style={styles.checkinTeaserCopy}>
                  Share how connected you felt, what went well, and one thing to make even better.
                </Text>
                <Pressable
                  onPress={() => useBondStore.getState().setScreen("checkin")}
                  style={styles.primaryAction}
                >
                  <Text style={styles.primaryActionText}>Start our check-in</Text>
                  <Ionicons name="arrow-forward" size={16} color={colors.white} />
                </Pressable>
              </View>
            )}
            {composer !== "checkin" && (
              <Pressable
                onPress={createActivity}
                disabled={posting}
                style={[styles.primaryAction, posting && { opacity: 0.7 }]}
              >
                {posting ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <>
                    <Text style={styles.primaryActionText}>
                      {composer === "trivia"
                        ? "Send to our chat"
                        : composer === "goal"
                          ? "Create our goal · 15 XP"
                          : "Send appreciation"}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color={colors.white} />
                  </>
                )}
              </Pressable>
            )}
          </Pressable>
        </Pressable>
      </Modal>
      <NotificationsSheet
        visible={notificationsVisible}
        onClose={() => setNotificationsVisible(false)}
        partnerName={partnerName}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  header: {
    paddingHorizontal: 21,
    paddingTop: 8,
    paddingBottom: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerIdentity: { flexDirection: "row", alignItems: "center", gap: 11 },
  avatarPair: { width: 55, height: 44, flexDirection: "row", alignItems: "center" },
  avatarAlex: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: "#FFE7EF",
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  avatarMaya: {
    width: 34,
    height: 34,
    borderRadius: 13,
    backgroundColor: "#EEE9FF",
    borderWidth: 2,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -14,
    marginTop: 10,
  },
  avatarText: { color: colors.pinkDark, fontFamily: font.bold, fontSize: 14 },
  avatarTextMaya: { color: colors.purple, fontFamily: font.bold, fontSize: 13 },
  onlineDot: {
    position: "absolute",
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.success,
    borderColor: colors.white,
    borderWidth: 2,
    right: 0,
    top: 0,
    zIndex: 3,
  },
  chatTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 17 },
  titleAmp: { color: colors.pink, fontFamily: font.bold },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 3 },
  statusDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.success },
  statusCopy: { color: colors.muted, fontFamily: font.medium, fontSize: 10 },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 15,
    backgroundColor: colors.canvas,
    alignItems: "center",
    justifyContent: "center",
  },
  notificationDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.pink,
    position: "absolute",
    right: 9,
    top: 8,
  },
  dayMarker: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 21,
    marginBottom: 6,
  },
  dayLine: { flex: 1, height: 1, backgroundColor: colors.line },
  dayText: {
    color: colors.muted,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 1,
  },
  feed: { flex: 1 },
  feedContent: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 12, gap: 12 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyCopy: { color: colors.body, fontFamily: font.medium, fontSize: 13 },
  systemRow: { flexDirection: "row", alignItems: "center", gap: 8, marginVertical: 2 },
  systemLine: { flex: 1, height: 1, backgroundColor: colors.line },
  systemText: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 10,
    textAlign: "center",
  },
  messageRow: { flexDirection: "row", alignItems: "flex-end", gap: 7 },
  messageRowMine: { justifyContent: "flex-end" },
  tinyAvatar: {
    width: 25,
    height: 25,
    borderRadius: 9,
    backgroundColor: "#EEE9FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 15,
  },
  tinyAvatarLetter: { color: colors.purple, fontFamily: font.bold, fontSize: 10 },
  bubbleWrap: { maxWidth: "79%" },
  bubbleWrapMine: { alignItems: "flex-end" },
  bubble: { borderRadius: 17, paddingHorizontal: 14, paddingVertical: 10 },
  theirBubble: {
    backgroundColor: "#F6F2F4",
    borderBottomLeftRadius: 5,
  },
  myBubble: { backgroundColor: colors.pink, borderBottomRightRadius: 5 },
  bubbleText: { color: colors.ink, fontFamily: font.medium, fontSize: 13, lineHeight: 19 },
  myBubbleText: { color: colors.white },
  messageMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 4,
    marginTop: 3,
  },
  metaMine: { justifyContent: "flex-end" },
  messageTime: { color: colors.muted, fontFamily: font.medium, fontSize: 9 },
  reactionPill: {
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: colors.white,
    fontSize: 11,
    paddingHorizontal: 4,
    paddingVertical: 1,
    marginRight: 3,
  },
  activityCard: {
    width: "88%",
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#ECE6FA",
    padding: 14,
    shadowColor: "#584B69",
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
    overflow: "visible",
  },
  myActivity: { alignSelf: "flex-end" },
  theirActivity: { alignSelf: "flex-start", marginLeft: 32 },
  activityTop: { flexDirection: "row", alignItems: "center", gap: 7 },
  activityIcon: {
    width: 29,
    height: 29,
    backgroundColor: colors.lilac,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  activityType: {
    color: colors.purple,
    fontFamily: font.bold,
    fontSize: 9,
    letterSpacing: 1,
    flex: 1,
  },
  category: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 9,
    backgroundColor: colors.canvas,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  activityQuestion: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 15,
    lineHeight: 20,
    marginTop: 11,
  },
  answerReveal: {
    backgroundColor: "#F6F2FF",
    borderRadius: 13,
    padding: 11,
    marginTop: 11,
  },
  answerLabel: {
    color: colors.purple,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 1,
  },
  answerText: { color: colors.ink, fontFamily: font.semiBold, fontSize: 12, marginTop: 4 },
  xpLabel: {
    color: colors.purple,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 0.5,
    marginTop: 8,
  },
  partnerAnswered: {
    backgroundColor: "#F8F6FF",
    borderRadius: 13,
    padding: 10,
    marginTop: 11,
  },
  partnerAnswerText: { color: colors.body, fontFamily: font.medium, fontSize: 11, lineHeight: 16 },
  revealButton: {
    height: 35,
    borderRadius: 11,
    backgroundColor: colors.purple,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
  },
  revealButtonText: { color: colors.white, fontFamily: font.bold, fontSize: 11 },
  waitingAnswer: { flexDirection: "row", gap: 7, alignItems: "center", marginTop: 12 },
  waitingText: { color: colors.muted, fontFamily: font.medium, fontSize: 10 },
  activityReaction: {
    position: "absolute",
    right: 10,
    bottom: -11,
    backgroundColor: colors.white,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  goalMessageCard: { borderColor: "#DFEEE4" },
  activityDescription: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  goalProgressTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: "#E9F3EC",
    marginTop: 13,
    overflow: "hidden",
  },
  goalProgressFill: { height: "100%", backgroundColor: colors.success, borderRadius: 3 },
  goalProgressCopy: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 9,
    marginTop: 6,
  },
  appreciationCard: {
    width: "82%",
    backgroundColor: "#FFF4F7",
    padding: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#FFDDE7",
  },
  myAppreciation: { alignSelf: "flex-end" },
  theirAppreciation: { alignSelf: "flex-start", marginLeft: 32 },
  appreciationEyebrow: {
    color: colors.pink,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 1.1,
  },
  appreciationTitle: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 14,
    marginTop: 5,
  },
  appreciationText: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 5,
    maxWidth: "90%",
  },
  appreciationEmoji: { position: "absolute", right: 13, top: 13, fontSize: 19 },
  appreciationHeart: { fontSize: 11, marginTop: 8 },
  typingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginLeft: 32,
  },
  typingDots: {
    flexDirection: "row",
    gap: 3,
    backgroundColor: "#F6F2F4",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 7,
  },
  typingDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "#B8AEB5" },
  typingText: { color: colors.muted, fontFamily: font.medium, fontSize: 9 },
  composerDock: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 11,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    backgroundColor: colors.white,
  },
  addButton: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: colors.blush,
    alignItems: "center",
    justifyContent: "center",
  },
  inputWrap: {
    flex: 1,
    height: 42,
    borderRadius: 15,
    backgroundColor: "#F7F4F6",
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 12,
    paddingRight: 8,
  },
  chatInput: {
    flex: 1,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 12,
    paddingVertical: 0,
  },
  quickHeart: { padding: 4 },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: colors.pink,
    alignItems: "center",
    justifyContent: "center",
  },
  sendDisabled: { opacity: 0.5 },
  activityShortcuts: {
    flexDirection: "row",
    justifyContent: "center",
    paddingTop: 10,
    paddingBottom: 9,
    gap: 9,
  },
  shortcut: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 12,
  },
  shortcutText: { color: colors.body, fontFamily: font.semiBold, fontSize: 10 },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(42, 27, 38, 0.35)",
  },
  composerSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 27,
    borderTopRightRadius: 27,
    paddingHorizontal: 21,
    paddingBottom: 27,
    paddingTop: 10,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E8DDE3",
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 17,
  },
  sheetEyebrow: {
    color: colors.pink,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 1.4,
  },
  sheetTitle: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 22,
    marginTop: 4,
  },
  formLabel: {
    color: colors.muted,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 1.15,
    marginBottom: 6,
    marginTop: 11,
  },
  sheetInput: {
    height: 43,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.canvas,
    borderRadius: 13,
    paddingHorizontal: 12,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 12,
  },
  noteInput: { height: 86, paddingTop: 11, textAlignVertical: "top" },
  chipScroll: { marginTop: 2, maxHeight: 35 },
  choiceChip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 11,
    backgroundColor: colors.canvas,
    marginRight: 7,
  },
  choiceChipActive: { backgroundColor: colors.lilac },
  choiceText: { color: colors.body, fontFamily: font.semiBold, fontSize: 10 },
  choiceTextActive: { color: colors.purple },
  helperCopy: {
    color: colors.purple,
    fontFamily: font.semiBold,
    fontSize: 10,
    marginTop: 10,
  },
  primaryAction: {
    height: 47,
    backgroundColor: colors.pink,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 18,
  },
  primaryActionText: { color: colors.white, fontFamily: font.bold, fontSize: 12 },
  checkinTeaser: {
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 5,
  },
  checkinTeaserIcon: {
    width: 55,
    height: 55,
    borderRadius: 20,
    backgroundColor: colors.blush,
    alignItems: "center",
    justifyContent: "center",
  },
  checkinTeaserTitle: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 15,
    textAlign: "center",
    marginTop: 13,
  },
  checkinTeaserCopy: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 7,
    maxWidth: 280,
  },
});
