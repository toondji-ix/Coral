import { Ionicons } from "@expo/vector-icons";
import { Session } from "@supabase/supabase-js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import { sendMagicLink, signOut } from "../services/auth";
import {
  acceptPartnerInvitation,
  cancelPartnerInvitation,
  createPartnerInvitation,
  loadIncomingInvitation,
  loadMyCouple,
  loadMyOutgoingInvitation,
} from "../services/couples";
import { colors, font } from "../theme";

interface CoupleSetupScreenProps {
  session: Session;
  invitationId: string | null;
  onClearInvitation: () => void;
}

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

function formatExpiry(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "soon";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function CoupleSetupScreen({
  session,
  invitationId,
  onClearInvitation,
}: CoupleSetupScreenProps) {
  const queryClient = useQueryClient();
  const userId = session.user.id;
  const [email, setEmail] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const coupleQuery = useQuery({
    queryKey: ["my-couple", userId],
    queryFn: loadMyCouple,
    refetchInterval: (query) => (query.state.data ? false : 10_000),
  });
  const incomingQuery = useQuery({
    queryKey: ["incoming-invitation", userId, invitationId],
    queryFn: () => loadIncomingInvitation(invitationId),
    enabled: !coupleQuery.data,
  });
  const outgoingQuery = useQuery({
    queryKey: ["outgoing-invitation", userId],
    queryFn: loadMyOutgoingInvitation,
    enabled: !coupleQuery.data,
    refetchInterval: (query) => (query.state.data ? 10_000 : false),
  });

  const inviteMutation = useMutation({
    mutationFn: async (targetEmail: string) => {
      const invitation = await createPartnerInvitation(targetEmail);
      await sendMagicLink(invitation.email, invitation.id);
      return invitation;
    },
    onSuccess: async (invitation) => {
      setActionError(null);
      setNotice(`A secure sign-in link was sent to ${invitation.email}.`);
      setEmail("");
      await queryClient.invalidateQueries({
        queryKey: ["outgoing-invitation", userId],
      });
    },
    onError: async (error) => {
      setNotice(null);
      setActionError(messageFromError(error));
      await queryClient.invalidateQueries({
        queryKey: ["outgoing-invitation", userId],
      });
    },
  });

  const acceptMutation = useMutation({
    mutationFn: acceptPartnerInvitation,
    onSuccess: async () => {
      setActionError(null);
      setNotice("You're connected. Your shared space is ready.");
      onClearInvitation();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["my-couple", userId] }),
        queryClient.invalidateQueries({
          queryKey: ["outgoing-invitation", userId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["incoming-invitation", userId],
        }),
      ]);
    },
    onError: (error) => {
      setNotice(null);
      setActionError(messageFromError(error));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: cancelPartnerInvitation,
    onSuccess: async () => {
      setActionError(null);
      setNotice("The invitation is no longer active.");
      onClearInvitation();
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["outgoing-invitation", userId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["incoming-invitation", userId],
        }),
        queryClient.invalidateQueries({ queryKey: ["my-couple", userId] }),
      ]);
    },
    onError: (error) => {
      setNotice(null);
      setActionError(messageFromError(error));
    },
  });

  const isBusy =
    inviteMutation.isPending ||
    acceptMutation.isPending ||
    cancelMutation.isPending;
  const incoming = incomingQuery.data;
  const outgoing = outgoingQuery.data;
  const isLoading =
    coupleQuery.isLoading ||
    (!coupleQuery.data &&
      (incomingQuery.isLoading || outgoingQuery.isLoading));
  const loadError =
    coupleQuery.error ?? incomingQuery.error ?? outgoingQuery.error;

  const retryQueries = () => {
    setActionError(null);
    void Promise.all([
      coupleQuery.refetch(),
      incomingQuery.refetch(),
      outgoingQuery.refetch(),
    ]);
  };

  const handleSignOut = async () => {
    setSignOutError(null);
    try {
      await signOut();
    } catch (error) {
      setSignOutError(messageFromError(error));
    }
  };

  const showInvitationForm = !coupleQuery.data && !incoming && !outgoing;
  const invalidInvitationLink =
    Boolean(invitationId) && !coupleQuery.data && !incoming;
  const outgoingExpired = outgoing
    ? new Date(outgoing.expires_at).getTime() <= Date.now()
    : false;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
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
          <View style={styles.heroArt}>
            <View style={styles.heartHalo}>
              <Ionicons name="heart" size={30} color={colors.pink} />
            </View>
            <View style={styles.orbitDot} />
            <View style={styles.noteBadge}>
              <Ionicons name="mail-open-outline" size={18} color={colors.purple} />
            </View>
          </View>
          <Text style={styles.eyebrow}>A LITTLE CLOSER, TOGETHER</Text>
          <Text style={styles.title}>
            Your space is ready{"\n"}for <Text style={styles.titleAccent}>two.</Text>
          </Text>
          <Text style={styles.description}>
            Invite your person to join you. Your shared space opens when they
            accept using the email you invited.
          </Text>
        </View>

        {isLoading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.pink} />
            <Text style={styles.loadingText}>Checking your shared space…</Text>
          </View>
        ) : null}

        {loadError ? (
          <View style={styles.errorCard} accessibilityRole="alert">
            <Ionicons name="alert-circle-outline" size={19} color="#B4234D" />
            <View style={styles.errorCopy}>
              <Text style={styles.errorTitle}>We couldn't load your couple space.</Text>
              <Text style={styles.errorText}>{messageFromError(loadError)}</Text>
              <Pressable onPress={retryQueries} style={styles.inlineButton}>
                <Text style={styles.inlineButtonText}>Try again</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {!isLoading && !loadError && coupleQuery.data ? (
          <View style={styles.connectedCard}>
            <View style={styles.connectedIcon}>
              <Ionicons name="people" size={24} color={colors.success} />
            </View>
            <Text style={styles.connectedEyebrow}>YOUR SHARED SPACE</Text>
            <Text style={styles.connectedTitle}>You're connected.</Text>
            <Text style={styles.connectedCopy}>
              You and {coupleQuery.data.partner_name} are together in Bond.
              Couple chat and shared activities will arrive in the next phase.
            </Text>
            <View style={styles.partnerRow}>
              <View style={styles.partnerAvatar}>
                <Text style={styles.partnerInitials}>
                  {initials(coupleQuery.data.partner_name) || "♥"}
                </Text>
              </View>
              <View style={styles.partnerDetails}>
                <Text style={styles.partnerName}>
                  {coupleQuery.data.partner_name}
                </Text>
                <Text style={styles.partnerCaption}>Your Bond partner</Text>
              </View>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
            </View>
          </View>
        ) : null}

        {!isLoading && !loadError && !coupleQuery.data && incoming ? (
          <View style={styles.invitationCard}>
            <View style={styles.cardTopline}>
              <View style={styles.invitationIcon}>
                <Ionicons name="mail-open" size={19} color={colors.pink} />
              </View>
              <Text style={styles.cardKicker}>A NOTE FOR YOU</Text>
            </View>
            <Text style={styles.cardTitle}>
              {incoming.status === "pending"
                ? `${incoming.inviter_name} invited you in.`
                : "This invitation is no longer active."}
            </Text>
            <Text style={styles.cardCopy}>
              {incoming.status === "pending"
                ? `Accept to create a private shared space with ${incoming.inviter_name}. This invite expires ${formatExpiry(incoming.expires_at)}.`
                : incoming.status === "expired"
                  ? "Ask your partner to send a new invitation to this email address."
                  : incoming.status === "accepted"
                    ? "This invitation was already accepted. Refresh your couple space to continue."
                    : "The person who invited you has cancelled this invitation."}
            </Text>
            {incoming.status === "pending" ? (
              <View style={styles.buttonStack}>
                <PrimaryButton
                  label="Accept invitation"
                  icon="heart"
                  disabled={isBusy}
                  onPress={() => acceptMutation.mutate(incoming.invitation_id)}
                />
                <SecondaryButton
                  label="Not now"
                  disabled={isBusy}
                  onPress={() => cancelMutation.mutate(incoming.invitation_id)}
                />
              </View>
            ) : (
              <SecondaryButton
                label="Back to my space"
                disabled={isBusy}
                onPress={onClearInvitation}
              />
            )}
          </View>
        ) : null}

        {!isLoading && !loadError && invalidInvitationLink ? (
          <View style={styles.invitationCard} accessibilityRole="alert">
            <View style={styles.cardTopline}>
              <View style={styles.invitationIcon}>
                <Ionicons name="lock-closed-outline" size={18} color={colors.pink} />
              </View>
              <Text style={styles.cardKicker}>INVITATION LINK</Text>
            </View>
            <Text style={styles.cardTitle}>This invite isn’t for this account.</Text>
            <Text style={styles.cardCopy}>
              Sign in with the email address your partner invited, or return to
              your own space.
            </Text>
            <SecondaryButton
              label="Back to my space"
              onPress={onClearInvitation}
            />
          </View>
        ) : null}

        {!isLoading &&
        !loadError &&
        !invitationId &&
        !coupleQuery.data &&
        !incoming &&
        outgoing ? (
          <View style={styles.invitationCard}>
            <View style={styles.cardTopline}>
              <View style={styles.invitationIcon}>
                <Ionicons
                  name={outgoingExpired ? "time-outline" : "mail"}
                  size={19}
                  color={outgoingExpired ? colors.muted : colors.pink}
                />
              </View>
              <Text style={styles.cardKicker}>
                {outgoingExpired ? "INVITATION EXPIRED" : "INVITATION SENT"}
              </Text>
            </View>
            <Text style={styles.cardTitle}>
              {outgoingExpired ? "Ready for another try?" : "The note is on its way."}
            </Text>
            <Text style={styles.cardCopy}>
              {outgoingExpired
                ? `The invitation to ${outgoing.invited_email} expired. Send a fresh sign-in link to try again.`
                : `We sent a secure sign-in link to ${outgoing.invited_email}. It expires ${formatExpiry(outgoing.expires_at)}.`}
            </Text>
            <View style={styles.buttonStack}>
              <PrimaryButton
                label={outgoingExpired ? "Send a new invite" : "Resend sign-in link"}
                icon="paper-plane-outline"
                disabled={isBusy}
                loading={inviteMutation.isPending}
                onPress={() => {
                  setActionError(null);
                  inviteMutation.mutate(outgoing.invited_email);
                }}
              />
              <SecondaryButton
                label="Cancel invitation"
                disabled={isBusy}
                onPress={() => cancelMutation.mutate(outgoing.id)}
              />
              <Pressable
                onPress={retryQueries}
                style={styles.refreshButton}
                accessibilityRole="button"
              >
                <Ionicons name="refresh-outline" size={14} color={colors.purple} />
                <Text style={styles.inlineButtonText}>Refresh status</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {!isLoading && !loadError && !invitationId && showInvitationForm ? (
          <View style={styles.formCard}>
            <View style={styles.cardTopline}>
              <View style={styles.invitationIcon}>
                <Ionicons name="send-outline" size={18} color={colors.pink} />
              </View>
              <Text style={styles.cardKicker}>YOUR FIRST STEP TOGETHER</Text>
            </View>
            <Text style={styles.cardTitle}>Invite your person.</Text>
            <Text style={styles.cardCopy}>
              We’ll email a secure sign-in link. Only the invited email can
              accept, and each person can belong to one active couple.
            </Text>
            <Text style={styles.fieldLabel}>PARTNER'S EMAIL</Text>
            <TextInput
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setActionError(null);
                setNotice(null);
              }}
              placeholder="partner@example.com"
              placeholderTextColor={colors.muted}
              style={styles.input}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              accessibilityLabel="Partner's email address"
              editable={!isBusy}
            />
            <PrimaryButton
              label="Send partner invite"
              icon="arrow-forward"
              disabled={!email.trim() || isBusy}
              loading={inviteMutation.isPending}
              onPress={() => {
                setActionError(null);
                setNotice(null);
                inviteMutation.mutate(email.trim());
              }}
            />
          </View>
        ) : null}

        {actionError ? (
          <View style={styles.feedbackError} accessibilityRole="alert">
            <Ionicons name="alert-circle-outline" size={16} color="#B4234D" />
            <Text style={styles.feedbackErrorText}>{actionError}</Text>
          </View>
        ) : null}
        {notice ? (
          <View style={styles.feedbackNotice} accessibilityLiveRegion="polite">
            <Ionicons name="checkmark-circle-outline" size={16} color={colors.success} />
            <Text style={styles.feedbackNoticeText}>{notice}</Text>
          </View>
        ) : null}
        {signOutError ? (
          <Text style={styles.signOutError} accessibilityRole="alert">
            {signOutError}
          </Text>
        ) : null}

        <View style={styles.privacyNote}>
          <Ionicons name="lock-closed-outline" size={14} color={colors.muted} />
          <Text style={styles.privacyText}>
            Invitations are private to the sender and invited email.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

interface ButtonProps {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
}

function PrimaryButton({
  label,
  icon,
  disabled = false,
  loading = false,
  onPress,
}: ButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.primaryButton,
        (disabled || loading) && styles.buttonDisabled,
      ]}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator color={colors.white} />
      ) : (
        <>
          <Text style={styles.primaryButtonText}>{label}</Text>
          {icon ? <Ionicons name={icon} size={17} color={colors.white} /> : null}
        </>
      )}
    </Pressable>
  );
}

function SecondaryButton({
  label,
  disabled = false,
  onPress,
}: ButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.secondaryButton, disabled && styles.buttonDisabled]}
      accessibilityRole="button"
    >
      <Text style={styles.secondaryButtonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: {
    flexGrow: 1,
    paddingHorizontal: 23,
    paddingTop: 15,
    paddingBottom: 34,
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
  hero: { marginTop: 28 },
  heroArt: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: "#FFF0F5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 17,
  },
  heartHalo: {
    width: 43,
    height: 43,
    borderRadius: 16,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  orbitDot: {
    position: "absolute",
    top: 5,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.purple,
  },
  noteBadge: {
    position: "absolute",
    width: 29,
    height: 29,
    borderRadius: 11,
    right: -9,
    bottom: -3,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    elevation: 2,
  },
  eyebrow: { color: colors.pink, fontFamily: font.bold, fontSize: 9, letterSpacing: 1.35 },
  title: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -1,
    marginTop: 7,
  },
  titleAccent: { color: colors.pink },
  description: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
    maxWidth: 350,
  },
  loading: {
    minHeight: 155,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: { color: colors.muted, fontFamily: font.medium, fontSize: 11 },
  invitationCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    marginTop: 25,
  },
  formCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 18,
    marginTop: 25,
  },
  cardTopline: { flexDirection: "row", alignItems: "center", gap: 9 },
  invitationIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.blush,
    alignItems: "center",
    justifyContent: "center",
  },
  cardKicker: { color: colors.pink, fontFamily: font.bold, fontSize: 8, letterSpacing: 1.1 },
  cardTitle: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    marginTop: 14,
  },
  cardCopy: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 6,
  },
  fieldLabel: {
    color: colors.muted,
    fontFamily: font.bold,
    fontSize: 8,
    letterSpacing: 1.2,
    marginTop: 18,
    marginBottom: 7,
  },
  input: {
    height: 47,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.canvas,
    borderRadius: 13,
    paddingHorizontal: 13,
    color: colors.ink,
    fontFamily: font.medium,
    fontSize: 13,
  },
  buttonStack: { gap: 8, marginTop: 18 },
  primaryButton: {
    minHeight: 48,
    backgroundColor: colors.pink,
    borderRadius: 15,
    marginTop: 15,
    paddingHorizontal: 15,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  primaryButtonText: { color: colors.white, fontFamily: font.bold, fontSize: 12 },
  buttonDisabled: { opacity: 0.52 },
  secondaryButton: {
    minHeight: 43,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.white,
  },
  secondaryButtonText: { color: colors.purple, fontFamily: font.bold, fontSize: 11 },
  refreshButton: {
    minHeight: 35,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  inlineButton: { alignSelf: "flex-start", marginTop: 8, paddingVertical: 5 },
  inlineButtonText: { color: colors.purple, fontFamily: font.bold, fontSize: 10 },
  connectedCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 19,
    marginTop: 25,
    alignItems: "flex-start",
  },
  connectedIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "#EFFAF3",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  connectedEyebrow: { color: colors.success, fontFamily: font.bold, fontSize: 8, letterSpacing: 1.1 },
  connectedTitle: { color: colors.ink, fontFamily: font.bold, fontSize: 23, marginTop: 5 },
  connectedCopy: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
  },
  partnerRow: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    backgroundColor: colors.canvas,
    borderRadius: 15,
    padding: 11,
    marginTop: 17,
    gap: 10,
  },
  partnerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 15,
    backgroundColor: colors.lilac,
    alignItems: "center",
    justifyContent: "center",
  },
  partnerInitials: { color: colors.purple, fontFamily: font.bold, fontSize: 12 },
  partnerDetails: { flex: 1 },
  partnerName: { color: colors.ink, fontFamily: font.bold, fontSize: 11 },
  partnerCaption: { color: colors.muted, fontFamily: font.medium, fontSize: 9, marginTop: 2 },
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
  feedbackError: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    marginTop: 13,
    padding: 11,
    borderRadius: 12,
    backgroundColor: "#FFF0F3",
  },
  feedbackErrorText: {
    flex: 1,
    color: "#8F1D3D",
    fontFamily: font.medium,
    fontSize: 10,
    lineHeight: 15,
  },
  feedbackNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
    marginTop: 13,
    padding: 11,
    borderRadius: 12,
    backgroundColor: "#EFFAF3",
  },
  feedbackNoticeText: {
    flex: 1,
    color: colors.success,
    fontFamily: font.semiBold,
    fontSize: 10,
    lineHeight: 15,
  },
  signOutError: {
    color: "#8F1D3D",
    fontFamily: font.medium,
    fontSize: 10,
    textAlign: "right",
    marginTop: 7,
  },
  privacyNote: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 18,
  },
  privacyText: { color: colors.muted, fontFamily: font.medium, fontSize: 9 },
});
