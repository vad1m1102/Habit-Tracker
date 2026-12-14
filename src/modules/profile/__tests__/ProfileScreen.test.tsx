import React from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { __mockFs } from "../../../../jest.setup";
import { PROFILE_CONFIG } from "../config";
import { clearProfileLogs } from "../logger";
import { ProfileProvider } from "../ProfileContext";
import { ProfileScreen } from "../components/ProfileScreen";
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

describe("ProfileScreen", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    __mockFs.reset();
    clearProfileLogs();
    jest.restoreAllMocks();
  });

  it("renders skeleton while loading, then empty creation form and validates displayName", async () => {
    jest.spyOn(console, "info").mockImplementation(() => {});
    const onEditPress = jest.fn();

    let resolveStorage!: (value: string | null) => void;
    jest.spyOn(AsyncStorage, "getItem").mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStorage = resolve;
        })
    );

    const { getByTestId, queryByTestId, findByTestId, getByText } = await render(
      <ProfileProvider>
        <ProfileScreen colors={mockColors} onEditPress={onEditPress} />
      </ProfileProvider>
    );

    // While storage read is pending, skeleton is visible
    expect(getByTestId("profile-skeleton")).toBeTruthy();

    await act(async () => {
      resolveStorage(null);
    });

    const createBox = await findByTestId("profile-empty-create");
    expect(createBox).toBeTruthy();
    expect(queryByTestId("profile-skeleton")).toBeNull();

    // Invalid short name shows inline error
    await fireEvent.changeText(getByTestId("create-displayName-input"), "Я");
    await fireEvent.press(getByTestId("create-profile-submit"));
    expect(getByTestId("create-displayName-error")).toBeTruthy();

    // Valid name creates profile and shows Avatar with initials
    await fireEvent.changeText(getByTestId("create-displayName-input"), "Вадим Войцехівський");
    await fireEvent.changeText(getByTestId("create-bio-input"), "Розвиваю звички");
    await fireEvent.press(getByTestId("create-profile-submit"));

    await waitFor(() => {
      expect(getByTestId("profile-display-name").props.children).toBe("Вадим Войцехівський");
    });
    expect(getByText("ВВ")).toBeTruthy();
    expect(getByTestId("profile-bio").props.children).toBe("Розвиваю звички");
  });

  it("supports quick inline name edit and hides 'Видалити фото' when avatar is absent", async () => {
    jest.spyOn(console, "info").mockImplementation(() => {});
    jest.spyOn(console, "warn").mockImplementation(() => {});

    await AsyncStorage.setItem(
      PROFILE_CONFIG.storageKey,
      JSON.stringify({
        id: "uuid-1",
        displayName: "Вадим",
        bio: "Підпис",
        email: null,
        birthDate: null,
        avatarUri: null,
        createdAt: "2026-12-08T10:00:00.000Z",
        updatedAt: "2026-12-08T10:00:00.000Z",
        schemaVersion: 1,
      })
    );

    const { findByTestId, getByTestId, queryByTestId } = await render(
      <ProfileProvider>
        <ProfileScreen colors={mockColors} onEditPress={jest.fn()} />
      </ProfileProvider>
    );

    await findByTestId("profile-display-name");

    // Open avatar menu without avatar -> remove photo button must not exist
    await fireEvent.press(getByTestId("profile-avatar"));
    await findByTestId("avatar-menu-camera");
    expect(getByTestId("avatar-menu-gallery")).toBeTruthy();
    expect(queryByTestId("avatar-menu-remove")).toBeNull();
    await fireEvent.press(getByTestId("avatar-menu-cancel"));

    // Quick inline edit validation & save
    await fireEvent.press(getByTestId("quick-name-edit-button"));
    await fireEvent.changeText(getByTestId("quick-name-input"), "А");
    await fireEvent.press(getByTestId("quick-name-save"));
    expect(getByTestId("quick-name-error")).toBeTruthy();

    await fireEvent.changeText(getByTestId("quick-name-input"), "Олександр");
    await fireEvent.press(getByTestId("quick-name-save"));

    await waitFor(() => {
      expect(getByTestId("profile-display-name").props.children).toBe("Олександр");
    });
  });

  it("shows 'Видалити фото' when avatar exists and performs two-step profile deletion", async () => {
    jest.spyOn(console, "info").mockImplementation(() => {});
    __mockFs.dirs.add("file:///mock-document/avatars");
    __mockFs.files.set("file:///mock-document/avatars/avatar_123.jpg", {
      size: 20_000,
      content: "img",
    });

    await AsyncStorage.setItem(
      PROFILE_CONFIG.storageKey,
      JSON.stringify({
        id: "uuid-1",
        displayName: "Вадим",
        bio: null,
        email: null,
        birthDate: null,
        avatarUri: "avatars/avatar_123.jpg",
        createdAt: "2026-12-08T10:00:00.000Z",
        updatedAt: "2026-12-08T10:00:00.000Z",
        schemaVersion: 1,
      })
    );

    const alertSpy = jest.spyOn(Alert, "alert");

    const { findByTestId, getByTestId } = await render(
      <ProfileProvider>
        <ProfileScreen colors={mockColors} onEditPress={jest.fn()} />
      </ProfileProvider>
    );

    await findByTestId("profile-avatar-image");

    // Avatar menu now shows 'Видалити фото'
    await fireEvent.press(getByTestId("profile-avatar"));
    await findByTestId("avatar-menu-remove");
    await fireEvent.press(getByTestId("avatar-menu-cancel"));

    // Step 1 of delete profile confirmation
    await fireEvent.press(getByTestId("delete-profile-button"));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    const step1Msg = alertSpy.mock.calls[0][1];
    expect(step1Msg).toContain("звички та журнал виконання збережуться");

    const step1Buttons = alertSpy.mock.calls[0][2]!;
    await act(async () => {
      step1Buttons[1].onPress?.();
    });

    // Step 2 confirmation
    expect(alertSpy).toHaveBeenCalledTimes(2);
    const step2Buttons = alertSpy.mock.calls[1][2]!;
    await act(async () => {
      step2Buttons[1].onPress?.();
    });

    await findByTestId("profile-empty-create");
  });
});
