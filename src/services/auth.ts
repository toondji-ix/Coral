import { EmailOtpType } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";
import { getSupabaseClient } from "./supabaseClient";

WebBrowser.maybeCompleteAuthSession();

const handledCallbacks = new Set<string>();
const inFlightCallbacks = new Map<string, Promise<void>>();

export function getAuthRedirectUrl(invitationId?: string) {
  return Linking.createURL("auth/callback", {
    scheme: "bond",
    ...(invitationId
      ? { queryParams: { invitation_id: invitationId } }
      : {}),
  });
}

export function getInvitationIdFromAuthUrl(value: string) {
  try {
    return new URL(value).searchParams.get("invitation_id");
  } catch {
    return null;
  }
}

export function clearAuthCallbackParameters(value: string) {
  const url = new URL(value);
  [
    "code",
    "token_hash",
    "type",
    "access_token",
    "refresh_token",
    "error",
    "error_description",
    "error_code",
    "error_code",
  ].forEach((key) => url.searchParams.delete(key));
  url.hash = "";
  return `${url.pathname}${url.search}`;
}

export function clearInvitationIdFromAuthUrl(value: string) {
  const url = new URL(value);
  url.searchParams.delete("invitation_id");
  return `${url.pathname}${url.search}`;
}

export function isAuthCallbackUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "bond:" &&
        (url.hostname === "auth" || url.pathname.endsWith("/auth/callback"))) ||
      url.pathname.endsWith("/auth/callback")
    );
  } catch {
    return false;
  }
}

export function hasAuthCallbackPayload(value: string) {
  try {
    const url = new URL(value);
    const query = new URLSearchParams(url.search);
    const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
    return [
      "code",
      "token_hash",
      "access_token",
      "refresh_token",
      "error",
      "error_description",
    ].some((key) => query.has(key) || fragment.has(key));
  } catch {
    return false;
  }
}

export async function sendMagicLink(
  email: string,
  invitationId?: string | null,
) {
  const { error } = await getSupabaseClient().auth.signInWithOtp({
    email: email.trim(),
    options: {
      emailRedirectTo: getAuthRedirectUrl(invitationId ?? undefined),
      shouldCreateUser: true,
    },
  });
  if (error) throw error;
}

export async function signInWithGoogle() {
  const client = getSupabaseClient();
  const redirectTo = getAuthRedirectUrl();
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      ...(Platform.OS === "web" ? {} : { skipBrowserRedirect: true }),
    },
  });
  if (error) throw error;
  if (Platform.OS === "web") return;
  if (!data.url) {
    throw new Error("Supabase did not return a Google sign-in URL.");
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type === "success") {
    await handleAuthCallback(result.url);
  }
}

export async function handleAuthCallback(value: string) {
  if (handledCallbacks.has(value)) return;
  const inFlight = inFlightCallbacks.get(value);
  if (inFlight) return inFlight;

  const callback = completeAuthCallback(value);
  inFlightCallbacks.set(value, callback);
  try {
    await callback;
    handledCallbacks.add(value);
  } finally {
    inFlightCallbacks.delete(value);
  }
}

async function completeAuthCallback(value: string) {
  const url = new URL(value);
  const query = new URLSearchParams(url.search);
  const fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
  const readParam = (key: string) => query.get(key) ?? fragment.get(key);
  const providerError = readParam("error_description") ?? readParam("error");
  if (providerError) throw new Error(providerError);

  const client = getSupabaseClient();
  const code = readParam("code");
  if (code) {
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return;
  }

  const tokenHash = readParam("token_hash");
  const type = readParam("type");
  if (tokenHash && isEmailOtpType(type)) {
    const { error } = await client.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (error) throw error;
    return;
  }

  const accessToken = readParam("access_token");
  const refreshToken = readParam("refresh_token");
  if (accessToken && refreshToken) {
    const { error } = await client.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) throw error;
    return;
  }

  throw new Error("This sign-in link is invalid or expired. Request a new one.");
}

function isEmailOtpType(value: string | null): value is EmailOtpType {
  return (
    value === "signup" ||
    value === "invite" ||
    value === "magiclink" ||
    value === "recovery" ||
    value === "email_change" ||
    value === "email"
  );
}

export async function signOut() {
  const { error } = await getSupabaseClient().auth.signOut();
  if (error) throw error;
}
