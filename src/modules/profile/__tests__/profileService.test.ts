import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { __mockFs } from "../../../../jest.setup";
import { avatarFileExists } from "../avatarService";
import { PROFILE_CONFIG } from "../config";
import { clearProfileLogs } from "../logger";
import {
  changeProfileAvatar,
  createProfile,
  deleteProfile,
  getProfile,
  removeProfileAvatar,
  replaceProfileAvatarPath,
  updateProfile,
} from "../profileService";

describe("profileService", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    __mockFs.reset();
    clearProfileLogs();
    jest.restoreAllMocks();
  });

  it("creates profile with UUID v4 and blocks creating a second profile with PROFILE_EXISTS", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});

    const first = await createProfile({ displayName: "  Вадим  " });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    expect(first.data.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
    expect(first.data.displayName).toBe("Вадим");
    expect(first.data.bio).toBeNull();
    expect(first.data.email).toBeNull();
    expect(first.data.birthDate).toBeNull();
    expect(first.data.avatarUri).toBeNull();
    expect(first.data.schemaVersion).toBe(1);

    const second = await createProfile({ displayName: "Другий" });
    expect(second.ok).toBe(false);
    expect(second.error?.code).toBe("PROFILE_EXISTS");

    warnSpy.mockRestore();
    infoSpy.mockRestore();
  });

  it("updates only changed fields and refreshes updatedAt", async () => {
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    const created = await createProfile({ displayName: "Вадим" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await new Promise((r) => setTimeout(r, 10));

    const updated = await updateProfile({
      displayName: "Вадим В.",
      bio: "Дисципліна щодня",
      email: "vadim@example.com",
      birthDate: "2003-08-24",
    });

    expect(updated.ok).toBe(true);
    if (!updated.ok) return;

    expect(updated.data.id).toBe(created.data.id);
    expect(updated.data.displayName).toBe("Вадим В.");
    expect(updated.data.bio).toBe("Дисципліна щодня");
    expect(updated.data.email).toBe("vadim@example.com");
    expect(updated.data.birthDate).toBe("2003-08-24");
    expect(updated.data.createdAt).toBe(created.data.createdAt);
    expect(updated.data.updatedAt >= created.data.updatedAt).toBe(true);

    // No-op update keeps updatedAt identical
    const sameUpdatedAt = updated.data.updatedAt;
    const noop = await updateProfile({ displayName: "Вадим В." });
    expect(noop.ok).toBe(true);
    if (noop.ok) {
      expect(noop.data.updatedAt).toBe(sameUpdatedAt);
    }

    infoSpy.mockRestore();
  });

  it("returns VALIDATION_ERROR for invalid update payloads", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    await createProfile({ displayName: "Вадим" });

    const res = await updateProfile({ displayName: "А", email: "bad-email" });
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe("VALIDATION_ERROR");
    expect(res.error?.fieldErrors?.displayName).toBeDefined();
    expect(res.error?.fieldErrors?.email).toBeDefined();

    warnSpy.mockRestore();
    infoSpy.mockRestore();
  });

  it("silently resets avatarUri to null on getProfile when avatar file is missing on disk", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    const created = await createProfile({ displayName: "Вадим" });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Point profile to an avatar path whose file is not in mockFs
    await AsyncStorage.setItem(
      PROFILE_CONFIG.storageKey,
      JSON.stringify({ ...created.data, avatarUri: "avatars/avatar_missing.jpg" })
    );

    const readRes = await getProfile();
    expect(readRes.ok).toBe(true);
    expect(readRes.data?.avatarUri).toBeNull();

    warnSpy.mockRestore();
    infoSpy.mockRestore();
  });

  it("safely replaces avatar: writes new file, updates profile, deletes old file; rolls back on storage write error", async () => {
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    await createProfile({ displayName: "Вадим" });

    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///mock-cache/pick1.jpg",
          width: 600,
          height: 600,
          mimeType: "image/jpeg",
          fileSize: 40_000,
        },
      ],
    });

    const firstAvatarRes = await changeProfileAvatar("gallery");
    expect(firstAvatarRes.ok).toBe(true);
    if (!firstAvatarRes.ok) return;

    const firstRelativePath = firstAvatarRes.data.avatarUri!;
    expect(avatarFileExists(firstRelativePath)).toBe(true);

    // Simulate failed storage write when replacing with a second avatar
    const secondRelativePath = "avatars/avatar_999999_new.jpg";
    __mockFs.dirs.add("file:///mock-document/avatars");
    __mockFs.files.set("file:///mock-document/avatars/avatar_999999_new.jpg", {
      size: 10_000,
      content: "new",
    });

    jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("Write fail"));

    const failedReplace = await replaceProfileAvatarPath(secondRelativePath);
    expect(failedReplace.ok).toBe(false);
    expect(failedReplace.error?.code).toBe("STORAGE_ERROR");
    // Rollback removed the new file and preserved the old file!
    expect(avatarFileExists(secondRelativePath)).toBe(false);
    expect(avatarFileExists(firstRelativePath)).toBe(true);

    // Successful replacement deletes the old avatar file
    __mockFs.files.set("file:///mock-document/avatars/avatar_999999_new2.jpg", {
      size: 10_000,
      content: "new2",
    });
    const okReplace = await replaceProfileAvatarPath("avatars/avatar_999999_new2.jpg");
    expect(okReplace.ok).toBe(true);
    expect(avatarFileExists(firstRelativePath)).toBe(false);
    expect(avatarFileExists("avatars/avatar_999999_new2.jpg")).toBe(true);

    // Removing avatar deletes file and sets avatarUri to null
    const removed = await removeProfileAvatar();
    expect(removed.ok).toBe(true);
    expect(removed.data?.avatarUri).toBeNull();
    expect(avatarFileExists("avatars/avatar_999999_new2.jpg")).toBe(false);

    infoSpy.mockRestore();
    errSpy.mockRestore();
  });

  it("deletes profile and avatar file without touching habits data", async () => {
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    await AsyncStorage.setItem("habits:v1", JSON.stringify([{ id: "h1", title: "Біг" }]));
    await createProfile({ displayName: "Вадим" });

    __mockFs.dirs.add("file:///mock-document/avatars");
    __mockFs.files.set("file:///mock-document/avatars/avatar_del.jpg", {
      size: 10_000,
      content: "del",
    });
    await replaceProfileAvatarPath("avatars/avatar_del.jpg");

    const delRes = await deleteProfile();
    expect(delRes.ok).toBe(true);
    expect(avatarFileExists("avatars/avatar_del.jpg")).toBe(false);

    const profileAfter = await getProfile();
    expect(profileAfter.data).toBeNull();

    // Habits remain completely untouched!
    const habitsJson = await AsyncStorage.getItem("habits:v1");
    expect(JSON.parse(habitsJson!)).toHaveLength(1);
    infoSpy.mockRestore();
  });

  it("returns PROFILE_NOT_FOUND when operating without a profile and prevents concurrent writes", async () => {
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});

    expect((await updateProfile({ displayName: "Тест" })).error?.code).toBe("PROFILE_NOT_FOUND");
    expect((await removeProfileAvatar()).error?.code).toBe("PROFILE_NOT_FOUND");
    expect((await deleteProfile()).error?.code).toBe("PROFILE_NOT_FOUND");
    expect((await changeProfileAvatar("gallery")).error?.code).toBe("PROFILE_NOT_FOUND");
    expect((await replaceProfileAvatarPath("../bad.jpg")).error?.code).toBe("INVALID_AVATAR_PATH");

    // Concurrent write lock test
    let resolveGet!: (val: string | null) => void;
    jest.spyOn(AsyncStorage, "getItem").mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveGet = resolve;
        })
    );

    const p1 = createProfile({ displayName: "Перший" });
    const p2 = createProfile({ displayName: "Другий" });
    const res2 = await p2;
    expect(res2.ok).toBe(false);
    expect(res2.error?.code).toBe("SAVE_IN_PROGRESS");

    resolveGet(null);
    const res1 = await p1;
    expect(res1.ok).toBe(true);

    // Storage write error on updateProfile and deleteProfile
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("Disk full"));
    const failedUpdate = await updateProfile({ displayName: "Нове Ім'я" });
    expect(failedUpdate.ok).toBe(false);
    expect(failedUpdate.error?.code).toBe("STORAGE_ERROR");

    jest.spyOn(AsyncStorage, "removeItem").mockRejectedValueOnce(new Error("Disk full"));
    const failedDelete = await deleteProfile();
    expect(failedDelete.ok).toBe(false);
    expect(failedDelete.error?.code).toBe("STORAGE_ERROR");

    errSpy.mockRestore();
    warnSpy.mockRestore();
    infoSpy.mockRestore();
  });
});
