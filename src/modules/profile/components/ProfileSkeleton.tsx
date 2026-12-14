import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import type { ProfileThemeColors } from "../types";

export function ProfileSkeleton({ colors }: { colors: ProfileThemeColors }) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <Animated.View testID="profile-skeleton" style={[styles.container, { opacity }]}>
      <View style={[styles.avatar, { backgroundColor: colors.surface }]} />
      <View style={[styles.nameBar, { backgroundColor: colors.surface }]} />
      <View style={[styles.bioBar, { backgroundColor: colors.surface }]} />
      <View style={[styles.card, { backgroundColor: colors.card }]} />
      <View style={[styles.buttonBar, { backgroundColor: colors.surface }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 24,
    gap: 14,
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  nameBar: {
    width: 180,
    height: 24,
    borderRadius: 8,
  },
  bioBar: {
    width: 240,
    height: 16,
    borderRadius: 6,
  },
  card: {
    width: "100%",
    height: 92,
    borderRadius: 16,
    marginTop: 12,
  },
  buttonBar: {
    width: "100%",
    height: 48,
    borderRadius: 14,
  },
});
