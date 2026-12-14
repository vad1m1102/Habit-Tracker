import AsyncStorage from "@react-native-async-storage/async-storage";
import { PROFILE_CONFIG } from "../config";
import { clearProfileLogs, getProfileLogs } from "../logger";
import {
  migrateProfile,
  normalizeProfile,
  readProfileFromStorage,
  removeProfileFromStorage,
  writeProfileToStorage,
} from "../profileStorage";
import type { Profile } from "../types";

describe("profileStorage", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    clearProfileLogs();
    jest.restoreAllMocks();
  });

  it("returns null when profile key does not exist", async () => {
    const res = await readProfileFromStorage();
    expect(res).toEqual({ ok: true, data: null, error: null });
  });

  it("handles corrupted JSON gracefully without throwing and logs WARNING", async () => {
    await AsyncStorage.setItem(PROFILE_CONFIG.storageKey, "{corrupted-json");
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

    const res = await readProfileFromStorage();
    expect(res).toEqual({ ok: true, data: null, error: null });

    const logs = getProfileLogs();
    expect(logs.some((l) => l.level === "WARNING" && l.event === "PROFILE_STORAGE_CORRUPTED_JSON")).toBe(true);
    warnSpy.mockRestore();
  });

  it("fills missing optional fields with null during normalization", () => {
    const normalized = normalizeProfile({
      id: "uuid-123",
      displayName: "Вадим",
      createdAt: "2026-12-08T10:00:00.000Z",
      updatedAt: "2026-12-08T10:00:00.000Z",
      schemaVersion: 1,
    });

    expect(normalized).toEqual({
      id: "uuid-123",
      displayName: "Вадим",
      bio: null,
      email: null,
      birthDate: null,
      avatarUri: null,
      createdAt: "2026-12-08T10:00:00.000Z",
      updatedAt: "2026-12-08T10:00:00.000Z",
      schemaVersion: 1,
    });
  });

  it("migrates legacy v0 object to schemaVersion 1", () => {
    const migrated = migrateProfile({ name: "Олена", id: "1" });
    expect(migrated).toMatchObject({
      id: "1",
      displayName: "Олена",
      schemaVersion: 1,
    });
  });

  it("writes, reads, and removes profile from AsyncStorage", async () => {
    const sample: Profile = {
      id: "id-1",
      displayName: "Вадим",
      bio: "Ціль на 2026",
      email: "vadim@example.com",
      birthDate: "2004-03-15",
      avatarUri: "avatars/avatar_100.jpg",
      createdAt: "2026-12-08T10:00:00.000Z",
      updatedAt: "2026-12-08T10:00:00.000Z",
      schemaVersion: 1,
    };

    const writeRes = await writeProfileToStorage(sample);
    expect(writeRes.ok).toBe(true);

    const readRes = await readProfileFromStorage();
    expect(readRes).toEqual({ ok: true, data: sample, error: null });

    const removeRes = await removeProfileFromStorage(sample.id);
    expect(removeRes.ok).toBe(true);

    const afterRemove = await readProfileFromStorage();
    expect(afterRemove).toEqual({ ok: true, data: null, error: null });
  });

  it("returns STORAGE_ERROR when AsyncStorage throws", async () => {
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(AsyncStorage, "getItem").mockRejectedValueOnce(new Error("Disk I/O error"));

    const res = await readProfileFromStorage();
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe("STORAGE_ERROR");
    errSpy.mockRestore();
  });
});
