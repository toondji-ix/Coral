import { Ionicons } from "@expo/vector-icons";
import { Session } from "@supabase/supabase-js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import type { ComponentRef } from "react";
import { mockApi, mockIds } from "../services/mockApi";
import {
  ChatSubscription,
  loadChatMessages,
  markChatMessagesRead,
  setChatReaction,
  sendChatMessage,
  subscribeToChat,
} from "../services/chat";
import { loadProfile } from "../services/profiles";
import { useBondStore } from "../store/useBondStore";
import { colors, font } from "../theme";
import {
  BondMessage,
  CoupleSummary,
  MessageContent,
  MessageType,
  TriviaRound,
} from "../types";
import { NotificationsSheet } from "../components/NotificationsSheet";
import {
  createTriviaQuestion,
  loadTriviaHistory,
  revealTriviaAnswer,
  submitTriviaResponse,
} from "../services/trivia";

type ComposerKind =
  | "trivia"
  | "goal"
  | "appreciation"
  | "memory"
  | "checkin";

interface ChatScreenProps {
  session?: Session;
  coupleInfo?: CoupleSummary;
  onSignOut?: () => void;
  signOutError?: string | null;
}

function createClientNonce() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
}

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

function ActivityMeta({
  message,
  mine,
}: {
  message: BondMessage;
  mine: boolean;
}) {
  return (
    <View style={[styles.messageMeta, mine && styles.metaMine]}>
      {message.reaction ? <Text style={styles.reactionPill}>❤️</Text> : null}
      <Text style={styles.messageTime}>
        {new Date(message.created_at).toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        })}
      </Text>
      {mine && message.read ? (
        <Ionicons name="checkmark-done" size={13} color={colors.purple} />
      ) : null}
    </View>
  );
}

function MessageCard({
  message,
  mine,
  partnerName,
  currentUserId,
  triviaRound,
  triviaLoading,
  triviaUnavailable,
  onRespond,
  onReact,
  onReveal,
}: {
  message: BondMessage;
  mine: boolean;
  partnerName: string;
  currentUserId: string;
  triviaRound?: TriviaRound;
  triviaLoading: boolean;
  triviaUnavailable: boolean;
  onRespond: (roundId: string, response: string) => Promise<void>;
  onReact: () => void;
  onReveal: (message: BondMessage, round?: TriviaRound) => void;
}) {
  const [triviaResponse, setTriviaResponse] = useState("");
  const [submittingResponse, setSubmittingResponse] = useState(false);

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
    const answered =
      triviaRound?.status === "answered" || message.content.status === "answered";
    const revealed =
      triviaRound?.status === "revealed" || message.content.status === "revealed";
    const canRespond =
      triviaRound?.status === "waiting" &&
      triviaRound.asker_id !== currentUserId;
    return (
      <Pressable
        onLongPress={onReact}
        accessibilityLabel="React to trivia with a heart"
        style={[styles.activityCard, mine ? styles.myActivity : styles.theirActivity]}
      >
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
              {String(
                triviaRound?.expected_answer ??
                  message.content.answer ??
                  "A little time together",
              )}
            </Text>
            {triviaRound?.partner_response ? (
              <>
                <Text style={[styles.answerLabel, styles.responseLabel]}>
                  {mine ? `${partnerName.toUpperCase()}'S ANSWER` : "YOUR ANSWER"}
                </Text>
                <Text style={styles.answerText}>{triviaRound.partner_response}</Text>
              </>
            ) : message.content.partner_answer ? (
              <Text style={styles.answerText}>
                {String(message.content.partner_answer)}
              </Text>
            ) : null}
            <Text style={styles.xpLabel}>
              +{triviaRound?.xp_awarded || 10} XP EACH · NICE KNOWING EACH OTHER
            </Text>
          </View>
        ) : answered ? (
          <View style={styles.partnerAnswered}>
            <Text style={styles.partnerAnswerText}>
              {mine
                ? `${partnerName} answered privately.`
                : "Your answer is in. It stays private until the question is revealed."}
            </Text>
            {mine && (triviaRound || message.content.status === "answered") && (
              <Pressable
                onPress={(event) => {
                  event.stopPropagation();
                  onReveal(message, triviaRound);
                }}
                style={styles.revealButton}
              >
                <Text style={styles.revealButtonText}>Reveal the answer</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.white} />
              </Pressable>
            )}
          </View>
        ) : canRespond ? null : (
          <View style={styles.waitingAnswer}>
            <ActivityIndicator size="small" color={colors.purple} />
            <Text style={styles.waitingText}>
              {triviaLoading && !triviaRound
                ? "Loading private trivia…"
                : triviaUnavailable && !triviaRound
                  ? "Trivia details couldn't load. Open history to retry."
                : triviaRound
                  ? `Waiting for ${partnerName}…`
                  : message.content.status === "sent"
                    ? `Waiting for ${partnerName}…`
                    : "This earlier trivia question isn't interactive."}
            </Text>
          </View>
        )}
        {canRespond ? (
          <View style={styles.triviaResponse}>
            <TextInput
              value={triviaResponse}
              onChangeText={setTriviaResponse}
              placeholder="Your answer, just between you two…"
              placeholderTextColor={colors.muted}
              style={styles.triviaResponseInput}
              maxLength={1000}
              accessibilityLabel="Your private trivia answer"
              editable={!submittingResponse}
              onPressIn={(event) => event.stopPropagation()}
            />
            <Pressable
              onPress={async (event) => {
                event.stopPropagation();
                if (!triviaRound || !triviaResponse.trim()) return;
                setSubmittingResponse(true);
                try {
                  await onRespond(triviaRound.id, triviaResponse.trim());
                  setTriviaResponse("");
                } catch {
                  // The parent surfaces the request error while retaining this draft.
                } finally {
                  setSubmittingResponse(false);
                }
              }}
              disabled={!triviaResponse.trim() || submittingResponse}
              style={[
                styles.triviaSubmitButton,
                (!triviaResponse.trim() || submittingResponse) &&
                  styles.triviaSubmitDisabled,
              ]}
            >
              {submittingResponse ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={styles.triviaSubmitText}>Send answer</Text>
              )}
            </Pressable>
          </View>
        ) : null}
        <ActivityMeta message={message} mine={mine} />
      </Pressable>
    );
  }

  if (message.message_type === "GOAL") {
    return (
      <Pressable
        onLongPress={onReact}
        accessibilityLabel="React to goal with a heart"
        style={[styles.activityCard, styles.goalMessageCard, mine ? styles.myActivity : styles.theirActivity]}
      >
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
        <ActivityMeta message={message} mine={mine} />
      </Pressable>
    );
  }

  if (message.message_type === "APPRECIATION") {
    return (
      <Pressable
        onLongPress={onReact}
        accessibilityLabel="React to appreciation with a heart"
        style={[styles.appreciationCard, mine ? styles.myAppreciation : styles.theirAppreciation]}
      >
        <Text style={styles.appreciationEyebrow}>A NOTE FOR YOU</Text>
        <Text style={styles.appreciationTitle}>
          {String(message.content.title ?? "Little thing, big feeling")}
        </Text>
        <Text style={styles.appreciationText}>
          {String(message.content.text ?? "I appreciate you, always.")}
        </Text>
        <Text style={styles.appreciationEmoji}>{String(message.content.emoji ?? "💌")}</Text>
        <ActivityMeta message={message} mine={mine} />
      </Pressable>
    );
  }

  if (message.message_type === "MEMORY") {
    return (
      <Pressable
        onLongPress={onReact}
        accessibilityLabel="React to memory with a heart"
        style={[styles.activityCard, mine ? styles.myActivity : styles.theirActivity]}
      >
        <View style={styles.activityTop}>
          <View style={styles.activityIcon}>
            <Ionicons name="image-outline" size={16} color={colors.purple} />
          </View>
          <Text style={styles.activityType}>A MEMORY TO KEEP</Text>
        </View>
        <Text style={styles.activityQuestion}>
          {String(message.content.title ?? "A little moment")}
        </Text>
        <Text style={styles.activityDescription}>
          {String(message.content.text ?? "")}
        </Text>
        <ActivityMeta message={message} mine={mine} />
      </Pressable>
    );
  }

  if (message.message_type === "CHECKIN") {
    return (
      <Pressable
        onLongPress={onReact}
        accessibilityLabel="React to check-in with a heart"
        style={[styles.activityCard, mine ? styles.myActivity : styles.theirActivity]}
      >
        <View style={styles.activityTop}>
          <View style={styles.activityIcon}>
            <Ionicons name="heart" size={15} color={colors.pink} />
          </View>
          <Text style={[styles.activityType, { color: colors.pink }]}>
            WEEKLY CHECK-IN
          </Text>
        </View>
        <Text style={styles.activityQuestion}>
          {String(message.content.title ?? "A few honest minutes, together")}
        </Text>
        <Text style={styles.activityDescription}>
          {String(
            message.content.text ??
              "How connected did you feel with each other this week?",
          )}
        </Text>
        <ActivityMeta message={message} mine={mine} />
      </Pressable>
    );
  }

  if (message.message_type === "STREAK") {
    return (
      <Pressable
        onLongPress={onReact}
        accessibilityLabel="React to streak with a heart"
        style={[styles.activityCard, mine ? styles.myActivity : styles.theirActivity]}
      >
        <View style={styles.activityTop}>
          <View style={[styles.activityIcon, { backgroundColor: "#FFF1E6" }]}>
            <Ionicons name="flame" size={16} color="#E77939" />
          </View>
          <Text style={styles.activityType}>A LITTLE STREAK</Text>
        </View>
        <Text style={styles.activityQuestion}>
          {String(message.content.text ?? "Another day of showing up for us.")}
        </Text>
        <ActivityMeta message={message} mine={mine} />
      </Pressable>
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

export function ChatScreen({
  session,
  coupleInfo,
  onSignOut,
  signOutError,
}: ChatScreenProps) {
  const [text, setText] = useState("");
  const [composer, setComposer] = useState<ComposerKind | null>(null);
  const [notificationsVisible, setNotificationsVisible] = useState(false);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [category, setCategory] = useState("Favorites");
  const [triviaHistoryVisible, setTriviaHistoryVisible] = useState(false);
  const [triviaError, setTriviaError] = useState<string | null>(null);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalDescription, setGoalDescription] = useState("");
  const [note, setNote] = useState("");
  const [memory, setMemory] = useState("");
  const [posting, setPosting] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [readReceiptError, setReadReceiptError] = useState<string | null>(null);
  const [readRetryIds, setReadRetryIds] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState("connecting");
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [realtimeGeneration, setRealtimeGeneration] = useState(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const partnerTypingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingSent = useRef(false);
  const chatSubscription = useRef<ChatSubscription | null>(null);
  const attemptedReadIds = useRef(new Set<string>());
  const pendingSend = useRef<{ body: string; nonce: string } | null>(null);
  const activityNonce = useRef<{ signature: string; nonce: string } | null>(null);
  const queryClient = useQueryClient();
  const localProfile = useBondStore((state) => state.profile);
  const localPartnerProfile = useBondStore((state) => state.partnerProfile);
  const localCouple = useBondStore((state) => state.couple);
  const localMessages = useBondStore((state) => state.messages);
  const addMessage = useBondStore((state) => state.addMessage);
  const updateMessage = useBondStore((state) => state.updateMessage);
  const toggleReaction = useBondStore((state) => state.toggleReaction);
  const addGoal = useBondStore((state) => state.addGoal);
  const awardXp = useBondStore((state) => state.awardXp);
  const recordActivity = useBondStore((state) => state.recordActivity);
  const isAuthenticated = Boolean(session && coupleInfo);
  const userId = session?.user.id ?? localProfile?.id ?? mockIds.user;
  const coupleId = coupleInfo?.couple_id ?? localCouple?.id ?? mockIds.couple;
  const partnerId =
    coupleInfo?.partner_id ?? localPartnerProfile?.id ?? mockIds.partner;
  const partnerName =
    coupleInfo?.partner_name ?? localPartnerProfile?.name ?? "your person";
  const profileQuery = useQuery({
    queryKey: ["profile", session?.user.id],
    queryFn: async () => {
      if (!session) throw new Error("A signed-in session is required.");
      return loadProfile(session.user.id);
    },
    enabled: Boolean(session),
  });
  const profile = isAuthenticated ? profileQuery.data ?? null : localProfile;

  useEffect(() => {
    setActivityError(null);
    setTriviaError(null);
  }, [composer]);

  const messagesQuery = useQuery({
    queryKey: ["messages", coupleId, userId],
    queryFn: () =>
      isAuthenticated
        ? loadChatMessages(coupleId, userId)
        : mockApi.listMessages(coupleId, partnerId),
    enabled: Boolean(coupleId && userId),
  });
  const triviaHistoryQuery = useQuery({
    queryKey: ["trivia-history", coupleId, userId],
    queryFn: () => loadTriviaHistory(coupleId),
    enabled: isAuthenticated,
  });
  const triviaRounds = triviaHistoryQuery.data ?? [];
  const triviaRoundsByMessage = useMemo(
    () => new Map(triviaRounds.map((round) => [round.message_id, round])),
    [triviaRounds],
  );
  const messages = useMemo(() => {
    if (isAuthenticated) return messagesQuery.data ?? [];
    const merged = new Map<string, BondMessage>();
    (messagesQuery.data ?? []).forEach((item) => merged.set(item.id, item));
    localMessages.forEach((item) => merged.set(item.id, item));
    return [...merged.values()].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  }, [isAuthenticated, localMessages, messagesQuery.data]);
  const legacyTriviaMessages = useMemo(
    () =>
      messages.filter(
        (message) =>
          message.message_type === "TRIVIA" &&
          !triviaRoundsByMessage.has(message.id),
      ),
    [messages, triviaRoundsByMessage],
  );

  const readMutation = useMutation({
    mutationFn: (messageIds: string[]) =>
      markChatMessagesRead(coupleId, messageIds),
    onSuccess: () => {
      setReadReceiptError(null);
      setReadRetryIds([]);
    },
    onError: (error, messageIds) => {
      setReadReceiptError(
        error instanceof Error
          ? error.message
          : "Read receipts could not be updated.",
      );
      setReadRetryIds(messageIds);
    },
  });

  const triviaResponseMutation = useMutation({
    mutationFn: ({ roundId, response }: { roundId: string; response: string }) =>
      submitTriviaResponse(roundId, response),
    onSuccess: () => {
      setTriviaError(null);
      void queryClient.invalidateQueries({
        queryKey: ["trivia-history", coupleId, userId],
      });
    },
    onError: (error) => {
      setTriviaError(
        error instanceof Error ? error.message : "Your answer could not be sent.",
      );
    },
  });

  const triviaRevealMutation = useMutation({
    mutationFn: (roundId: string) => revealTriviaAnswer(roundId),
    onSuccess: () => {
      setTriviaError(null);
      void queryClient.invalidateQueries({
        queryKey: ["trivia-history", coupleId, userId],
      });
    },
    onError: (error) => {
      setTriviaError(
        error instanceof Error ? error.message : "The answer could not be revealed.",
      );
    },
  });

  useEffect(() => {
    if (!isAuthenticated || messagesQuery.isLoading || messagesQuery.isError) {
      return;
    }
    const unreadIds = (messagesQuery.data ?? [])
      .filter(
        (message) =>
          message.sender_id !== userId && !attemptedReadIds.current.has(message.id),
      )
      .map((message) => message.id);
    if (unreadIds.length === 0) return;
    unreadIds.forEach((id) => attemptedReadIds.current.add(id));
    readMutation.mutate(unreadIds);
  }, [
    isAuthenticated,
    messagesQuery.data,
    messagesQuery.isError,
    messagesQuery.isLoading,
    readMutation,
    userId,
  ]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    setConnectionStatus("connecting");
    setConnectionError(null);
    const subscription = subscribeToChat(
      coupleId,
      () => {
        void queryClient.invalidateQueries({
          queryKey: ["messages", coupleId, userId],
        });
        void queryClient.invalidateQueries({
          queryKey: ["trivia-history", coupleId, userId],
        });
      },
      (update) => {
        if (update.userId !== partnerId) return;
        setPartnerTyping(update.isTyping);
        if (partnerTypingTimer.current) clearTimeout(partnerTypingTimer.current);
        if (update.isTyping) {
          partnerTypingTimer.current = setTimeout(
            () => setPartnerTyping(false),
            3000,
          );
        }
      },
      (status) => {
        if (!active) return;
        setConnectionStatus(status);
        if (status === "SUBSCRIBED") {
          setConnectionError(null);
          void queryClient.invalidateQueries({
            queryKey: ["messages", coupleId, userId],
          });
          void queryClient.invalidateQueries({
            queryKey: ["trivia-history", coupleId, userId],
          });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnectionError("Live chat is reconnecting.");
        }
      },
    );
    chatSubscription.current = subscription;

    return () => {
      active = false;
      if (typingTimer.current) clearTimeout(typingTimer.current);
      if (partnerTypingTimer.current) clearTimeout(partnerTypingTimer.current);
      setPartnerTyping(false);
      typingSent.current = false;
      chatSubscription.current = null;
      void subscription.close();
    };
  }, [coupleId, isAuthenticated, partnerId, queryClient, realtimeGeneration, userId]);

  const sendTypingStatus = useCallback(async (isTyping: boolean) => {
    if (!session || !chatSubscription.current) return;
    try {
      await chatSubscription.current.sendTyping(session.user.id, isTyping);
    } catch (error) {
      setConnectionError(
        error instanceof Error ? error.message : "Typing status could not be sent.",
      );
    }
  }, [session]);

  const handleTextChange = (value: string) => {
    setText(value);
    if (!isAuthenticated) return;
    if (typingTimer.current) clearTimeout(typingTimer.current);
    if (value.trim()) {
      if (!typingSent.current) {
        typingSent.current = true;
        void sendTypingStatus(true);
      }
      typingTimer.current = setTimeout(() => {
        typingSent.current = false;
        void sendTypingStatus(false);
      }, 1800);
    } else if (typingSent.current) {
      typingSent.current = false;
      void sendTypingStatus(false);
    }
  };

  const sendMutation = useMutation({
    mutationFn: ({ body, nonce }: { body: string; nonce: string }) =>
      isAuthenticated
        ? sendChatMessage(coupleId, userId, "TEXT", { text: body }, nonce)
        : mockApi.createMessage(coupleId, userId, "TEXT", { text: body }),
    onSuccess: (message, variables) => {
      if (isAuthenticated) {
        void queryClient.invalidateQueries({
          queryKey: ["messages", coupleId, userId],
        });
        typingSent.current = false;
        void sendTypingStatus(false);
      } else {
        addMessage(message);
        recordActivity();
      }
      if (pendingSend.current?.body === variables.body) {
        pendingSend.current = null;
      }
      setSendError(null);
      setText((current) => (current === variables.body ? "" : current));
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    },
    onError: (error) => {
      setSendError(
        error instanceof Error ? error.message : "Your message could not be sent.",
      );
    },
  });

  const getSendVariables = (body: string) => {
    if (pendingSend.current?.body === body) return pendingSend.current;
    const variables = { body, nonce: createClientNonce() };
    pendingSend.current = variables;
    return variables;
  };

  const postMessage = async (
    type: MessageType,
    content: MessageContent,
    nonce: string,
  ) => {
    const message = isAuthenticated
      ? await sendChatMessage(coupleId, userId, type, content, nonce)
      : await mockApi.createMessage(coupleId, userId, type, content);
    if (isAuthenticated) {
      await queryClient.invalidateQueries({
        queryKey: ["messages", coupleId, userId],
      });
    } else {
      addMessage(message);
      recordActivity();
    }
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    return message;
  };

  const submitTriviaQuestion = async () => {
    if (posting) return;
    setPosting(true);
    setActivityError(null);
    setTriviaError(null);
    const content = {
      question: question.trim(),
      category,
      expected_answer: answer.trim(),
    };
    try {
      await createTriviaQuestion(
        coupleId,
        content.question,
        content.category,
        content.expected_answer,
        getActivityNonce("TRIVIA", content),
      );
      activityNonce.current = null;
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["messages", coupleId, userId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["trivia-history", coupleId, userId],
        }),
      ]);
      setQuestion("");
      setAnswer("");
      setComposer(null);
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    } catch (error) {
      setActivityError(
        error instanceof Error ? error.message : "This question could not be shared.",
      );
    } finally {
      setPosting(false);
    }
  };

  const getActivityNonce = (type: MessageType, content: MessageContent) => {
    const signature = `${type}:${JSON.stringify(content)}`;
    if (activityNonce.current?.signature === signature) {
      return activityNonce.current.nonce;
    }
    const nonce = createClientNonce();
    activityNonce.current = { signature, nonce };
    return nonce;
  };

  const createActivity = async () => {
    if (posting) return;
    if (
      composer === "trivia" &&
      question.trim() &&
      answer.trim()
    ) {
      const content: MessageContent = {
        question: question.trim(),
        category,
        difficulty: "Easy",
        status: "sent",
      };
      if (isAuthenticated) {
        await submitTriviaQuestion();
      } else {
        content.answer = answer.trim();
        await submitActivity("TRIVIA", content);
      }
    } else if (composer === "goal" && goalTitle.trim()) {
      const description =
        goalDescription.trim() || "A little thing to work toward together";
      if (!isAuthenticated) {
        const goal = await mockApi.createGoal(
          coupleId,
          goalTitle.trim(),
          description,
          "2026-12-31",
        );
        addGoal(goal);
        awardXp(15);
      }
      await submitActivity("GOAL", {
        title: goalTitle.trim(),
        description,
        progress: 0,
      });
    } else if (composer === "appreciation" && note.trim()) {
      await submitActivity("APPRECIATION", {
        title: "Little thing, big feeling",
        text: note.trim(),
        emoji: "💌",
      });
    } else if (composer === "memory" && memory.trim()) {
      await submitActivity("MEMORY", {
        title: "A little moment",
        text: memory.trim(),
      });
    } else if (composer === "checkin" && isAuthenticated) {
      await submitActivity("CHECKIN", {
        title: "A few honest minutes, together",
        text: "How connected did you feel with each other this week?",
        status: "invited",
      });
    }
  };

  const submitActivity = async (
    type: MessageType,
    content: MessageContent,
  ) => {
    setPosting(true);
    setActivityError(null);
    try {
      await postMessage(type, content, getActivityNonce(type, content));
      activityNonce.current = null;
      setComposer(null);
      if (type === "TRIVIA") {
        setQuestion("");
        setAnswer("");
      } else if (type === "GOAL") {
        setGoalTitle("");
        setGoalDescription("");
      } else if (type === "APPRECIATION") {
        setNote("");
      } else if (type === "MEMORY") {
        setMemory("");
      }
    } catch (error) {
      setActivityError(
        error instanceof Error ? error.message : "This activity could not be shared.",
      );
    } finally {
      setPosting(false);
    }
  };

  const reactToMessage = (message: BondMessage) => {
    if (!isAuthenticated) {
      toggleReaction(message.id);
      return;
    }
    void toggleReactionMutation.mutate({
      messageId: message.id,
      reaction: message.my_reaction === "heart" ? null : "heart",
    });
  };

  const toggleReactionMutation = useMutation({
    mutationFn: ({
      messageId,
      reaction,
    }: {
      messageId: string;
      reaction: "heart" | null;
    }) => setChatReaction(messageId, reaction),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: ["messages", coupleId, userId],
      }),
    onError: (error) => {
      setConnectionError(
        error instanceof Error ? error.message : "The reaction could not be saved.",
      );
    },
  });

  const revealTrivia = (message: BondMessage, round?: TriviaRound) => {
    if (isAuthenticated) {
      if (round) triviaRevealMutation.mutate(round.id);
      return;
    }
    if (message.content.status !== "answered") return;
    const revealed = {
      ...message,
      content: { ...message.content, status: "revealed" },
    };
    updateMessage(message.id, revealed);
    awardXp(10);
  };

  const respondToTrivia = (roundId: string, response: string) =>
    triviaResponseMutation.mutateAsync({ roundId, response });

  const retryChat = () => {
    setConnectionError(null);
    setRealtimeGeneration((generation) => generation + 1);
    void Promise.all([
      messagesQuery.refetch(),
      isAuthenticated ? profileQuery.refetch() : Promise.resolve(),
    ]);
  };

  const connectionCopy =
    connectionStatus === "SUBSCRIBED"
      ? partnerTyping
        ? `${partnerName} is typing…`
        : "Your little corner of the world"
      : "Reconnecting to your chat…";

  const composerLabel =
    composer === "trivia"
      ? "Ask a little question"
      : composer === "goal"
        ? "Make a goal together"
        : composer === "appreciation"
          ? "Send a little love"
          : composer === "memory"
            ? "Keep a little memory"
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
                  {profile?.name?.charAt(0).toUpperCase() || "Y"}
              </Text>
            </View>
            <View style={styles.avatarMaya}>
              <Text style={styles.avatarTextMaya}>
                {partnerName.charAt(0).toUpperCase()}
              </Text>
            </View>
            {isAuthenticated && connectionStatus === "SUBSCRIBED" ? (
              <View style={styles.onlineDot} />
            ) : null}
          </View>
          <View>
            <Text style={styles.chatTitle}>
              {profile?.name ?? "You"} <Text style={styles.titleAmp}>&</Text> {partnerName}
            </Text>
            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  isAuthenticated &&
                    connectionStatus !== "SUBSCRIBED" &&
                    styles.statusDotOffline,
                ]}
              />
              <Text style={styles.statusCopy}>
                {isAuthenticated ? connectionCopy : "Your little corner of the world"}
              </Text>
            </View>
          </View>
        </View>
        <Pressable
          style={styles.headerButton}
          onPress={() =>
            isAuthenticated ? onSignOut?.() : setNotificationsVisible(true)
          }
          accessibilityLabel={isAuthenticated ? "Sign out" : "Open notifications"}
        >
          <Ionicons
            name={isAuthenticated ? "log-out-outline" : "notifications-outline"}
            size={21}
            color={colors.ink}
          />
          {!isAuthenticated ? <View style={styles.notificationDot} /> : null}
        </Pressable>
      </View>
      {signOutError ? (
        <Text style={styles.connectionError} accessibilityRole="alert">
          {signOutError}
        </Text>
      ) : null}
      <View style={styles.dayMarker}>
        <View style={styles.dayLine} />
        <Text style={styles.dayText}>TODAY, A LITTLE CLOSER</Text>
        <View style={styles.dayLine} />
      </View>
      {isAuthenticated ? (
        <Pressable
          onPress={() => setTriviaHistoryVisible(true)}
          style={styles.triviaHistoryButton}
          accessibilityRole="button"
          accessibilityLabel="Open trivia history"
        >
          <Ionicons name="time-outline" size={13} color={colors.purple} />
          <Text style={styles.triviaHistoryButtonText}>Trivia history</Text>
        </Pressable>
      ) : null}
      {isAuthenticated &&
      (connectionError || connectionStatus !== "SUBSCRIBED") ? (
        <View style={styles.connectionBanner}>
          <Text style={styles.connectionError}>
            {connectionError ?? "Live chat is reconnecting. New messages may be delayed."}
          </Text>
          <Pressable onPress={retryChat} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Reconnect</Text>
          </Pressable>
        </View>
      ) : null}
      {isAuthenticated && readReceiptError ? (
        <View style={styles.connectionBanner}>
          <Text style={styles.connectionError}>{readReceiptError}</Text>
          <Pressable
            onPress={() => readMutation.mutate(readRetryIds)}
            disabled={readMutation.isPending || readRetryIds.length === 0}
            style={styles.retryButton}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
      {isAuthenticated && triviaHistoryQuery.isError ? (
        <View style={styles.connectionBanner} accessibilityRole="alert">
          <Text style={styles.connectionError}>
            {triviaHistoryQuery.error instanceof Error
              ? triviaHistoryQuery.error.message
              : "Trivia details could not load."}
          </Text>
          <Pressable
            onPress={() => void triviaHistoryQuery.refetch()}
            style={styles.retryButton}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
      {isAuthenticated && triviaError ? (
        <View style={styles.connectionBanner} accessibilityRole="alert">
          <Text style={styles.connectionError}>{triviaError}</Text>
          <Pressable onPress={() => setTriviaError(null)} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}
      {messagesQuery.isLoading || (isAuthenticated && profileQuery.isLoading) ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.pink} />
        </View>
      ) : messagesQuery.isError || (isAuthenticated && profileQuery.isError) ? (
        <View style={styles.loading}>
          <Text style={styles.emptyCopy}>
            {profileQuery.error instanceof Error
              ? profileQuery.error.message
              : messagesQuery.error instanceof Error
                ? messagesQuery.error.message
                : "Your chat couldn't load. Try again in a moment."}
          </Text>
          <Pressable onPress={retryChat} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Try again</Text>
          </Pressable>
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
                currentUserId={userId}
                triviaRound={triviaRoundsByMessage.get(message.id)}
                triviaLoading={triviaHistoryQuery.isLoading}
                triviaUnavailable={triviaHistoryQuery.isError}
                onRespond={respondToTrivia}
                onReact={() => reactToMessage(message)}
                onReveal={revealTrivia}
              />
            );
          })}
          {(!isAuthenticated || partnerTyping) ? (
            <View style={styles.typingRow}>
              <View style={styles.typingDots}>
                <View style={styles.typingDot} />
                <View style={styles.typingDot} />
                <View style={styles.typingDot} />
              </View>
              <Text style={styles.typingText}>
                {isAuthenticated ? `${partnerName} is typing…` : `${partnerName} is around`}
              </Text>
            </View>
          ) : null}
        </ScrollView>
      )}
      {sendError ? (
        <View style={styles.sendErrorRow} accessibilityRole="alert">
          <Text style={styles.connectionError}>{sendError}</Text>
          {sendMutation.variables ? (
            <Pressable
              onPress={() => sendMutation.mutate(sendMutation.variables)}
              disabled={sendMutation.isPending}
              style={styles.retryButton}
            >
              <Text style={styles.retryButtonText}>Retry send</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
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
            onChangeText={handleTextChange}
            placeholder="Say something lovely…"
            placeholderTextColor={colors.muted}
            style={styles.chatInput}
            maxLength={2000}
            editable={!sendMutation.isPending}
            onSubmitEditing={() => {
              if (text.trim()) {
                setSendError(null);
                sendMutation.mutate(getSendVariables(text.trim()));
              }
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
          onPress={() => {
            if (!text.trim()) return;
            setSendError(null);
            sendMutation.mutate(getSendVariables(text.trim()));
          }}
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
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.activityShortcuts}
        contentContainerStyle={styles.shortcutContainer}
      >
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
        <Pressable onPress={() => setComposer("memory")} style={styles.shortcut}>
          <Ionicons name="image-outline" size={14} color={colors.purple} />
          <Text style={styles.shortcutText}>Memory</Text>
        </Pressable>
      </ScrollView>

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
              <Pressable
                onPress={() => setComposer(null)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Close activity composer"
              >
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
                  maxLength={500}
                  autoFocus
                />
                <Text style={styles.formLabel}>THE ANSWER · PRIVATE</Text>
                <TextInput
                  value={answer}
                  onChangeText={setAnswer}
                  placeholder={
                    isAuthenticated
                      ? "Only revealed after your partner answers"
                      : "Add the answer for your demo question"
                  }
                  placeholderTextColor={colors.muted}
                  style={styles.sheetInput}
                  maxLength={1000}
                />
                <Text style={styles.helperCopy}>
                  {isAuthenticated
                    ? "Your answer stays private. Your partner's response stays private until you reveal it. You both earn 10 XP when it is revealed."
                    : "Demo trivia stays on this device and isn't shared with an account."}
                </Text>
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
                  maxLength={120}
                  autoFocus
                />
                <Text style={styles.formLabel}>WHAT DOES IT LOOK LIKE?</Text>
                <TextInput
                  value={goalDescription}
                  onChangeText={setGoalDescription}
                  placeholder="One phone-free date every week"
                  placeholderTextColor={colors.muted}
                  style={styles.sheetInput}
                  maxLength={1000}
                />
                <Text style={styles.helperCopy}>
                  {isAuthenticated
                    ? "Share a goal idea here. Goal tracking arrives in a later phase."
                    : "Creating a shared goal earns you 15 XP."}
                </Text>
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
                  maxLength={1000}
                  autoFocus
                />
              </>
            )}
            {composer === "memory" && (
              <>
                <Text style={styles.formLabel}>A MOMENT TO KEEP</Text>
                <TextInput
                  value={memory}
                  onChangeText={setMemory}
                  placeholder="A tiny detail from a day you want to remember…"
                  placeholderTextColor={colors.muted}
                  style={[styles.sheetInput, styles.noteInput]}
                  multiline
                  maxLength={1000}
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
                  onPress={() => {
                    if (isAuthenticated) {
                      void createActivity();
                    } else {
                      useBondStore.getState().setScreen("checkin");
                    }
                  }}
                  disabled={posting}
                  style={[styles.primaryAction, posting && { opacity: 0.7 }]}
                >
                  {posting ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <>
                      <Text style={styles.primaryActionText}>
                        {isAuthenticated ? "Share a check-in prompt" : "Start our check-in"}
                      </Text>
                      <Ionicons name="arrow-forward" size={16} color={colors.white} />
                    </>
                  )}
                </Pressable>
              </View>
            )}
                  {activityError ? (
                    <View style={styles.activityError} accessibilityRole="alert">
                      <Text style={styles.connectionError}>{activityError}</Text>
                    </View>
                  ) : null}
            {composer !== "checkin" && (
              <Pressable
                onPress={createActivity}
                disabled={
                  posting ||
                  (composer === "trivia" &&
                    (!question.trim() || !answer.trim())) ||
                  (composer === "goal" && !goalTitle.trim()) ||
                  (composer === "appreciation" && !note.trim()) ||
                  (composer === "memory" && !memory.trim())
                }
                style={[styles.primaryAction, posting && { opacity: 0.7 }]}
              >
                {posting ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <>
                    <Text style={styles.primaryActionText}>
                      {composer === "trivia"
                        ? isAuthenticated
                          ? "Share question"
                          : "Send to our chat"
                        : composer === "goal"
                          ? isAuthenticated
                            ? "Share a goal idea"
                            : "Create our goal · 15 XP"
                          : composer === "appreciation"
                            ? "Send appreciation"
                            : composer === "memory"
                              ? "Keep this memory"
                              : "Share check-in"}
                    </Text>
                    <Ionicons name="arrow-forward" size={16} color={colors.white} />
                  </>
                )}
              </Pressable>
            )}
          </Pressable>
        </Pressable>
      </Modal>
      <Modal
        visible={triviaHistoryVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTriviaHistoryVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setTriviaHistoryVisible(false)}
        >
          <Pressable
            style={styles.historySheet}
            onPress={(event) => event.stopPropagation()}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.sheetTitleRow}>
              <View>
                <Text style={styles.sheetEyebrow}>LITTLE THINGS TO REMEMBER</Text>
                <Text style={styles.sheetTitle}>Trivia history</Text>
              </View>
              <Pressable
                onPress={() => setTriviaHistoryVisible(false)}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Close trivia history"
              >
                <Ionicons name="close" size={22} color={colors.body} />
              </Pressable>
            </View>
            {triviaHistoryQuery.isLoading ? (
              <View style={styles.historyEmpty}>
                <ActivityIndicator color={colors.purple} />
              </View>
            ) : triviaHistoryQuery.isError ? (
              <View style={styles.historyEmpty}>
                <Text style={styles.historyEmptyText}>
                  {triviaHistoryQuery.error instanceof Error
                    ? triviaHistoryQuery.error.message
                    : "Trivia history couldn't load."}
                </Text>
                <Pressable
                  onPress={() => void triviaHistoryQuery.refetch()}
                  style={styles.historyRetry}
                >
                  <Text style={styles.historyRetryText}>Try again</Text>
                </Pressable>
              </View>
            ) : triviaRounds.length === 0 && legacyTriviaMessages.length === 0 ? (
              <View style={styles.historyEmpty}>
                <View style={styles.historyIcon}>
                  <Ionicons name="sparkles-outline" size={20} color={colors.purple} />
                </View>
                <Text style={styles.historyEmptyText}>
                  Your questions and little discoveries will live here.
                </Text>
              </View>
            ) : (
              <ScrollView
                style={styles.historyList}
                contentContainerStyle={styles.historyListContent}
              >
                {triviaRounds.map((round) => (
                  <View key={round.id} style={styles.historyCard}>
                    <View style={styles.historyCardTop}>
                      <Text style={styles.historyCategory}>
                        {round.category.toUpperCase()}
                      </Text>
                      <Text style={styles.historyStatus}>
                        {round.status === "revealed"
                          ? "REVEALED"
                          : round.status === "answered"
                            ? "ANSWERED"
                            : "WAITING"}
                      </Text>
                    </View>
                    <Text style={styles.historyQuestion}>{round.question}</Text>
                    <Text style={styles.historyByline}>
                      {round.asker_id === userId ? "You asked" : `${partnerName} asked`}
                      {" · "}
                      {new Date(round.created_at).toLocaleDateString()}
                    </Text>
                    {round.status === "revealed" ? (
                      <View style={styles.historyAnswer}>
                        <Text style={styles.historyAnswerLabel}>THE ANSWER</Text>
                        <Text style={styles.historyAnswerText}>
                          {round.expected_answer}
                        </Text>
                        <Text style={styles.historyAnswerLabel}>
                          {round.asker_id === userId
                            ? `${partnerName.toUpperCase()}'S ANSWER`
                            : "YOUR ANSWER"}
                        </Text>
                        <Text style={styles.historyAnswerText}>
                          {round.partner_response}
                        </Text>
                        <Text style={styles.historyXp}>
                          +{round.xp_awarded} XP EACH
                        </Text>
                      </View>
                    ) : (
                      <Text style={styles.historyPending}>
                        {round.status === "answered"
                          ? round.asker_id === userId
                            ? "Your partner answered. Reveal it from the chat."
                            : "Your answer is private until your partner reveals it."
                          : "Waiting for your partner's answer."}
                      </Text>
                    )}
                  </View>
                ))}
                {legacyTriviaMessages.map((message) => (
                  <View key={message.id} style={styles.historyCard}>
                    <View style={styles.historyCardTop}>
                      <Text style={styles.historyCategory}>
                        {String(message.content.category ?? "Trivia").toUpperCase()}
                      </Text>
                      <Text style={styles.historyStatus}>QUESTION ONLY</Text>
                    </View>
                    <Text style={styles.historyQuestion}>
                      {String(message.content.question ?? "")}
                    </Text>
                    <Text style={styles.historyByline}>
                      {message.sender_id === userId ? "You asked" : `${partnerName} asked`}
                      {" · "}
                      {new Date(message.created_at).toLocaleDateString()}
                    </Text>
                    <Text style={styles.historyPending}>
                      This question was shared before private answers were available.
                    </Text>
                  </View>
                ))}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
      {!isAuthenticated ? (
        <NotificationsSheet
          visible={notificationsVisible}
          onClose={() => setNotificationsVisible(false)}
          partnerName={partnerName}
        />
      ) : null}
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
  statusDotOffline: { backgroundColor: colors.muted },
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
  triviaHistoryButton: {
    alignSelf: "flex-end",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginHorizontal: 21,
    marginBottom: 5,
    paddingVertical: 3,
  },
  triviaHistoryButtonText: {
    color: colors.purple,
    fontFamily: font.bold,
    fontSize: 9,
  },
  connectionBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginHorizontal: 18,
    marginBottom: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#FFF4F7",
  },
  connectionError: {
    flex: 1,
    color: "#A13C56",
    fontFamily: font.medium,
    fontSize: 10,
    lineHeight: 15,
  },
  retryButton: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: colors.white,
  },
  retryButtonText: { color: colors.pinkDark, fontFamily: font.bold, fontSize: 10 },
  sendErrorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 18,
    marginBottom: 7,
    padding: 9,
    borderRadius: 12,
    backgroundColor: "#FFF4F7",
  },
  activityError: {
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: "#FFF4F7",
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
  responseLabel: { marginTop: 12 },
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
  triviaResponse: { marginTop: 11, gap: 7 },
  triviaResponseInput: {
    minHeight: 40,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 11,
  },
  triviaSubmitButton: {
    minHeight: 34,
    borderRadius: 10,
    backgroundColor: colors.purple,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  triviaSubmitDisabled: { opacity: 0.55 },
  triviaSubmitText: { color: colors.white, fontFamily: font.bold, fontSize: 10 },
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
    flexGrow: 0,
    paddingTop: 10,
    paddingBottom: 9,
  },
  shortcutContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "center",
    paddingHorizontal: 10,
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
  historySheet: {
    height: "82%",
    backgroundColor: colors.white,
    borderTopLeftRadius: 27,
    borderTopRightRadius: 27,
    paddingHorizontal: 21,
    paddingBottom: 20,
    paddingTop: 10,
  },
  historyList: { flex: 1 },
  historyListContent: { gap: 10, paddingBottom: 12 },
  historyEmpty: {
    flex: 1,
    minHeight: 150,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 20,
  },
  historyEmptyText: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  historyIcon: {
    width: 44,
    height: 44,
    borderRadius: 16,
    backgroundColor: colors.lilac,
    alignItems: "center",
    justifyContent: "center",
  },
  historyRetry: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: colors.blush,
  },
  historyRetryText: { color: colors.pinkDark, fontFamily: font.bold, fontSize: 10 },
  historyCard: {
    backgroundColor: "#FAF8FD",
    borderWidth: 1,
    borderColor: "#ECE6FA",
    borderRadius: 16,
    padding: 13,
  },
  historyCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  historyCategory: {
    color: colors.purple,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 0.8,
  },
  historyStatus: {
    color: colors.muted,
    fontFamily: font.bold,
    fontSize: 7,
    letterSpacing: 0.6,
  },
  historyQuestion: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 8,
  },
  historyByline: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 9,
    marginTop: 5,
  },
  historyAnswer: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
  },
  historyAnswerLabel: {
    color: colors.purple,
    fontFamily: font.bold,
    fontSize: 7,
    letterSpacing: 0.8,
    marginTop: 7,
  },
  historyAnswerText: {
    color: colors.ink,
    fontFamily: font.semiBold,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 3,
  },
  historyXp: {
    color: colors.purple,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 0.5,
    marginTop: 9,
  },
  historyPending: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 9,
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
