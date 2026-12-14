import React from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ProfileThemeColors } from "../types";

const INITIALS_PALETTE = [
  "#6C5CE7",
  "#00B894",
  "#0984E3",
  "#E17055",
  "#E84393",
  "#F5A623",
  "#00CEC9",
];

export function getInitials(displayName: string): string {
  const cleaned = displayName.trim();
  if (!cleaned) return "?";
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function getAvatarBackgroundColor(displayName: string): string {
  const cleaned = displayName.trim();
  if (!cleaned) return INITIALS_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < cleaned.length; i++) {
    hash = (hash * 31 + cleaned.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % INITIALS_PALETTE.length;
  return INITIALS_PALETTE[index];
}

export type AvatarProps = {
  uri: string | null;
  displayName: string;
  colors: ProfileThemeColors;
  size?: number;
  isProcessing?: boolean;
  showEditBadge?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
};

export function Avatar({
  uri,
  displayName,
  colors,
  size = 96,
  isProcessing = false,
  showEditBadge = false,
  onPress,
  accessibilityLabel,
  testID = "profile-avatar",
}: AvatarProps) {
  const initials = getInitials(displayName);
  const bgColor = uri ? colors.card : getAvatarBackgroundColor(displayName);
  const radius = size / 2;
  const fontSize = Math.max(16, Math.round(size * 0.36));
  const resolvedLabel =
    accessibilityLabel ?? `Аватар користувача ${displayName || "профілю"}`;

  const circleContent = (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: bgColor,
          borderColor: colors.border,
        },
      ]}
    >
      {uri ? (
        <Image
          testID="profile-avatar-image"
          source={{ uri }}
          style={{ width: size, height: size, borderRadius: radius }}
          accessibilityLabel={resolvedLabel}
        />
      ) : (
        <Text
          testID="profile-avatar-initials"
          style={[styles.initialsText, { fontSize }]}
        >
          {initials}
        </Text>
      )}

      {isProcessing && (
        <View
          testID="profile-avatar-loading"
          style={[
            styles.loadingOverlay,
            { borderRadius: radius },
          ]}
        >
          <ActivityIndicator size="small" color="#FFFFFF" />
        </View>
      )}
    </View>
  );

  if (!onPress) {
    return (
      <View
        testID={testID}
        accessible
        accessibilityRole="image"
        accessibilityLabel={resolvedLabel}
        style={styles.wrapper}
      >
        {circleContent}
      </View>
    );
  }

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={isProcessing}
      accessibilityRole="button"
      accessibilityLabel={resolvedLabel}
      style={({ pressed }) => [
        styles.wrapper,
        styles.touchTarget,
        pressed && { opacity: 0.8 },
      ]}
    >
      {circleContent}
      {showEditBadge && (
        <View
          style={[
            styles.badge,
            {
              backgroundColor: colors.accent,
              borderColor: colors.bg,
            },
          ]}
        >
          <Ionicons name="camera" size={14} color="#000000" />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "relative",
    alignItems: "center",
    justifyContent: "center",
  },
  touchTarget: {
    minWidth: 44,
    minHeight: 44,
  },
  circle: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
  },
  initialsText: {
    color: "#FFFFFF",
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
