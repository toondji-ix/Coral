import "react-native-url-polyfill/auto";
import { createClient, SupportedStorage } from "@supabase/supabase-js";
import { Platform } from "react-native";
import { Database } from "../types/database.types";
import { secureSessionStorage } from "./secureSessionStorage";

declare const process: {
  env: {
    EXPO_PUBLIC_SUPABASE_URL?: string;
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
    EXPO_PUBLIC_SUPABASE_ANON_KEY?: string;
  };
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const supabaseKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

function getConfigurationError(url: string | undefined, key: string | undefined) {
  if (!url || !key) {
    return "Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and a public Supabase key to your local .env file.";
  }

  try {
    const parsedUrl = new URL(url);
    const isLocalDevelopment =
      parsedUrl.protocol === "http:" &&
      (parsedUrl.hostname === "localhost" || parsedUrl.hostname === "127.0.0.1");
    if (parsedUrl.protocol !== "https:" && !isLocalDevelopment) {
      return "EXPO_PUBLIC_SUPABASE_URL must use HTTPS (HTTP is allowed only for localhost).";
    }
  } catch {
    return "EXPO_PUBLIC_SUPABASE_URL must be a valid project URL.";
  }

  if (!isClientSafeKey(key)) {
    return "Use a Supabase publishable key or legacy anon JWT with role 'anon'. Secret/service-role keys must never be shipped in the app.";
  }
  return null;
}

function isClientSafeKey(key: string) {
  if (key.startsWith("sb_publishable_")) return true;
  const payload = key.split(".")[1];
  if (!key.startsWith("eyJ") || !payload) return false;

  try {
    const claims: unknown = JSON.parse(decodeBase64(payload));
    return (
      typeof claims === "object" &&
      claims !== null &&
      "role" in claims &&
      claims.role === "anon"
    );
  } catch {
    return false;
  }
}

function decodeBase64(value: string) {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  let accumulator = 0;
  let bits = 0;
  let result = "";

  for (const character of normalized) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) throw new Error("Invalid base64 data.");
    accumulator = (accumulator << 6) | digit;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      result += String.fromCharCode((accumulator >> bits) & 0xff);
      accumulator &= (1 << bits) - 1;
    }
  }
  return result;
}

export const supabaseConfigError = getConfigurationError(supabaseUrl, supabaseKey);

const webStorage: SupportedStorage = {
  getItem: async (key) =>
    typeof window === "undefined" ? null : window.localStorage.getItem(key),
  setItem: async (key, value) => {
    if (typeof window === "undefined") {
      throw new Error("Browser storage is not available.");
    }
    window.localStorage.setItem(key, value);
  },
  removeItem: async (key) => {
    if (typeof window === "undefined") {
      throw new Error("Browser storage is not available.");
    }
    window.localStorage.removeItem(key);
  },
};

export const supabase =
  supabaseUrl && supabaseKey && !supabaseConfigError
    ? createClient<Database>(supabaseUrl, supabaseKey, {
        auth: {
          storage: Platform.OS === "web" ? webStorage : secureSessionStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
          flowType: "pkce",
        },
      })
    : null;

export function getSupabaseClient() {
  if (!supabase) {
    throw new Error(
      supabaseConfigError ??
        "Supabase is not configured. Check your local .env settings.",
    );
  }
  return supabase;
}
