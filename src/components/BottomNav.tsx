import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppScreen } from "../types";
import { colors, font } from "../theme";

interface BottomNavProps {
  screen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
}

const items: {
  label: string;
  screen: AppScreen;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { label: "Chat", screen: "chat", icon: "chatbubbles-outline" },
  { label: "Our goals", screen: "goals", icon: "flag-outline" },
  { label: "Our bond", screen: "dashboard", icon: "heart-outline" },
];

export function BottomNav({ screen, onNavigate }: BottomNavProps) {
  return (
    <View style={styles.bar}>
      {items.map((item) => {
        const selected = screen === item.screen;
        return (
          <Pressable
            key={item.screen}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onNavigate(item.screen)}
            style={styles.item}
          >
            <View style={[styles.iconWrap, selected && styles.selectedIcon]}>
              <Ionicons
                name={item.icon}
                size={21}
                color={selected ? colors.pink : colors.muted}
              />
            </View>
            <Text style={[styles.label, selected && styles.selectedLabel]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 9,
    paddingBottom: 5,
  },
  item: { flex: 1, alignItems: "center", gap: 2 },
  iconWrap: {
    width: 43,
    height: 29,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedIcon: { backgroundColor: colors.blush },
  label: { color: colors.muted, fontFamily: font.medium, fontSize: 11 },
  selectedLabel: { color: colors.pinkDark, fontFamily: font.bold },
});
