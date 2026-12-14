import React from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { PROFILE_CONFIG } from "../config";
import { clearProfileLogs } from "../logger";
import { ProfileProvider } from "../ProfileContext";
import { EditProfileScreen } from "../components/EditProfileScreen";
import type { ProfileThemeColors } from "../types";

const mockColors: ProfileThemeColors = {
  bg: "#000000",
  card: "#1C1C1E",
  surface: "#2C2C2E",
  text: "#FFFFFF",
  sub: "#8E8E93",
  accent: "#C6E94D",
  danger: "#FF453A",
  border: "rgba(255,255,255,0.08)",
};

describe("EditProfileScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clearProfileLogs();
    jest.restoreAllMocks();
    await AsyncStorage.setItem(
      PROFILE_CONFIG.storageKey,
      JSON.stringify({
        id: "uuid-1",
        displayName: "Вадим",
        bio: "Початковий опис",
        email: "vadim@example.com",
        birthDate: "2003-05-10",
        avatarUri: null,
        createdAt: "2026-12-08T10:00:00.000Z",
        updatedAt: "2026-12-08T10:00:00.000Z",
        schemaVersion: 1,
      })
    );
  });

  it("disables Save when unchanged or invalid, displays inline errors and bio counter, and saves valid edits", async () => {
    jest.spyOn(console, "info").mockImplementation(() => {});
    const onBack = jest.fn();

    const { findByDisplayValue, getByTestId, queryByTestId } = await render(
      <ProfileProvider>
        <EditProfileScreen colors={mockColors} onBack={onBack} />
      </ProfileProvider>
    );

    await findByDisplayValue("Вадим");

    // Initially unchanged -> Save disabled
    expect(getByTestId("save-profile-button").props.accessibilityState.disabled).toBe(true);
    expect(getByTestId("bio-char-counter").props.children.join("")).toBe("15/160");

    // Invalid email shows error next to email field and keeps Save disabled
    await fireEvent.changeText(getByTestId("input-email"), "not-an-email");
    await waitFor(() => {
      expect(getByTestId("error-email")).toBeTruthy();
    });
    expect(getByTestId("save-profile-button").props.accessibilityState.disabled).toBe(true);

    // Invalid future birthDate shows error next to birthDate
    await fireEvent.changeText(getByTestId("input-birthDate"), "2099-01-01");
    await waitFor(() => {
      expect(getByTestId("error-birthDate")).toBeTruthy();
    });

    // Fix errors and update bio -> Save becomes enabled
    await fireEvent.changeText(getByTestId("input-email"), "new@domain.ua");
    await fireEvent.changeText(getByTestId("input-birthDate"), "2003-05-10");
    await fireEvent.changeText(getByTestId("input-bio"), "Нова мета на рік");

    await waitFor(() => {
      expect(queryByTestId("error-email")).toBeNull();
      expect(queryByTestId("error-birthDate")).toBeNull();
      expect(getByTestId("save-profile-button").props.accessibilityState.disabled).toBe(false);
    });

    await fireEvent.press(getByTestId("save-profile-button"));

    await waitFor(() => {
      expect(getByTestId("edit-profile-feedback")).toBeTruthy();
    });
    // After saving, form becomes clean -> Save disabled again
    expect(getByTestId("save-profile-button").props.accessibilityState.disabled).toBe(true);
  });

  it("prompts Save/Discard/Stay dialog when exiting with unsaved changes", async () => {
    const onBack = jest.fn();
    const alertSpy = jest.spyOn(Alert, "alert");

    const { findByDisplayValue, getByTestId } = await render(
      <ProfileProvider>
        <EditProfileScreen colors={mockColors} onBack={onBack} />
      </ProfileProvider>
    );

    await findByDisplayValue("Вадим");

    await fireEvent.changeText(getByTestId("input-displayName"), "Вадим Оновлений");
    await waitFor(() => {
      expect(getByTestId("save-profile-button").props.accessibilityState.disabled).toBe(false);
    });

    await fireEvent.press(getByTestId("edit-profile-back"));

    expect(alertSpy).toHaveBeenCalledTimes(1);
    const buttons = alertSpy.mock.calls[0][2]!;
    expect(buttons.map((b) => b.text)).toEqual(["Зберегти", "Відхилити", "Залишитися"]);

    // Clicking "Залишитися" keeps user on screen
    await act(async () => {
      buttons[2].onPress?.();
    });
    expect(onBack).not.toHaveBeenCalled();

    // Re-trigger exit and click "Відхилити"
    await fireEvent.press(getByTestId("edit-profile-back"));
    await act(async () => {
      alertSpy.mock.calls[1][2]![1].onPress?.();
    });
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
