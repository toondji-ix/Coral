import { Database } from "../types/database.types";
import { LoveLanguage } from "../types";
import { getSupabaseClient } from "./supabaseClient";

export type ProfileRow = Database["public"]["Tables"]["users"]["Row"];

const loveLanguages: LoveLanguage[] = [
  "Quality Time",
  "Acts of Service",
  "Words of Affirmation",
  "Receiving Gifts",
];

function isLoveLanguage(value: string | null): value is LoveLanguage {
  return loveLanguages.some((language) => language === value);
}

export async function loadProfile(userId: string): Promise<ProfileRow | null> {
  const { data, error } = await getSupabaseClient()
    .from("users")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export function isProfileComplete(
  profile: ProfileRow | null | undefined,
): profile is ProfileRow {
  return Boolean(
    profile &&
      profile.name.trim() &&
      isLoveLanguage(profile.love_language) &&
      isLoveLanguage(profile.secondary_love_language) &&
      profile.love_language !== profile.secondary_love_language,
  );
}
