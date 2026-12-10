import { RealtimeChannel } from "@supabase/supabase-js";
import { Database, Json } from "../types/database.types";
import { BondMessage, MessageContent, MessageType } from "../types";
import { getSupabaseClient } from "./supabaseClient";

type MessageRow = Database["public"]["Tables"]["messages"]["Row"];

const messageTypes: MessageType[] = [
  "TEXT",
  "TRIVIA",
  "GOAL",
  "APPRECIATION",
  "MEMORY",
  "CHECKIN",
  "STREAK",
  "SYSTEM",
];

function isMessageType(value: string): value is MessageType {
  return messageTypes.includes(value as MessageType);
}

function toMessageContent(value: Json): MessageContent {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  const entries = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
  return `{${entries.join(",")}}`;
}

function toBondMessage(
  row: MessageRow,
  reaction: "heart" | null = null,
  myReaction: "heart" | null = null,
  read = false,
): BondMessage {
  if (!isMessageType(row.message_type)) {
    throw new Error(`Unsupported chat message type: ${row.message_type}`);
  }
  return {
    id: row.id,
    couple_id: row.couple_id,
    sender_id: row.sender_id,
    message_type: row.message_type,
    content: toMessageContent(row.content),
    created_at: row.created_at,
    reaction,
    my_reaction: myReaction,
    read,
  };
}

export async function loadChatMessages(
  coupleId: string,
  currentUserId: string,
): Promise<BondMessage[]> {
  const client = getSupabaseClient();
  const { data: rows, error } = await client
    .from("messages")
    .select(
      "id, couple_id, sender_id, message_type, content, client_nonce, created_at",
    )
    .eq("couple_id", coupleId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(100);

  if (error) throw error;
  if (rows.length === 0) return [];

  const messageIds = rows.map((row) => row.id);
  const [reactionsResult, readsResult] = await Promise.all([
    client
      .from("message_reactions")
      .select("message_id, user_id")
      .eq("couple_id", coupleId)
      .in("message_id", messageIds),
    client
      .from("message_reads")
      .select("message_id, user_id")
      .eq("couple_id", coupleId)
      .in("message_id", messageIds),
  ]);
  if (reactionsResult.error) throw reactionsResult.error;
  if (readsResult.error) throw readsResult.error;

  const reactedMessageIds = new Set(
    reactionsResult.data.map((reaction) => reaction.message_id),
  );
  const myReactionMessageIds = new Set(
    reactionsResult.data
      .filter((reaction) => reaction.user_id === currentUserId)
      .map((reaction) => reaction.message_id),
  );
  const partnerReadMessageIds = new Set(
    readsResult.data
      .filter((receipt) => receipt.user_id !== currentUserId)
      .map((receipt) => receipt.message_id),
  );

  return rows
    .map((row) =>
      toBondMessage(
        row,
        reactedMessageIds.has(row.id) ? "heart" : null,
        myReactionMessageIds.has(row.id) ? "heart" : null,
        partnerReadMessageIds.has(row.id),
      ),
    )
    .reverse();
}

export async function sendChatMessage(
  coupleId: string,
  senderId: string,
  messageType: MessageType,
  content: MessageContent,
  clientNonce: string,
): Promise<BondMessage> {
  if (messageType === "SYSTEM") {
    throw new Error("System messages can only be created by Bond.");
  }
  if (
    messageType === "TRIVIA" &&
    ("answer" in content || "expected_answer" in content)
  ) {
    throw new Error("Trivia answers cannot be shared in chat yet.");
  }

  const client = getSupabaseClient();
  const values = {
    couple_id: coupleId,
    sender_id: senderId,
    message_type: messageType,
    content,
    client_nonce: clientNonce,
  };
  const { data, error } = await client
    .from("messages")
    .insert(values)
    .select(
      "id, couple_id, sender_id, message_type, content, client_nonce, created_at",
    )
    .single();

  if (!error) return toBondMessage(data);
  if (error.code !== "23505") throw error;

  const { data: existing, error: lookupError } = await client
    .from("messages")
    .select(
      "id, couple_id, sender_id, message_type, content, client_nonce, created_at",
    )
    .eq("couple_id", coupleId)
    .eq("sender_id", senderId)
    .eq("client_nonce", clientNonce)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (
    !existing ||
    existing.message_type !== messageType ||
    canonicalJson(existing.content) !== canonicalJson(content)
  ) {
    throw new Error("The message could not be safely retried. Please send it again.");
  }
  return toBondMessage(existing);
}

export async function setChatReaction(
  messageId: string,
  reaction: "heart" | null,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc("set_message_reaction", {
    p_message_id: messageId,
    p_reaction: reaction,
  });
  if (error) throw error;
}

export async function markChatMessagesRead(
  coupleId: string,
  messageIds: string[],
): Promise<void> {
  if (messageIds.length === 0) return;
  const { error } = await getSupabaseClient().rpc("mark_chat_messages_read", {
    p_couple_id: coupleId,
    p_message_ids: messageIds,
  });
  if (error) throw error;
}

export interface ChatTypingUpdate {
  userId: string;
  isTyping: boolean;
}

export interface ChatSubscription {
  sendTyping(userId: string, isTyping: boolean): Promise<void>;
  close(): Promise<void>;
}

export function subscribeToChat(
  coupleId: string,
  onChange: () => void,
  onTyping: (update: ChatTypingUpdate) => void,
  onStatus: (status: string) => void,
): ChatSubscription {
  const client = getSupabaseClient();
  const channel: RealtimeChannel = client.channel(
    `bond:couple-chat:${coupleId}`,
    {
      config: {
        private: true,
        broadcast: { ack: true, self: false },
      },
    },
  );

  channel
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "messages",
        filter: `couple_id=eq.${coupleId}`,
      },
      onChange,
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "message_reactions",
        filter: `couple_id=eq.${coupleId}`,
      },
      onChange,
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "message_reads",
        filter: `couple_id=eq.${coupleId}`,
      },
      onChange,
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "trivia_rounds",
        filter: `couple_id=eq.${coupleId}`,
      },
      onChange,
    )
    .on("broadcast", { event: "typing" }, (event) => {
      const payload = event.payload;
      if (
        typeof payload.user_id === "string" &&
        typeof payload.is_typing === "boolean"
      ) {
        onTyping({ userId: payload.user_id, isTyping: payload.is_typing });
      }
    })
    .subscribe(onStatus);

  return {
    async sendTyping(userId, isTyping) {
      const status = await channel.send({
        type: "broadcast",
        event: "typing",
        payload: { user_id: userId, is_typing: isTyping },
      });
      if (status !== "ok") {
        throw new Error("Typing status could not be sent.");
      }
    },
    async close() {
      await client.removeChannel(channel);
    },
  };
}
