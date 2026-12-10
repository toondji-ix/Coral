import { getSupabaseClient } from "./supabaseClient";
import { TriviaRound, TriviaStatus } from "../types";

const triviaStatuses: TriviaStatus[] = ["waiting", "answered", "revealed"];

function isTriviaStatus(value: string): value is TriviaStatus {
  return triviaStatuses.includes(value as TriviaStatus);
}

export async function createTriviaQuestion(
  coupleId: string,
  question: string,
  category: string,
  expectedAnswer: string,
  clientNonce: string,
): Promise<string> {
  const { data, error } = await getSupabaseClient().rpc("create_trivia_question", {
    p_couple_id: coupleId,
    p_question: question,
    p_category: category,
    p_expected_answer: expectedAnswer,
    p_client_nonce: clientNonce,
  });
  if (error) throw error;
  return data;
}

export async function submitTriviaResponse(
  roundId: string,
  response: string,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc("submit_trivia_response", {
    p_round_id: roundId,
    p_response: response,
  });
  if (error) throw error;
}

export async function revealTriviaAnswer(roundId: string): Promise<void> {
  const { error } = await getSupabaseClient().rpc("reveal_trivia_answer", {
    p_round_id: roundId,
  });
  if (error) throw error;
}

export async function loadTriviaHistory(
  coupleId: string,
  limit = 100,
): Promise<TriviaRound[]> {
  const { data, error } = await getSupabaseClient().rpc("get_trivia_history", {
    p_couple_id: coupleId,
    p_limit: limit,
  });
  if (error) throw error;
  return data.map((round) => {
    if (!isTriviaStatus(round.status)) {
      throw new Error(`Unsupported trivia status: ${round.status}`);
    }
    return { ...round, status: round.status };
  });
}
