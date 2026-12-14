import React from "react";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { EditProfileScreen } from "../src/modules/profile";
import { useTheme } from "../src/ui/useTheme";

export default function EditProfileRoute() {
  const c = useTheme();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top"]}>
      <EditProfileScreen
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
        onBack={() => router.back()}
      />
    </SafeAreaView>
  );
}
