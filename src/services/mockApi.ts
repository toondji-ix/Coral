import {
  BondMessage,
  DuoGoal,
  MessageContent,
  MessageType,
} from "../types";

const stamp = (minutesAgo: number) =>
  new Date(Date.now() - minutesAgo * 60_000).toISOString();

const demoCoupleId = "couple-demo";

const initialMessages: BondMessage[] = [
  {
    id: "message-welcome",
    couple_id: demoCoupleId,
    sender_id: "system",
    message_type: "SYSTEM",
    content: { text: "A little space for the two of you." },
    created_at: stamp(135),
  },
  {
    id: "message-maya",
    couple_id: demoCoupleId,
    sender_id: "partner-maya",
    message_type: "TEXT",
    content: { text: "I saved us the window seat for Saturday ☀️" },
    created_at: stamp(72),
    read: true,
  },
  {
    id: "message-appreciation",
    couple_id: demoCoupleId,
    sender_id: "user-alex",
    message_type: "APPRECIATION",
    content: {
      title: "Little thing, big feeling",
      text: "Thank you for making ordinary Tuesdays feel like our thing.",
      emoji: "💌",
    },
    created_at: stamp(44),
    read: true,
    reaction: "heart",
  },
  {
    id: "message-trivia",
    couple_id: demoCoupleId,
    sender_id: "partner-maya",
    message_type: "TRIVIA",
    content: {
      question: "What's my ideal slow Sunday?",
      answer: "Coffee, a long walk, and absolutely no plans",
      category: "Lifestyle",
      difficulty: "Easy",
      status: "revealed",
      partner_answer: "Coffee, a long walk, and absolutely no plans",
    },
    created_at: stamp(18),
    read: true,
  },
  {
    id: "message-latest",
    couple_id: demoCoupleId,
    sender_id: "partner-maya",
    message_type: "TEXT",
    content: { text: "Your turn to ask me one 💭" },
    created_at: stamp(4),
    read: true,
  },
];

export const mockApi = {
  async listMessages(
    coupleId: string,
    partnerId: string = mockIds.partner,
  ): Promise<BondMessage[]> {
    return initialMessages.map((message) => ({
      ...message,
      couple_id: coupleId,
      sender_id: message.sender_id === mockIds.partner ? partnerId : message.sender_id,
    }));
  },

  async createMessage(
    coupleId: string,
    senderId: string,
    type: MessageType,
    content: MessageContent,
  ): Promise<BondMessage> {
    return {
      id: `message-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      couple_id: coupleId,
      sender_id: senderId,
      message_type: type,
      content,
      created_at: new Date().toISOString(),
      read: false,
    };
  },

  async createGoal(
    coupleId: string,
    title: string,
    description: string,
    targetDate: string,
  ): Promise<DuoGoal> {
    return {
      id: `goal-${Date.now()}`,
      couple_id: coupleId,
      title,
      description,
      progress: 0,
      status: "Active",
      target_date: targetDate,
      created_at: new Date().toISOString(),
    };
  },

  async getDashboard(): Promise<{
    triviaAccuracy: number;
    weeklyActivities: number;
    recentActivity: string;
  }> {
    return {
      triviaAccuracy: 82,
      weeklyActivities: 9,
      recentActivity: "You sent 12 messages this week",
    };
  },
};

export const mockIds = {
  couple: demoCoupleId,
  user: "user-alex",
  partner: "partner-maya",
};
