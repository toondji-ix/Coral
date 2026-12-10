import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, font } from "../theme";

interface NotificationsSheetProps {
  visible: boolean;
  onClose: () => void;
  partnerName: string;
}

export function NotificationsSheet({
  visible,
  onClose,
  partnerName,
}: NotificationsSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(event) => event.stopPropagation()}>
          <View style={styles.handle} />
          <View style={styles.titleRow}>
            <View>
              <Text style={styles.eyebrow}>A LITTLE NUDGE</Text>
              <Text style={styles.title}>Your moments</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12}>
              <Ionicons name="close" size={23} color={colors.body} />
            </Pressable>
          </View>
          <View style={styles.notification}>
            <View style={[styles.iconBubble, { backgroundColor: colors.blush }]}>
              <Ionicons name="flame" size={18} color={colors.pink} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.headline}>12 days, side by side</Text>
              <Text style={styles.body}>Keep your little ritual going today.</Text>
            </View>
            <Text style={styles.time}>NOW</Text>
          </View>
          <View style={styles.notification}>
            <View style={[styles.iconBubble, { backgroundColor: colors.lilac }]}>
              <Ionicons name="chatbubble-ellipses" size={17} color={colors.purple} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.headline}>A new question is waiting</Text>
              <Text style={styles.body}>{partnerName} sent you a little Sunday trivia.</Text>
            </View>
            <Text style={styles.time}>4m</Text>
          </View>
          <View style={styles.notification}>
            <View style={[styles.iconBubble, { backgroundColor: "#EFFAF3" }]}>
              <Ionicons name="flag" size={17} color={colors.success} />
            </View>
            <View style={styles.copy}>
              <Text style={styles.headline}>Date night is taking shape</Text>
              <Text style={styles.body}>Your shared goal is 65% complete.</Text>
            </View>
            <Text style={styles.time}>1h</Text>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(42, 27, 38, 0.35)",
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingBottom: 32,
    paddingTop: 11,
  },
  handle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E8DDE3",
    marginBottom: 23,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 17,
  },
  eyebrow: {
    color: colors.pink,
    fontFamily: font.bold,
    fontSize: 10,
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  title: { color: colors.ink, fontFamily: font.bold, fontSize: 24 },
  notification: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    gap: 12,
  },
  iconBubble: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1 },
  headline: { color: colors.ink, fontFamily: font.bold, fontSize: 13 },
  body: {
    color: colors.muted,
    fontFamily: font.medium,
    fontSize: 11,
    marginTop: 3,
  },
  time: {
    color: colors.muted,
    fontFamily: font.bold,
    fontSize: 9,
    alignSelf: "flex-start",
    marginTop: 3,
  },
});
