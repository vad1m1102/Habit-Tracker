import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { PROFILE_CONFIG } from "../config";
import { useProfile } from "../ProfileContext";
import {
  createProfileSchema,
  displayNameSchema,
  zodErrorToFieldErrors,
} from "../profileSchema";
import type { AvatarSource, ProfileThemeColors } from "../types";
import { Avatar } from "./Avatar";
import { AvatarMenuModal } from "./AvatarMenuModal";
import { ProfileSkeleton } from "./ProfileSkeleton";

export type ProfileScreenProps = {
  colors: ProfileThemeColors;
  onEditPress: () => void;
  onClose?: () => void;
  children?: React.ReactNode;
};

type StatusFeedback = {
  type: "success" | "error";
  text: string;
};

export function ProfileScreen({
  colors,
  onEditPress,
  onClose,
  children,
}: ProfileScreenProps) {
  const {
    profile,
    avatarFullUri,
    isLoading,
    isSaving,
    isProcessingAvatar,
    createProfile,
    updateProfile,
    changeAvatar,
    removeAvatar,
    deleteProfile,
  } = useProfile();

  // Create profile form state (empty state)
  const [createName, setCreateName] = useState("");
  const [createBio, setCreateBio] = useState("");
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});

  // Quick displayName editing state
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [quickNameError, setQuickNameError] = useState<string | null>(null);

  // Avatar menu & feedback
  const [showAvatarMenu, setShowAvatarMenu] = useState(false);
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null);

  const showPermissionDeniedAlert = (source: AvatarSource) => {
    const title =
      source === "camera" ? "Немає доступу до камери" : "Немає доступу до галереї";
    const msg =
      source === "camera"
        ? "Щоб зробити фото для аватара, дозвольте доступ до камери в системних налаштуваннях."
        : "Щоб обрати фото для аватара, дозвольте доступ до галереї в системних налаштуваннях.";
    Alert.alert(title, msg, [
      { text: "Скасувати", style: "cancel" },
      {
        text: "Відкрити налаштування",
        onPress: () => {
          void Linking.openSettings();
        },
      },
    ]);
  };

  const executeAvatarChange = async (source: AvatarSource) => {
    const res = await changeAvatar(source);
    if (res.ok) {
      setFeedback({ type: "success", text: "Аватар профілю оновлено" });
      return;
    }

    if (res.error.code === "CANCELLED") {
      return;
    }

    if (res.error.code === "PERMISSION_DENIED") {
      showPermissionDeniedAlert(source);
      return;
    }

    setFeedback({ type: "error", text: res.error.message });
  };

  const handleSelectAvatarSource = async (source: AvatarSource) => {
    setShowAvatarMenu(false);
    setFeedback(null);

    try {
      const currentPerm =
        source === "camera"
          ? await ImagePicker.getCameraPermissionsAsync()
          : await ImagePicker.getMediaLibraryPermissionsAsync();

      if (!currentPerm.granted && currentPerm.canAskAgain !== false) {
        const title =
          source === "camera" ? "Дозвіл на камеру" : "Дозвіл на галерею";
        const reason =
          source === "camera"
            ? "Застосунку потрібен доступ до камери, щоб ви могли зробити фото для свого аватара."
            : "Застосунку потрібен доступ до галереї, щоб ви могли обрати зображення для свого аватара.";

        Alert.alert(title, reason, [
          { text: "Скасувати", style: "cancel" },
          {
            text: "Продовжити",
            onPress: () => {
              void executeAvatarChange(source);
            },
          },
        ]);
        return;
      }

      if (!currentPerm.granted && currentPerm.canAskAgain === false) {
        showPermissionDeniedAlert(source);
        return;
      }
    } catch {
      // Fall through to service which safely handles permissions/errors
    }

    await executeAvatarChange(source);
  };

  const handleRemoveAvatarPress = () => {
    setShowAvatarMenu(false);
    setFeedback(null);

    Alert.alert(
      "Видалити фото?",
      "Фото аватара буде видалено, замість нього відображатимуться ваші ініціали.",
      [
        { text: "Скасувати", style: "cancel" },
        {
          text: "Видалити",
          style: "destructive",
          onPress: () => {
            void (async () => {
              const res = await removeAvatar();
              if (res.ok) {
                setFeedback({ type: "success", text: "Аватар видалено" });
              } else {
                setFeedback({ type: "error", text: res.error.message });
              }
            })();
          },
        },
      ]
    );
  };

  const handleCreateSubmit = async () => {
    if (isSaving) return;
    setFeedback(null);

    const parsed = createProfileSchema.safeParse({
      displayName: createName,
      bio: createBio,
    });

    if (!parsed.success) {
      setCreateErrors(zodErrorToFieldErrors(parsed.error));
      return;
    }

    setCreateErrors({});
    const res = await createProfile({
      displayName: parsed.data.displayName,
      bio: parsed.data.bio,
    });

    if (!res.ok) {
      if (res.error.fieldErrors) {
        setCreateErrors(res.error.fieldErrors);
      } else {
        setFeedback({ type: "error", text: res.error.message });
      }
      return;
    }

    setCreateName("");
    setCreateBio("");
    setFeedback({ type: "success", text: "Профіль створено" });
  };

  const startQuickNameEdit = () => {
    if (!profile) return;
    setDraftName(profile.displayName);
    setQuickNameError(null);
    setFeedback(null);
    setEditingName(true);
  };

  const cancelQuickNameEdit = () => {
    setEditingName(false);
    setQuickNameError(null);
  };

  const saveQuickNameEdit = async () => {
    if (isSaving || !profile) return;

    const parsed = displayNameSchema.safeParse(draftName);
    if (!parsed.success) {
      setQuickNameError(parsed.error.issues[0]?.message ?? "Некоректне ім'я");
      return;
    }

    setQuickNameError(null);
    const res = await updateProfile({ displayName: parsed.data });
    if (!res.ok) {
      setQuickNameError(
        res.error.fieldErrors?.displayName ?? res.error.message
      );
      return;
    }

    setEditingName(false);
    setFeedback({ type: "success", text: "Ім'я оновлено" });
  };

  const handleDeleteProfilePress = () => {
    Alert.alert(
      "Видалити профіль?",
      "Дані профілю та файл аватара буде видалено. Ваші звички та журнал виконання збережуться.",
      [
        { text: "Скасувати", style: "cancel" },
        {
          text: "Продовжити",
          style: "destructive",
          onPress: () => {
            Alert.alert(
              "Остаточне підтвердження",
              "Скинути локальний профіль до початкового стану? Звички та історія залишаться без змін.",
              [
                { text: "Залишити", style: "cancel" },
                {
                  text: "Так, видалити",
                  style: "destructive",
                  onPress: () => {
                    void (async () => {
                      const res = await deleteProfile();
                      if (res.ok) {
                        setEditingName(false);
                        setFeedback({ type: "success", text: "Профіль видалено" });
                      } else {
                        setFeedback({ type: "error", text: res.error.message });
                      }
                    })();
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <View style={styles.header}>
        {onClose ? (
          <Pressable
            testID="profile-close-button"
            onPress={onClose}
            style={styles.headerBtn}
            accessibilityRole="button"
            accessibilityLabel="Закрити профіль"
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        ) : (
          <View style={styles.headerBtn} />
        )}
        <Text style={[styles.headerTitle, { color: colors.text }]}>Профіль</Text>
        <View style={styles.headerBtn} />
      </View>

      {isLoading ? (
        <ProfileSkeleton colors={colors} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {feedback && (
            <View
              testID="profile-feedback-banner"
              style={[
                styles.feedbackBanner,
                {
                  backgroundColor:
                    feedback.type === "error"
                      ? `${colors.danger}22`
                      : `${colors.accent}22`,
                  borderColor:
                    feedback.type === "error" ? colors.danger : colors.accent,
                },
              ]}
            >
              <Text
                style={[
                  styles.feedbackText,
                  {
                    color:
                      feedback.type === "error" ? colors.danger : colors.text,
                  },
                ]}
              >
                {feedback.text}
              </Text>
            </View>
          )}

          {!profile ? (
            <View
              testID="profile-empty-create"
              style={[
                styles.createCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={[styles.emptyIconWrap, { backgroundColor: colors.surface }]}>
                <Ionicons name="person-add-outline" size={32} color={colors.accent} />
              </View>
              <Text style={[styles.createTitle, { color: colors.text }]}>
                Створіть профіль
              </Text>
              <Text style={[styles.createSubtitle, { color: colors.sub }]}>
                Додайте локальний профіль для персоналізації. Обовʼязкове лише імʼя.
              </Text>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>
                  Імʼя *
                </Text>
                <TextInput
                  testID="create-displayName-input"
                  value={createName}
                  onChangeText={(text) => {
                    setCreateName(text);
                    if (createErrors.displayName) {
                      setCreateErrors((prev) => {
                        const next = { ...prev };
                        delete next.displayName;
                        return next;
                      });
                    }
                  }}
                  placeholder="Наприклад: Вадим"
                  placeholderTextColor={colors.sub}
                  maxLength={PROFILE_CONFIG.displayName.maxLength}
                  accessibilityLabel="Ім'я користувача"
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surface,
                      color: colors.text,
                      borderColor: createErrors.displayName
                        ? colors.danger
                        : colors.border,
                    },
                  ]}
                />
                {createErrors.displayName && (
                  <Text
                    testID="create-displayName-error"
                    style={[styles.errorText, { color: colors.danger }]}
                  >
                    {createErrors.displayName}
                  </Text>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <View style={styles.labelRow}>
                  <Text style={[styles.fieldLabel, { color: colors.text }]}>
                    Підпис
                  </Text>
                  <Text style={[styles.counterText, { color: colors.sub }]}>
                    {createBio.trim().length}/{PROFILE_CONFIG.bio.maxLength}
                  </Text>
                </View>
                <TextInput
                  testID="create-bio-input"
                  value={createBio}
                  onChangeText={(text) => {
                    setCreateBio(text);
                    if (createErrors.bio) {
                      setCreateErrors((prev) => {
                        const next = { ...prev };
                        delete next.bio;
                        return next;
                      });
                    }
                  }}
                  placeholder="Коротко про себе або свою мету"
                  placeholderTextColor={colors.sub}
                  maxLength={PROFILE_CONFIG.bio.maxLength}
                  multiline
                  accessibilityLabel="Підпис профілю"
                  style={[
                    styles.input,
                    styles.bioInput,
                    {
                      backgroundColor: colors.surface,
                      color: colors.text,
                      borderColor: createErrors.bio
                        ? colors.danger
                        : colors.border,
                    },
                  ]}
                />
                {createErrors.bio && (
                  <Text
                    testID="create-bio-error"
                    style={[styles.errorText, { color: colors.danger }]}
                  >
                    {createErrors.bio}
                  </Text>
                )}
              </View>

              <Pressable
                testID="create-profile-submit"
                onPress={handleCreateSubmit}
                disabled={isSaving}
                accessibilityRole="button"
                accessibilityLabel="Створити профіль"
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: colors.accent },
                  isSaving && { opacity: 0.6 },
                  pressed && { opacity: 0.8 },
                ]}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#000000" />
                ) : (
                  <Text style={styles.primaryBtnText}>Створити профіль</Text>
                )}
              </Pressable>
            </View>
          ) : (
            <View style={styles.profileSection}>
              <Avatar
                uri={avatarFullUri}
                displayName={profile.displayName}
                colors={colors}
                size={104}
                isProcessing={isProcessingAvatar}
                showEditBadge
                onPress={() => setShowAvatarMenu(true)}
                accessibilityLabel={`Змінити аватар користувача ${profile.displayName}`}
              />

              {/* Display name + quick inline edit */}
              {editingName ? (
                <View style={styles.quickEditWrap}>
                  <View style={styles.quickEditRow}>
                    <TextInput
                      testID="quick-name-input"
                      value={draftName}
                      onChangeText={(text) => {
                        setDraftName(text);
                        if (quickNameError) setQuickNameError(null);
                      }}
                      maxLength={PROFILE_CONFIG.displayName.maxLength}
                      autoFocus
                      returnKeyType="done"
                      onSubmitEditing={saveQuickNameEdit}
                      accessibilityLabel="Поле швидкої зміни імені"
                      style={[
                        styles.quickNameInput,
                        {
                          color: colors.text,
                          backgroundColor: colors.surface,
                          borderColor: quickNameError
                            ? colors.danger
                            : colors.accent,
                        },
                      ]}
                    />
                    <Pressable
                      testID="quick-name-save"
                      onPress={saveQuickNameEdit}
                      disabled={isSaving}
                      accessibilityRole="button"
                      accessibilityLabel="Зберегти ім'я"
                      style={[
                        styles.iconActionBtn,
                        { backgroundColor: colors.accent },
                      ]}
                    >
                      <Ionicons name="checkmark" size={20} color="#000000" />
                    </Pressable>
                    <Pressable
                      testID="quick-name-cancel"
                      onPress={cancelQuickNameEdit}
                      accessibilityRole="button"
                      accessibilityLabel="Скасувати редагування імені"
                      style={[
                        styles.iconActionBtn,
                        { backgroundColor: colors.surface },
                      ]}
                    >
                      <Ionicons name="close" size={20} color={colors.text} />
                    </Pressable>
                  </View>
                  {quickNameError && (
                    <Text
                      testID="quick-name-error"
                      style={[styles.errorText, { color: colors.danger, textAlign: "center" }]}
                    >
                      {quickNameError}
                    </Text>
                  )}
                </View>
              ) : (
                <View style={styles.nameRow}>
                  <Text
                    testID="profile-display-name"
                    style={[styles.displayName, { color: colors.text }]}
                  >
                    {profile.displayName}
                  </Text>
                  <Pressable
                    testID="quick-name-edit-button"
                    onPress={startQuickNameEdit}
                    accessibilityRole="button"
                    accessibilityLabel="Швидко змінити ім'я"
                    style={({ pressed }) => [
                      styles.pencilBtn,
                      pressed && { opacity: 0.6 },
                    ]}
                  >
                    <Ionicons name="pencil" size={18} color={colors.sub} />
                  </Pressable>
                </View>
              )}

              {/* Bio */}
              <Text
                testID="profile-bio"
                style={[styles.bioText, { color: colors.sub }]}
              >
                {profile.bio ?? "Додайте підпис у редагуванні профілю"}
              </Text>

              {/* Optional contact / birthDate metadata */}
              {(profile.email || profile.birthDate) && (
                <View
                  style={[
                    styles.metaCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  {profile.email && (
                    <View style={styles.metaRow}>
                      <Ionicons name="mail-outline" size={18} color={colors.accent} />
                      <Text
                        testID="profile-email"
                        style={[styles.metaText, { color: colors.text }]}
                      >
                        {profile.email}
                      </Text>
                    </View>
                  )}
                  {profile.birthDate && (
                    <View style={styles.metaRow}>
                      <Ionicons name="calendar-outline" size={18} color={colors.accent} />
                      <Text
                        testID="profile-birth-date"
                        style={[styles.metaText, { color: colors.text }]}
                      >
                        {profile.birthDate}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              <Pressable
                testID="edit-profile-button"
                onPress={onEditPress}
                accessibilityRole="button"
                accessibilityLabel="Редагувати профіль"
                style={({ pressed }) => [
                  styles.editProfileBtn,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  pressed && { opacity: 0.75 },
                ]}
              >
                <Ionicons name="create-outline" size={18} color={colors.accent} />
                <Text style={[styles.editProfileText, { color: colors.text }]}>
                  Редагувати профіль
                </Text>
              </Pressable>
            </View>
          )}

          {/* Host app extra sections (e.g., habit statistics, settings menu) */}
          {children}

          {profile && (
            <Pressable
              testID="delete-profile-button"
              onPress={handleDeleteProfilePress}
              disabled={isSaving}
              accessibilityRole="button"
              accessibilityLabel="Видалити профіль"
              style={({ pressed }) => [
                styles.deleteBtn,
                { backgroundColor: colors.card, borderColor: `${colors.danger}55` },
                pressed && { opacity: 0.75 },
              ]}
            >
              <Ionicons name="trash-outline" size={18} color={colors.danger} />
              <Text style={[styles.deleteBtnText, { color: colors.danger }]}>
                Видалити профіль
              </Text>
            </Pressable>
          )}
        </ScrollView>
      )}

      <AvatarMenuModal
        visible={showAvatarMenu}
        hasAvatar={Boolean(avatarFullUri)}
        colors={colors}
        onTakePhoto={() => {
          void handleSelectAvatarSource("camera");
        }}
        onPickFromGallery={() => {
          void handleSelectAvatarSource("gallery");
        }}
        onRemovePhoto={handleRemoveAvatarPress}
        onClose={() => setShowAvatarMenu(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  headerBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 16,
  },
  feedbackBanner: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  feedbackText: {
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  createCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
  },
  createTitle: {
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  createSubtitle: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  fieldGroup: {
    gap: 6,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  counterText: {
    fontSize: 12,
    fontWeight: "500",
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    minHeight: 46,
  },
  bioInput: {
    minHeight: 80,
    textAlignVertical: "top",
  },
  errorText: {
    fontSize: 13,
    fontWeight: "500",
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  primaryBtnText: {
    color: "#000000",
    fontSize: 16,
    fontWeight: "700",
  },
  profileSection: {
    alignItems: "center",
    gap: 10,
    paddingTop: 6,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  displayName: {
    fontSize: 22,
    fontWeight: "800",
  },
  pencilBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  quickEditWrap: {
    width: "100%",
    gap: 6,
  },
  quickEditRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  quickNameInput: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 16,
    fontWeight: "700",
  },
  iconActionBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  bioText: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    paddingHorizontal: 12,
  },
  metaCard: {
    width: "100%",
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
    marginTop: 4,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  metaText: {
    fontSize: 14,
    fontWeight: "500",
  },
  editProfileBtn: {
    width: "100%",
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  editProfileText: {
    fontSize: 15,
    fontWeight: "700",
  },
  deleteBtn: {
    width: "100%",
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 8,
  },
  deleteBtnText: {
    fontSize: 15,
    fontWeight: "700",
  },
});
