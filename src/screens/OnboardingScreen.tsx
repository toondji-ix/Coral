import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useBondStore } from "../store/useBondStore";
import { colors, font } from "../theme";
import { LoveLanguage } from "../types";

const languages: {
  name: LoveLanguage;
  icon: keyof typeof Ionicons.glyphMap;
  detail: string;
  color: string;
}[] = [
  {
    name: "Quality Time",
    icon: "time-outline",
    detail: "Undivided attention, shared moments",
    color: colors.pink,
  },
  {
    name: "Acts of Service",
    icon: "hand-left-outline",
    detail: "Thoughtful help in everyday life",
    color: "#49A985",
  },
  {
    name: "Words of Affirmation",
    icon: "chatbubble-ellipses-outline",
    detail: "Encouragement, gratitude, kind words",
    color: colors.purple,
  },
  {
    name: "Receiving Gifts",
    icon: "gift-outline",
    detail: "Meaningful gestures and surprises",
    color: "#E5A94F",
  },
];

export function OnboardingScreen() {
  const [name, setName] = useState("Alex");
  const [email, setEmail] = useState("alex@example.com");
  const [partnerName, setPartnerName] = useState("Maya");
  const [partnerEmail, setPartnerEmail] = useState("maya@example.com");
  const [selections, setSelections] = useState<LoveLanguage[]>([]);
  const screen = useBondStore((state) => state.screen);
  const createProfile = useBondStore((state) => state.createProfile);
  const setLoveLanguages = useBondStore((state) => state.setLoveLanguages);
  const acceptInvitation = useBondStore((state) => state.acceptInvitation);

  if (screen === "welcome") {
    return (
      <ScrollView
        contentContainerStyle={styles.welcome}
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
              <Ionicons name="heart" size={54} color={colors.pink} />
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
        <Text style={styles.welcomeTitle}>Make room{"\n"}for <Text style={styles.pink}>us.</Text></Text>
        <Text style={styles.welcomeCopy}>
          Little questions, shared plans, and the everyday things that bring you closer.
        </Text>
        <View style={styles.form}>
          <Text style={styles.fieldLabel}>YOUR NAME</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="What should we call you?"
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel="Your name"
          />
          <Text style={[styles.fieldLabel, { marginTop: 14 }]}>EMAIL ADDRESS</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={colors.muted}
            style={styles.input}
            keyboardType="email-address"
            autoCapitalize="none"
            accessibilityLabel="Your email address"
          />
          <Pressable
            onPress={() => {
              if (name.trim() && email.includes("@")) {
                createProfile(name.trim(), email.trim());
              }
            }}
            style={styles.primaryButton}
            accessibilityRole="button"
          >
            <Text style={styles.primaryButtonText}>Start your story</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.white} />
          </Pressable>
          <Text style={styles.demoNote}>
            Prototype mode · email verification is simulated
          </Text>
        </View>
      </ScrollView>
    );
  }

  if (screen === "quiz") {
    const toggleLanguage = (language: LoveLanguage) => {
      setSelections((current) => {
        if (current.includes(language)) {
          return current.filter((item) => item !== language);
        }
        return current.length < 2 ? [...current, language] : [current[1], language];
      });
    };

    return (
      <ScrollView contentContainerStyle={styles.flowPage}>
        <View style={styles.stepTop}>
          <View style={styles.brandRow}>
            <View style={styles.brandMarkSmall}>
              <Ionicons name="heart" size={14} color={colors.white} />
            </View>
            <Text style={styles.brandSmall}>bond</Text>
          </View>
          <Text style={styles.stepCount}>01 <Text style={styles.stepOf}>/ 02</Text></Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: "50%" }]} />
        </View>
        <Text style={styles.eyebrow}>FIRST, A LITTLE ABOUT YOU</Text>
        <Text style={styles.flowTitle}>How do you feel{"\n"}most loved?</Text>
        <Text style={styles.flowCopy}>
          Pick two, in order. There are no wrong answers—just little clues.
        </Text>
        <View style={styles.languageList}>
          {languages.map((language) => {
            const rank = selections.indexOf(language.name);
            return (
              <Pressable
                key={language.name}
                onPress={() => toggleLanguage(language.name)}
                style={[
                  styles.languageCard,
                  rank >= 0 && styles.languageCardSelected,
                ]}
              >
                <View style={[styles.languageIcon, { backgroundColor: `${language.color}17` }]}>
                  <Ionicons name={language.icon} size={21} color={language.color} />
                </View>
                <View style={styles.languageCopy}>
                  <Text style={styles.languageName}>{language.name}</Text>
                  <Text style={styles.languageDetail}>{language.detail}</Text>
                </View>
                {rank >= 0 ? (
                  <View style={styles.rankBadge}>
                    <Text style={styles.rankText}>{rank + 1}</Text>
                  </View>
                ) : (
                  <View style={styles.emptyRadio} />
                )}
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={() => {
            if (selections.length === 2) {
              setLoveLanguages(selections[0], selections[1]);
            }
          }}
          style={[styles.primaryButton, selections.length < 2 && styles.buttonDisabled]}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonText}>Continue</Text>
          <Ionicons name="arrow-forward" size={18} color={colors.white} />
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.flowPage} keyboardShouldPersistTaps="handled">
      <View style={styles.stepTop}>
        <View style={styles.brandRow}>
          <View style={styles.brandMarkSmall}>
            <Ionicons name="heart" size={14} color={colors.white} />
          </View>
          <Text style={styles.brandSmall}>bond</Text>
        </View>
        <Text style={styles.stepCount}>02 <Text style={styles.stepOf}>/ 02</Text></Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: "100%" }]} />
      </View>
      <View style={styles.inviteIllustration}>
        <View style={styles.inviteAvatar}>
          <Text style={styles.avatarLetter}>
            {name.trim().charAt(0).toUpperCase() || "A"}
          </Text>
        </View>
        <View style={styles.inviteHeart}>
          <Ionicons name="heart" size={18} color={colors.pink} />
        </View>
        <View style={[styles.inviteAvatar, styles.partnerAvatar]}>
          <Text style={[styles.avatarLetter, { color: colors.purple }]}>
            {partnerName.trim().charAt(0).toUpperCase() || "P"}
          </Text>
        </View>
      </View>
      <Text style={styles.eyebrow}>GOOD THINGS ARE BETTER SHARED</Text>
      <Text style={styles.flowTitle}>Bring your{"\n"}person in.</Text>
      <Text style={styles.flowCopy}>
        Your conversations and little rituals are just for the two of you.
      </Text>
      <View style={styles.form}>
        <Text style={styles.fieldLabel}>THEIR NAME</Text>
        <TextInput
          value={partnerName}
          onChangeText={setPartnerName}
          placeholder="Partner's name"
          placeholderTextColor={colors.muted}
          style={styles.input}
          accessibilityLabel="Partner's name"
        />
        <Text style={[styles.fieldLabel, { marginTop: 14 }]}>THEIR EMAIL</Text>
        <TextInput
          value={partnerEmail}
          onChangeText={setPartnerEmail}
          placeholder="partner@example.com"
          placeholderTextColor={colors.muted}
          style={styles.input}
          keyboardType="email-address"
          autoCapitalize="none"
          accessibilityLabel="Partner's email address"
        />
        <Pressable
          onPress={() => {
            if (partnerName.trim() && partnerEmail.includes("@")) {
              acceptInvitation(partnerName.trim(), partnerEmail.trim());
            }
          }}
          style={styles.primaryButton}
          accessibilityRole="button"
        >
          <Text style={styles.primaryButtonText}>Invite & open our chat</Text>
          <Ionicons name="paper-plane-outline" size={18} color={colors.white} />
        </Pressable>
        <View style={styles.privacyNote}>
          <Ionicons name="lock-closed-outline" size={14} color={colors.muted} />
          <Text style={styles.privacyText}>
            Demo invite connects instantly. No email is sent.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  welcome: {
    flexGrow: 1,
    paddingHorizontal: 27,
    paddingTop: 16,
    paddingBottom: 26,
    backgroundColor: colors.canvas,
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
  heroArt: { height: 218, alignItems: "center", justifyContent: "center" },
  orbit: {
    width: 182,
    height: 182,
    borderRadius: 91,
    borderWidth: 1,
    borderColor: "#FFD9E5",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF1F6",
  },
  heartHalo: {
    width: 113,
    height: 113,
    borderRadius: 40,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.pink,
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 9 },
    elevation: 3,
  },
  orbitDotOne: {
    position: "absolute",
    top: 12,
    left: 20,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#F6B5C9",
  },
  orbitDotTwo: {
    position: "absolute",
    right: 12,
    bottom: 34,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.purple,
  },
  noteOne: {
    position: "absolute",
    top: 13,
    right: 1,
    backgroundColor: colors.white,
    width: 43,
    height: 43,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.ink,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  noteTwo: {
    position: "absolute",
    bottom: 12,
    left: 0,
    backgroundColor: colors.white,
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.ink,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  noteEmoji: { fontSize: 18 },
  eyebrow: {
    color: colors.pink,
    fontFamily: font.bold,
    fontSize: 10,
    letterSpacing: 1.5,
  },
  welcomeTitle: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -1.6,
    marginTop: 9,
  },
  pink: { color: colors.pink },
  welcomeCopy: {
    maxWidth: 300,
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
  },
  form: { marginTop: 22 },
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
    height: 52,
    backgroundColor: colors.pink,
    borderRadius: 16,
    paddingHorizontal: 18,
    marginTop: 18,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
    shadowColor: colors.pink,
    shadowOpacity: 0.23,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  primaryButtonText: {
    color: colors.white,
    fontFamily: font.bold,
    fontSize: 14,
  },
  demoNote: {
    textAlign: "center",
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 10,
    marginTop: 12,
  },
  flowPage: {
    flexGrow: 1,
    backgroundColor: colors.canvas,
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 28,
  },
  stepTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brandMarkSmall: {
    width: 25,
    height: 25,
    borderRadius: 9,
    backgroundColor: colors.pink,
    alignItems: "center",
    justifyContent: "center",
  },
  brandSmall: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 18,
    marginLeft: 6,
    letterSpacing: -0.5,
  },
  stepCount: { color: colors.pink, fontFamily: font.bold, fontSize: 12 },
  stepOf: { color: colors.muted, fontFamily: font.medium },
  progressTrack: {
    height: 4,
    backgroundColor: "#F3E9EE",
    borderRadius: 3,
    marginTop: 17,
    marginBottom: 31,
    overflow: "hidden",
  },
  progressFill: { height: "100%", backgroundColor: colors.pink, borderRadius: 3 },
  flowTitle: {
    color: colors.ink,
    fontFamily: font.bold,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -1,
    marginTop: 9,
  },
  flowCopy: {
    color: colors.body,
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 9,
    maxWidth: 300,
  },
  languageList: { gap: 9, marginTop: 24 },
  languageCard: {
    minHeight: 68,
    padding: 11,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.white,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 16,
  },
  languageCardSelected: {
    borderColor: colors.pink,
    backgroundColor: "#FFF7FA",
  },
  languageIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  languageCopy: { flex: 1, paddingLeft: 11 },
  languageName: { color: colors.ink, fontFamily: font.bold, fontSize: 13 },
  languageDetail: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 10,
    marginTop: 3,
  },
  emptyRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderColor: "#E4D9DF",
    borderWidth: 1,
    marginRight: 3,
  },
  rankBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.pink,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 2,
  },
  rankText: { color: colors.white, fontFamily: font.bold, fontSize: 11 },
  buttonDisabled: { opacity: 0.52 },
  inviteIllustration: {
    height: 129,
    marginTop: -7,
    marginBottom: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  inviteAvatar: {
    width: 66,
    height: 66,
    borderRadius: 25,
    backgroundColor: "#FFE5ED",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: colors.white,
    transform: [{ rotate: "-7deg" }],
  },
  partnerAvatar: {
    backgroundColor: "#EDE8FF",
    transform: [{ rotate: "7deg" }],
  },
  avatarLetter: { color: colors.pinkDark, fontFamily: font.bold, fontSize: 25 },
  inviteHeart: {
    width: 39,
    height: 39,
    borderRadius: 15,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: -5,
    zIndex: 2,
    shadowColor: colors.ink,
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  privacyNote: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 14,
  },
  privacyText: { color: colors.muted, fontFamily: font.medium, fontSize: 10 },
});
