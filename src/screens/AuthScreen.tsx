import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { sendMagicLink, signInWithGoogle } from "../services/auth";
import { supabase, supabaseConfigError } from "../services/supabaseClient";
import { colors, font } from "../theme";

interface AuthScreenProps {
  sessionError: string | null;
  clearSessionError: () => void;
  onContinueDemo: () => void;
  invitationId?: string | null;
}

export function AuthScreen({
  sessionError,
  clearSessionError,
  onContinueDemo,
  invitationId = null,
}: AuthScreenProps) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"email" | "google" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const ready = Boolean(supabase);

  const requestMagicLink = async () => {
    const normalizedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setFormError("Enter a valid email address to continue.");
      return;
    }

    setBusy("email");
    setNotice(null);
    setFormError(null);
    clearSessionError();
    try {
      await sendMagicLink(normalizedEmail, invitationId);
      setNotice(`Check ${normalizedEmail} for your secure sign-in link.`);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "We couldn't send your sign-in link.",
      );
    } finally {
      setBusy(null);
    }
  };

  const continueWithGoogle = async () => {
    setBusy("google");
    setNotice(null);
    setFormError(null);
    clearSessionError();
    try {
      await signInWithGoogle();
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Google sign-in couldn't be started.",
      );
    } finally {
      setBusy(null);
    }
  };

  const visibleError = formError ?? sessionError;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <Ionicons name="heart" size={18} color={colors.white} />
          </View>
          <Text style={styles.brand}>bond</Text>
          <Text style={styles.brandDot}>.</Text>
        </View>

        <View style={styles.heroArt}>
          <View style={styles.orbit}>
            <View style={styles.orbitDotOne} />
            <View style={styles.orbitDotTwo} />
            <View style={styles.heartHalo}>
              <Ionicons name="heart" size={50} color={colors.pink} />
            </View>
            <View style={styles.noteOne}>
              <Text style={styles.noteEmoji}>💌</Text>
            </View>
            <View style={styles.noteTwo}>
              <Text style={styles.noteEmoji}>✨</Text>
            </View>
          </View>
        </View>

        <Text style={styles.eyebrow}>A SMALL SPACE FOR BIG FEELINGS</Text>
        <Text style={styles.title}>
          Make room{"\n"}for <Text style={styles.pink}>us.</Text>
        </Text>
        <Text style={styles.description}>
          {invitationId
            ? "Sign in with the email address your partner invited to join your private space."
            : "Sign in to keep your relationship space private and in sync."}
        </Text>

        <View style={styles.form}>
          <Text style={styles.fieldLabel}>EMAIL ADDRESS</Text>
          <TextInput
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              setFormError(null);
            }}
            placeholder="you@example.com"
            placeholderTextColor={colors.muted}
            style={styles.input}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            accessibilityLabel="Your email address"
            editable={!busy}
          />

          <Pressable
            onPress={requestMagicLink}
            disabled={!ready || Boolean(busy)}
            style={[
              styles.primaryButton,
              (!ready || Boolean(busy)) && styles.buttonDisabled,
            ]}
            accessibilityRole="button"
          >
            {busy === "email" ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <Text style={styles.primaryButtonText}>Email me a sign-in link</Text>
                <Ionicons name="arrow-forward" size={18} color={colors.white} />
              </>
            )}
          </Pressable>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerLabel}>OR</Text>
            <View style={styles.dividerLine} />
          </View>

          <Pressable
            onPress={continueWithGoogle}
            disabled={!ready || Boolean(busy)}
            style={[
              styles.googleButton,
              (!ready || Boolean(busy)) && styles.buttonDisabled,
            ]}
            accessibilityRole="button"
          >
            {busy === "google" ? (
              <ActivityIndicator color={colors.ink} />
            ) : (
              <>
                <Ionicons name="logo-google" size={17} color={colors.ink} />
                <Text style={styles.googleButtonText}>Continue with Google</Text>
              </>
            )}
          </Pressable>
        </View>

        {visibleError ? (
          <View style={styles.errorBox} accessibilityRole="alert">
            <Ionicons name="alert-circle-outline" size={17} color="#B4234D" />
            <Text style={styles.errorText}>{visibleError}</Text>
          </View>
        ) : null}
        {notice ? (
          <View style={styles.noticeBox} accessibilityLiveRegion="polite">
            <Ionicons name="mail-open-outline" size={17} color={colors.success} />
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}
        {!ready ? (
          <View style={styles.configBox}>
            <Text style={styles.configTitle}>Account sign-in needs setup</Text>
            <Text style={styles.configText}>{supabaseConfigError}</Text>
            <Text style={styles.configText}>
              Add your development project settings to .env, then restart Expo.
            </Text>
          </View>
        ) : null}

        <View style={styles.privacyNote}>
          <Ionicons name="lock-closed-outline" size={14} color={colors.muted} />
          <Text style={styles.privacyText}>
            Your private space starts with a secure sign-in.
          </Text>
        </View>
        <Pressable
          onPress={onContinueDemo}
          style={styles.demoButton}
          accessibilityRole="button"
        >
          <Text style={styles.demoText}>Explore the local prototype demo</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: {
    flexGrow: 1,
    paddingHorizontal: 27,
    paddingTop: 16,
    paddingBottom: 26,
  },
  brandRow: { flexDirection: "row", alignItems: "center" },
  brandMark: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: colors.pink,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-8deg" }],
  },
  brand: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 23,
    marginLeft: 8,
    letterSpacing: -1,
  },
  brandDot: { color: colors.pink, fontFamily: font.bold, fontSize: 23 },
  heroArt: { height: 180, alignItems: "center", justifyContent: "center" },
  orbit: {
    width: 154,
    height: 154,
    borderRadius: 77,
    borderWidth: 1,
    borderColor: "#FFD9E5",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF1F6",
  },
  heartHalo: {
    width: 96,
    height: 96,
    borderRadius: 35,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  orbitDotOne: {
    position: "absolute",
    top: 11,
    left: 18,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#F6B5C9",
  },
  orbitDotTwo: {
    position: "absolute",
    right: 10,
    bottom: 29,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.purple,
  },
  noteOne: {
    position: "absolute",
    top: 9,
    right: -1,
    backgroundColor: colors.white,
    width: 39,
    height: 39,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
  },
  noteTwo: {
    position: "absolute",
    bottom: 9,
    left: -1,
    backgroundColor: colors.white,
    width: 37,
    height: 37,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
  },
  noteEmoji: { fontSize: 17 },
  eyebrow: {
    color: colors.pink,
    fontFamily: font.bold,
    fontSize: 9,
    letterSpacing: 1.4,
  },
  title: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 39,
    lineHeight: 43,
    letterSpacing: -1.4,
    marginTop: 7,
  },
  pink: { color: colors.pink },
  description: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  form: { marginTop: 21 },
  fieldLabel: {
    color: colors.muted,
    fontFamily: font.bold,
    fontSize: 9,
    letterSpacing: 1.3,
    marginBottom: 7,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingHorizontal: 14,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 14,
  },
  primaryButton: {
    height: 51,
    backgroundColor: colors.pink,
    borderRadius: 16,
    paddingHorizontal: 18,
    marginTop: 12,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
    elevation: 3,
  },
  primaryButtonText: {
    color: colors.white,
    fontFamily: font.bold,
    fontSize: 13,
  },
  buttonDisabled: { opacity: 0.52 },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginVertical: 15,
  },
  dividerLine: { height: 1, flex: 1, backgroundColor: colors.line },
  dividerLabel: {
    color: colors.muted,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 1.2,
  },
  googleButton: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },
  googleButtonText: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 12,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    marginTop: 14,
    padding: 11,
    borderRadius: 12,
    backgroundColor: "#FFF0F3",
  },
  errorText: {
    flex: 1,
    color: "#8F1D3D",
    fontFamily: font.medium,
    fontSize: 10,
    lineHeight: 15,
  },
  noticeBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    marginTop: 14,
    padding: 11,
    borderRadius: 12,
    backgroundColor: "#EFFAF3",
  },
  noticeText: {
    flex: 1,
    color: colors.success,
    fontFamily: font.semiBold,
    fontSize: 10,
    lineHeight: 15,
  },
  configBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 13,
    backgroundColor: colors.lilac,
  },
  configTitle: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 11,
    marginBottom: 4,
  },
  configText: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 3,
  },
  privacyNote: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 17,
  },
  privacyText: { color: colors.muted, fontFamily: font.medium, fontSize: 9 },
  demoButton: { alignSelf: "center", paddingVertical: 13, paddingHorizontal: 8, marginTop: 3 },
  demoText: { color: colors.purple, fontFamily: font.bold, fontSize: 10 },
});
