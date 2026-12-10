import { Ionicons } from "@expo/vector-icons";
import { Session } from "@supabase/supabase-js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { signOut } from "../services/auth";
import { getSupabaseClient } from "../services/supabaseClient";
import { colors, font } from "../theme";
import { LoveLanguage } from "../types";
import { Database } from "../types/database.types";

const loveLanguages: LoveLanguage[] = [
  "Quality Time",
  "Acts of Service",
  "Words of Affirmation",
  "Receiving Gifts",
];

type ProfileRow = Database["public"]["Tables"]["users"]["Row"];

function isLoveLanguage(value: string | null): value is LoveLanguage {
  return loveLanguages.some((language) => language === value);
}

async function loadProfile(userId: string): Promise<ProfileRow | null> {
  const { data, error } = await getSupabaseClient()
    .from("users")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

interface ProfileSetupScreenProps {
  session: Session;
  sessionError: string | null;
  clearSessionError: () => void;
}

export function ProfileSetupScreen({
  session,
  sessionError,
  clearSessionError,
}: ProfileSetupScreenProps) {
  const queryClient = useQueryClient();
  const metadataName =
    session.user.user_metadata.name ?? session.user.user_metadata.full_name ?? "";
  const [name, setName] = useState(metadataName);
  const [selections, setSelections] = useState<LoveLanguage[]>([]);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const profileQuery = useQuery({
    queryKey: ["profile", session.user.id],
    queryFn: () => loadProfile(session.user.id),
  });

  useEffect(() => {
    if (!profileQuery.data) return;
    setName(profileQuery.data.name || metadataName);
    setSelections(
      [
        profileQuery.data.love_language,
        profileQuery.data.secondary_love_language,
      ].filter(isLoveLanguage),
    );
  }, [metadataName, profileQuery.data]);

  const saveProfile = useMutation({
    mutationFn: async () => {
      const email = session.user.email;
      if (!email) {
        throw new Error("Your sign-in provider did not share an email address.");
      }
      const profile = profileQuery.data;
      const { data, error } = await getSupabaseClient()
        .from("users")
        .upsert(
          {
            id: session.user.id,
            email,
            name: name.trim(),
            avatar_url: profile?.avatar_url ?? null,
            love_language: selections[0],
            secondary_love_language: selections[1],
            relationship_status: profile?.relationship_status ?? "dating",
          },
          { onConflict: "id" },
        )
        .select("*")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(["profile", session.user.id], profile);
    },
  });

  const profileIsComplete = Boolean(
    profileQuery.data?.name.trim() &&
      profileQuery.data.love_language &&
      profileQuery.data.secondary_love_language,
  );
  const profileIsSaved = Boolean(
    profileIsComplete &&
      profileQuery.data &&
      name.trim() === profileQuery.data.name &&
      selections[0] === profileQuery.data.love_language &&
      selections[1] === profileQuery.data.secondary_love_language,
  );

  const toggleLanguage = (language: LoveLanguage) => {
    setSelections((current) => {
      if (current.includes(language)) {
        return current.filter((value) => value !== language);
      }
      return current.length < 2 ? [...current, language] : [current[1], language];
    });
    saveProfile.reset();
  };

  const handleSignOut = async () => {
    setSignOutError(null);
    try {
      await signOut();
    } catch (error) {
      setSignOutError(
        error instanceof Error ? error.message : "We couldn't sign you out.",
      );
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <Ionicons name="heart" size={15} color={colors.white} />
          </View>
          <Text style={styles.brand}>bond</Text>
        </View>
        <Pressable
          onPress={handleSignOut}
          style={styles.signOutButton}
          accessibilityRole="button"
        >
          <Ionicons name="log-out-outline" size={16} color={colors.purple} />
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      </View>

      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Ionicons name="shield-checkmark-outline" size={27} color={colors.success} />
        </View>
        <Text style={styles.eyebrow}>YOUR SPACE, YOURS</Text>
        <Text style={styles.title}>A little about{"\n"}you.</Text>
        <Text style={styles.description}>
          Your profile is private to your account. Choose the two ways you feel
          most loved to personalize Bond.
        </Text>
      </View>

      {sessionError ? (
        <View style={styles.errorInline} accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={16} color="#B4234D" />
          <Text style={styles.errorText}>{sessionError}</Text>
          <Pressable onPress={clearSessionError} accessibilityRole="button">
            <Text style={styles.retryText}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}

      {profileQuery.isLoading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.pink} />
          <Text style={styles.loadingText}>Loading your private profile…</Text>
        </View>
      ) : profileQuery.isError ? (
        <View style={styles.errorCard} accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={19} color="#B4234D" />
          <View style={styles.errorCopy}>
            <Text style={styles.errorTitle}>We couldn't load your profile.</Text>
            <Text style={styles.errorText}>
              Confirm the Phase 1 database migration has been applied, then try again.
            </Text>
            <Text style={styles.errorDetail}>{profileQuery.error.message}</Text>
            <Pressable
              onPress={() => void profileQuery.refetch()}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          {profileIsSaved ? (
            <View style={styles.successCard} accessibilityLiveRegion="polite">
              <Ionicons name="checkmark-circle" size={18} color={colors.success} />
              <Text style={styles.successText}>Your profile is saved securely.</Text>
            </View>
          ) : null}
          <View style={styles.form}>
            <Text style={styles.fieldLabel}>YOUR NAME</Text>
            <TextInput
              value={name}
              onChangeText={(value) => {
                setName(value);
                saveProfile.reset();
              }}
              placeholder="What should we call you?"
              placeholderTextColor={colors.muted}
              style={styles.input}
              autoCapitalize="words"
              autoComplete="name"
              accessibilityLabel="Your name"
            />
            <Text style={[styles.fieldLabel, styles.languageLabel]}>
              YOUR LOVE LANGUAGES · PICK TWO
            </Text>
            <View style={styles.languageList}>
              {loveLanguages.map((language) => {
                const rank = selections.indexOf(language);
                return (
                  <Pressable
                    key={language}
                    onPress={() => toggleLanguage(language)}
                    style={[
                      styles.languageChip,
                      rank >= 0 && styles.languageChipSelected,
                    ]}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: rank >= 0 }}
                  >
                    <Text
                      style={[
                        styles.languageText,
                        rank >= 0 && styles.languageTextSelected,
                      ]}
                    >
                      {language}
                    </Text>
                    {rank >= 0 ? (
                      <View style={styles.rankBadge}>
                        <Text style={styles.rankText}>{rank + 1}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            {saveProfile.error ? (
              <View style={styles.errorInline} accessibilityRole="alert">
                <Ionicons name="alert-circle-outline" size={16} color="#B4234D" />
                <Text style={styles.errorText}>{saveProfile.error.message}</Text>
              </View>
            ) : null}
            <Pressable
              onPress={() => saveProfile.mutate()}
              disabled={
                !name.trim() ||
                selections.length !== 2 ||
                saveProfile.isPending
              }
              style={[
                styles.primaryButton,
                (!name.trim() ||
                  selections.length !== 2 ||
                  saveProfile.isPending) &&
                  styles.buttonDisabled,
              ]}
              accessibilityRole="button"
            >
              {saveProfile.isPending ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <>
                  <Text style={styles.primaryButtonText}>
                    {profileIsComplete ? "Save profile changes" : "Save my profile"}
                  </Text>
                  <Ionicons name="arrow-forward" size={17} color={colors.white} />
                </>
              )}
            </Pressable>
          </View>
          <View style={styles.phaseNote}>
            <Ionicons name="sparkles-outline" size={17} color={colors.purple} />
            <Text style={styles.phaseNoteText}>
              Account and profile are connected. Couple invitations and shared
              features will be added in the next phases.
            </Text>
          </View>
        </>
      )}

      {signOutError ? (
        <Text style={styles.signOutError} accessibilityRole="alert">
          {signOutError}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    paddingHorizontal: 23,
    paddingTop: 15,
    paddingBottom: 30,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandRow: { flexDirection: "row", alignItems: "center" },
  brandMark: {
    width: 29,
    height: 29,
    borderRadius: 11,
    backgroundColor: colors.pink,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: { color: colors.ink, fontFamily: font.bold, fontSize: 20, marginLeft: 7 },
  signOutButton: { flexDirection: "row", alignItems: "center", gap: 5, padding: 8 },
  signOutText: { color: colors.purple, fontFamily: font.bold, fontSize: 10 },
  hero: { marginTop: 37 },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 17,
    backgroundColor: "#EFFAF3",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  eyebrow: { color: colors.pink, fontFamily: font.bold, fontSize: 9, letterSpacing: 1.35 },
  title: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 35,
    lineHeight: 39,
    letterSpacing: -1,
    marginTop: 7,
  },
  description: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
    maxWidth: 330,
  },
  loading: {
    minHeight: 160,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: { color: colors.muted, fontFamily: font.medium, fontSize: 11 },
  form: { marginTop: 24 },
  fieldLabel: {
    color: colors.muted,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 1.2,
    marginBottom: 7,
  },
  languageLabel: { marginTop: 21 },
  input: {
    height: 47,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    borderRadius: 13,
    paddingHorizontal: 13,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 13,
  },
  languageList: { gap: 8 },
  languageChip: {
    minHeight: 44,
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  languageChipSelected: { borderColor: colors.pink, backgroundColor: "#FFF7FA" },
  languageText: { color: colors.body, fontFamily: font.semiBold, fontSize: 11 },
  languageTextSelected: { color: colors.pinkDark, fontFamily: font.bold },
  rankBadge: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: colors.pink,
    alignItems: "center",
    justifyContent: "center",
  },
  rankText: { color: colors.white, fontFamily: font.bold, fontSize: 10 },
  primaryButton: {
    height: 49,
    backgroundColor: colors.pink,
    borderRadius: 15,
    marginTop: 17,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  primaryButtonText: { color: colors.white, fontFamily: font.bold, fontSize: 12 },
  buttonDisabled: { opacity: 0.5 },
  successCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#EFFAF3",
    borderRadius: 12,
    padding: 11,
    marginTop: 21,
  },
  successText: { color: colors.success, fontFamily: font.bold, fontSize: 10 },
  errorCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: "#FFF0F3",
    borderRadius: 13,
    padding: 13,
    marginTop: 22,
  },
  errorCopy: { flex: 1 },
  errorTitle: { color: "#8F1D3D", fontFamily: font.bold, fontSize: 11 },
  errorText: {
    color: "#8F1D3D",
    fontFamily: font.medium,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  errorDetail: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 8,
    lineHeight: 12,
    marginTop: 7,
  },
  retryButton: { alignSelf: "flex-start", paddingVertical: 8, paddingRight: 8 },
  retryText: { color: colors.pinkDark, fontFamily: font.bold, fontSize: 10 },
  errorInline: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    marginTop: 12,
  },
  phaseNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 20,
    padding: 12,
    borderRadius: 13,
    backgroundColor: colors.lilac,
  },
  phaseNoteText: {
    flex: 1,
    color: colors.purple,
    fontFamily: font.medium,
    fontSize: 9,
    lineHeight: 14,
  },
  signOutError: {
    color: "#8F1D3D",
    fontFamily: font.medium,
    fontSize: 10,
    textAlign: "right",
    marginTop: 7,
  },
});
