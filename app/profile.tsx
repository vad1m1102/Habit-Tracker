import React, { useCallback, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Href, router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { getHabits, Habit } from "../src/storage/habits";
import { ProfileScreen } from "../src/modules/profile";
import { useTheme, useThemeMode } from "../src/ui/useTheme";

export default function ProfileRoute() {
  const c = useTheme();
  const { mode } = useThemeMode();
  const [habits, setHabits] = useState<Habit[]>([]);

  const loadHabits = useCallback(() => {
    void (async () => {
      const list = await getHabits();
      setHabits(list);
    })();
  }, []);

  useFocusEffect(loadHabits);

  const totalHabits = habits.length;
  const activeHabits = habits.filter((h) => !h.isArchived).length;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: c.bg }]} edges={["top"]}>
      <ProfileScreen
        colors={{
          bg: c.bg,
          card: c.card,
          surface: c.surface,
          text: c.text,
          sub: c.sub,
          accent: c.accent,
          danger: c.danger,
          border: c.border,
        }}
        onEditPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.push("/edit-profile" as Href);
        }}
        onClose={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.back();
        }}
      >
        {/* Habit statistics */}
        <View style={styles.statsRow}>
          <Pressable
            style={[styles.statCard, { backgroundColor: c.card }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push({ pathname: "/all-habits", params: { filter: "active" } });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Всього звичок: ${totalHabits}`}
          >
            <Text style={[styles.statValue, { color: c.accent }]}>{totalHabits}</Text>
            <Text style={[styles.statLabel, { color: c.sub }]}>Всього</Text>
          </Pressable>

          <Pressable
            style={[styles.statCard, { backgroundColor: c.card }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push({ pathname: "/all-habits", params: { filter: "active" } });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Активних звичок: ${activeHabits}`}
          >
            <Text style={[styles.statValue, { color: c.accent }]}>{activeHabits}</Text>
            <Text style={[styles.statLabel, { color: c.sub }]}>Активних</Text>
          </Pressable>

          <Pressable
            style={[styles.statCard, { backgroundColor: c.card }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push({ pathname: "/all-habits", params: { filter: "archived" } });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Завершених звичок: ${totalHabits - activeHabits}`}
          >
            <Text style={[styles.statValue, { color: c.accent }]}>
              {totalHabits - activeHabits}
            </Text>
            <Text style={[styles.statLabel, { color: c.sub }]}>Завершених</Text>
          </Pressable>
        </View>

        {/* Settings menu items */}
        <View style={[styles.menuSection, { backgroundColor: c.card }]}>
          <MenuItem
            icon="settings-outline"
            label="Налаштування"
            c={c}
            onPress={() => router.push("/settings")}
          />
          <View style={[styles.menuDivider, { backgroundColor: c.surface }]} />
          <MenuItem
            icon="notifications-outline"
            label="Нагадування"
            c={c}
            onPress={() => router.push("/reminders-settings")}
          />
          <View style={[styles.menuDivider, { backgroundColor: c.surface }]} />
          <MenuItem
            icon="color-palette-outline"
            label="Тема"
            c={c}
            rightText={mode === "dark" ? "Темна" : "Світла"}
            onPress={() => router.push("/theme-settings")}
          />
          <View style={[styles.menuDivider, { backgroundColor: c.surface }]} />
          <MenuItem
            icon="information-circle-outline"
            label="Про додаток"
            c={c}
            onPress={() =>
              Alert.alert(
                "Habit Tracker",
                "Версія 1.0.0\nПрацює офлайн. Усі дані зберігаються лише на вашому пристрої."
              )
            }
          />
        </View>
      </ProfileScreen>
    </SafeAreaView>
  );
}

function MenuItem({
  icon,
  label,
  c,
  rightText,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  c: ReturnType<typeof useTheme>;
  rightText?: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.menuItem, pressed && { opacity: 0.6 }]}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[styles.menuIconWrap, { backgroundColor: c.surface }]}>
        <Ionicons name={icon} size={20} color={c.accent} />
      </View>
      <Text style={[styles.menuLabel, { color: c.text }]}>{label}</Text>
      <View style={styles.menuRight}>
        {rightText && (
          <Text style={[styles.menuRightText, { color: c.sub }]}>{rightText}</Text>
        )}
        <Ionicons name="chevron-forward" size={18} color={c.sub} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  statsRow: {
    flexDirection: "row",
    gap: 10,
  },
  statCard: {
    flex: 1,
    minHeight: 44,
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
  },
  statValue: {
    fontSize: 24,
    fontWeight: "800",
  },
  statLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
  },
  menuSection: {
    borderRadius: 16,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  menuIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  menuLabel: {
    fontSize: 16,
    fontWeight: "600",
    flex: 1,
  },
  menuRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  menuRightText: {
    fontSize: 14,
  },
  menuDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 62,
  },
});
