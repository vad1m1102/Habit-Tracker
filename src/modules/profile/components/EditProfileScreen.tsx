import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { PROFILE_CONFIG } from "../config";
import { useProfile } from "../ProfileContext";
import { profileFormSchema } from "../profileSchema";
import type { ProfileFormValues, ProfileThemeColors } from "../types";

export type EditProfileScreenProps = {
  colors: ProfileThemeColors;
  onBack: () => void;
  onSaved?: () => void;
};

function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function EditProfileScreen({
  colors,
  onBack,
  onSaved,
}: EditProfileScreenProps) {
  const { profile, isSaving, updateProfile } = useProfile();
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const defaultValues: ProfileFormValues = {
    displayName: profile?.displayName ?? "",
    bio: profile?.bio ?? "",
    email: profile?.email ?? "",
    birthDate: profile?.birthDate ?? "",
  };

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isDirty, isValid },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    mode: "onChange",
    defaultValues,
  });

  // Sync form defaults if profile is loaded or updated externally while clean
  useEffect(() => {
    if (profile && !isDirty) {
      reset({
        displayName: profile.displayName,
        bio: profile.bio ?? "",
        email: profile.email ?? "",
        birthDate: profile.birthDate ?? "",
      });
    }
  }, [profile, isDirty, reset]);

  const bioValue = useWatch({ control, name: "bio" }) ?? "";
  const birthDateValue = useWatch({ control, name: "birthDate" }) ?? "";

  const submitChanges = useCallback(
    async (values: ProfileFormValues): Promise<boolean> => {
      if (isSaving) return false;
      setSaveMessage(null);

      const res = await updateProfile({
        displayName: values.displayName,
        bio: values.bio.trim() === "" ? null : values.bio,
        email: values.email.trim() === "" ? null : values.email,
        birthDate: values.birthDate.trim() === "" ? null : values.birthDate,
      });

      if (!res.ok) {
        if (res.error.fieldErrors) {
          for (const [field, msg] of Object.entries(res.error.fieldErrors)) {
            if (
              field === "displayName" ||
              field === "bio" ||
              field === "email" ||
              field === "birthDate"
            ) {
              setError(field, { type: "server", message: msg });
            }
          }
        }
        setSaveMessage({ type: "error", text: res.error.message });
        return false;
      }

      reset({
        displayName: res.data.displayName,
        bio: res.data.bio ?? "",
        email: res.data.email ?? "",
        birthDate: res.data.birthDate ?? "",
      });
      setSaveMessage({ type: "success", text: "Зміни успішно збережено" });
      onSaved?.();
      return true;
    },
    [isSaving, updateProfile, setError, reset, onSaved]
  );

  const handleAttemptExit = useCallback(() => {
    if (!isDirty) {
      onBack();
      return;
    }

    Alert.alert(
      "Незбережені зміни",
      "Ви змінили дані профілю, але не зберегли їх. Що бажаєте зробити?",
      [
        {
          text: "Зберегти",
          onPress: () => {
            void handleSubmit(async (values) => {
              const saved = await submitChanges(values);
              if (saved) {
                onBack();
              }
            })();
          },
        },
        {
          text: "Відхилити",
          style: "destructive",
          onPress: () => {
            reset();
            onBack();
          },
        },
        {
          text: "Залишитися",
          style: "cancel",
        },
      ]
    );
  }, [isDirty, onBack, handleSubmit, submitChanges, reset]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      handleAttemptExit();
      return true;
    });
    return () => sub.remove();
  }, [handleAttemptExit]);

  const parsedPickerDate = (() => {
    const dt = birthDateValue ? new Date(birthDateValue) : new Date(2000, 0, 1);
    return Number.isNaN(dt.getTime()) ? new Date(2000, 0, 1) : dt;
  })();

  const saveDisabled = !isDirty || !isValid || isSaving;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          testID="edit-profile-back"
          onPress={handleAttemptExit}
          accessibilityRole="button"
          accessibilityLabel="Назад"
          style={styles.headerBtn}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          Редагувати профіль
        </Text>
        <View style={styles.headerBtn} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {saveMessage && (
          <View
            testID="edit-profile-feedback"
            style={[
              styles.feedbackBanner,
              {
                backgroundColor:
                  saveMessage.type === "error"
                    ? `${colors.danger}22`
                    : `${colors.accent}22`,
                borderColor:
                  saveMessage.type === "error" ? colors.danger : colors.accent,
              },
            ]}
          >
            <Text
              style={[
                styles.feedbackText,
                {
                  color:
                    saveMessage.type === "error" ? colors.danger : colors.text,
                },
              ]}
            >
              {saveMessage.text}
            </Text>
          </View>
        )}

        {/* Display Name */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.text }]}>Імʼя *</Text>
          <Controller
            control={control}
            name="displayName"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                testID="input-displayName"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder="Введіть ім'я (2–40 символів)"
                placeholderTextColor={colors.sub}
                maxLength={PROFILE_CONFIG.displayName.maxLength}
                accessibilityLabel="Ім'я користувача"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    color: colors.text,
                    borderColor: errors.displayName
                      ? colors.danger
                      : colors.border,
                  },
                ]}
              />
            )}
          />
          {errors.displayName?.message && (
            <Text
              testID="error-displayName"
              style={[styles.errorText, { color: colors.danger }]}
            >
              {errors.displayName.message}
            </Text>
          )}
        </View>

        {/* Bio */}
        <View style={styles.fieldGroup}>
          <View style={styles.labelRow}>
            <Text style={[styles.label, { color: colors.text }]}>Підпис</Text>
            <Text
              testID="bio-char-counter"
              style={[styles.counter, { color: colors.sub }]}
            >
              {bioValue.length}/{PROFILE_CONFIG.bio.maxLength}
            </Text>
          </View>
          <Controller
            control={control}
            name="bio"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                testID="input-bio"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder="Розкажіть про свої цілі (до 160 символів)"
                placeholderTextColor={colors.sub}
                maxLength={PROFILE_CONFIG.bio.maxLength}
                multiline
                accessibilityLabel="Підпис"
                style={[
                  styles.input,
                  styles.bioInput,
                  {
                    backgroundColor: colors.card,
                    color: colors.text,
                    borderColor: errors.bio ? colors.danger : colors.border,
                  },
                ]}
              />
            )}
          />
          {errors.bio?.message && (
            <Text
              testID="error-bio"
              style={[styles.errorText, { color: colors.danger }]}
            >
              {errors.bio.message}
            </Text>
          )}
        </View>

        {/* Email */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.text }]}>E-mail</Text>
          <Controller
            control={control}
            name="email"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                testID="input-email"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder="name@domain.tld"
                placeholderTextColor={colors.sub}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={PROFILE_CONFIG.email.maxLength}
                accessibilityLabel="Електронна пошта"
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    color: colors.text,
                    borderColor: errors.email ? colors.danger : colors.border,
                  },
                ]}
              />
            )}
          />
          {errors.email?.message && (
            <Text
              testID="error-email"
              style={[styles.errorText, { color: colors.danger }]}
            >
              {errors.email.message}
            </Text>
          )}
        </View>

        {/* Birth date */}
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.text }]}>
            Дата народження
          </Text>
          <View style={styles.dateRow}>
            <Controller
              control={control}
              name="birthDate"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextInput
                  testID="input-birthDate"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  placeholder="РРРР-ММ-ДД"
                  placeholderTextColor={colors.sub}
                  maxLength={10}
                  accessibilityLabel="Дата народження у форматі РРРР-ММ-ДД"
                  style={[
                    styles.input,
                    styles.dateInput,
                    {
                      backgroundColor: colors.card,
                      color: colors.text,
                      borderColor: errors.birthDate
                        ? colors.danger
                        : colors.border,
                    },
                  ]}
                />
              )}
            />
            <Pressable
              testID="open-birthDate-picker"
              onPress={() => setShowDatePicker((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel="Обрати дату народження у календарі"
              style={[
                styles.dateIconBtn,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Ionicons name="calendar-outline" size={20} color={colors.accent} />
            </Pressable>
            {birthDateValue.length > 0 && (
              <Pressable
                testID="clear-birthDate-button"
                onPress={() =>
                  setValue("birthDate", "", {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel="Очистити дату народження"
                style={[
                  styles.dateIconBtn,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Ionicons name="close" size={20} color={colors.sub} />
              </Pressable>
            )}
          </View>
          {errors.birthDate?.message && (
            <Text
              testID="error-birthDate"
              style={[styles.errorText, { color: colors.danger }]}
            >
              {errors.birthDate.message}
            </Text>
          )}
          {showDatePicker && (
            <View style={styles.pickerWrap}>
              <DateTimePicker
                value={parsedPickerDate}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                minimumDate={new Date(PROFILE_CONFIG.birthDate.minYear, 0, 1)}
                maximumDate={new Date()}
                onChange={(_event, selectedDate) => {
                  if (Platform.OS !== "ios") {
                    setShowDatePicker(false);
                  }
                  if (selectedDate) {
                    setValue("birthDate", formatDateISO(selectedDate), {
                      shouldDirty: true,
                      shouldValidate: true,
                    });
                  }
                }}
              />
            </View>
          )}
        </View>

        <Pressable
          testID="save-profile-button"
          onPress={() => {
            void handleSubmit(async (values) => {
              await submitChanges(values);
            })();
          }}
          disabled={saveDisabled}
          accessibilityRole="button"
          accessibilityState={{ disabled: saveDisabled }}
          accessibilityLabel="Зберегти зміни профілю"
          style={({ pressed }) => [
            styles.saveBtn,
            {
              backgroundColor: saveDisabled ? colors.surface : colors.accent,
            },
            pressed && !saveDisabled && { opacity: 0.85 },
          ]}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color="#000000" />
          ) : (
            <Text
              style={[
                styles.saveBtnText,
                { color: saveDisabled ? colors.sub : "#000000" },
              ]}
            >
              Зберегти
            </Text>
          )}
        </Pressable>
      </ScrollView>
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
  fieldGroup: {
    gap: 6,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
  },
  counter: {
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
    minHeight: 90,
    textAlignVertical: "top",
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dateInput: {
    flex: 1,
  },
  dateIconBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pickerWrap: {
    marginTop: 4,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "500",
  },
  saveBtn: {
    minHeight: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  saveBtnText: {
    fontSize: 16,
    fontWeight: "700",
  },
});
