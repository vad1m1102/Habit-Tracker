import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ProfileThemeColors } from "../types";

export type AvatarMenuModalProps = {
  visible: boolean;
  hasAvatar: boolean;
  colors: ProfileThemeColors;
  onTakePhoto: () => void;
  onPickFromGallery: () => void;
  onRemovePhoto: () => void;
  onClose: () => void;
};

export function AvatarMenuModal({
  visible,
  hasAvatar,
  colors,
  onTakePhoto,
  onPickFromGallery,
  onRemovePhoto,
  onClose,
}: AvatarMenuModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={styles.overlay}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Закрити меню аватара"
      >
        <Pressable
          style={[styles.sheet, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.handle, { backgroundColor: colors.surface }]} />
          <Text style={[styles.title, { color: colors.text }]}>Фото профілю</Text>

          <Pressable
            testID="avatar-menu-camera"
            style={({ pressed }) => [
              styles.option,
              { backgroundColor: colors.surface },
              pressed && { opacity: 0.75 },
            ]}
            onPress={onTakePhoto}
            accessibilityRole="button"
            accessibilityLabel="Зробити фото"
          >
            <Ionicons name="camera-outline" size={20} color={colors.accent} />
            <Text style={[styles.optionText, { color: colors.text }]}>Зробити фото</Text>
          </Pressable>

          <Pressable
            testID="avatar-menu-gallery"
            style={({ pressed }) => [
              styles.option,
              { backgroundColor: colors.surface },
              pressed && { opacity: 0.75 },
            ]}
            onPress={onPickFromGallery}
            accessibilityRole="button"
            accessibilityLabel="Обрати з галереї"
          >
            <Ionicons name="images-outline" size={20} color={colors.accent} />
            <Text style={[styles.optionText, { color: colors.text }]}>Обрати з галереї</Text>
          </Pressable>

          {hasAvatar && (
            <Pressable
              testID="avatar-menu-remove"
              style={({ pressed }) => [
                styles.option,
                { backgroundColor: colors.surface },
                pressed && { opacity: 0.75 },
              ]}
              onPress={onRemovePhoto}
              accessibilityRole="button"
              accessibilityLabel="Видалити фото"
            >
              <Ionicons name="trash-outline" size={20} color={colors.danger} />
              <Text style={[styles.optionText, { color: colors.danger }]}>Видалити фото</Text>
            </Pressable>
          )}

          <Pressable
            testID="avatar-menu-cancel"
            style={({ pressed }) => [
              styles.cancelBtn,
              { borderColor: colors.border },
              pressed && { opacity: 0.75 },
            ]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Скасувати вибір фото"
          >
            <Text style={[styles.cancelText, { color: colors.sub }]}>Скасувати</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    borderTopWidth: 1,
    gap: 10,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  optionText: {
    fontSize: 16,
    fontWeight: "600",
  },
  cancelBtn: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 4,
  },
  cancelText: {
    fontSize: 16,
    fontWeight: "600",
  },
});
