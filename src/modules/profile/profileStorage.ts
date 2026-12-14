import AsyncStorage from "@react-native-async-storage/async-storage";
import { PROFILE_CONFIG } from "./config";
import { logProfileEvent } from "./logger";
import {
  avatarUriSchema,
  birthDateSchema,
  bioSchema,
  displayNameSchema,
  emailSchema,
} from "./profileSchema";
import type { Profile, Result } from "./types";

/**
 * Migrates stored profile payloads from older schema versions to `PROFILE_CONFIG.schemaVersion`.
 */
export function migrateProfile(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const record = { ...(raw as Record<string, unknown>) };
  const version = typeof record.schemaVersion === "number" ? record.schemaVersion : 0;

  if (version === 0) {
    // Legacy v0 -> v1 migration example: map `name` -> `displayName` if needed
    if (typeof record.displayName !== "string" && typeof record.name === "string") {
      record.displayName = record.name;
    }
    record.schemaVersion = 1;
  }

  return record;
}

/**
 * Validates and normalizes an unknown JSON record into a strict `Profile` object.
 * Missing optional fields are filled with `null`.
 * Invalid or unsafe payloads return `null` instead of throwing.
 */
export function normalizeProfile(raw: unknown): Profile | null {
  const migrated = migrateProfile(raw);
  if (!migrated) {
    return null;
  }

  const id = typeof migrated.id === "string" && migrated.id.trim().length > 0 ? migrated.id : null;
  const createdAt =
    typeof migrated.createdAt === "string" && !Number.isNaN(Date.parse(migrated.createdAt))
      ? migrated.createdAt
      : null;
  const updatedAt =
    typeof migrated.updatedAt === "string" && !Number.isNaN(Date.parse(migrated.updatedAt))
      ? migrated.updatedAt
      : null;
  const schemaVersion =
    typeof migrated.schemaVersion === "number" && Number.isInteger(migrated.schemaVersion)
      ? migrated.schemaVersion
      : PROFILE_CONFIG.schemaVersion;

  if (!id || !createdAt || !updatedAt) {
    return null;
  }

  const nameParsed = displayNameSchema.safeParse(migrated.displayName);
  if (!nameParsed.success) {
    return null;
  }

  const bioParsed = bioSchema.safeParse(migrated.bio ?? null);
  const emailParsed = emailSchema.safeParse(migrated.email ?? null);
  const birthDateParsed = birthDateSchema.safeParse(migrated.birthDate ?? null);
  const avatarParsed = avatarUriSchema.safeParse(migrated.avatarUri ?? null);

  return {
    id,
    displayName: nameParsed.data,
    bio: bioParsed.success ? bioParsed.data : null,
    email: emailParsed.success ? emailParsed.data : null,
    birthDate: birthDateParsed.success ? birthDateParsed.data : null,
    avatarUri: avatarParsed.success ? avatarParsed.data : null,
    createdAt,
    updatedAt,
    schemaVersion,
  };
}

/**
 * Reads and normalizes the stored profile from AsyncStorage.
 * Corrupted JSON does not crash the app; it logs a WARNING and returns `data: null`.
 */
export async function readProfileFromStorage(): Promise<Result<Profile | null>> {
  try {
    const rawJson = await AsyncStorage.getItem(PROFILE_CONFIG.storageKey);
    if (!rawJson) {
      return { ok: true, data: null, error: null };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      logProfileEvent("WARNING", "PROFILE_STORAGE_CORRUPTED_JSON", {
        errorCode: "STORAGE_CORRUPTED_JSON",
      });
      return { ok: true, data: null, error: null };
    }

    const normalized = normalizeProfile(parsed);
    if (!normalized) {
      logProfileEvent("WARNING", "PROFILE_STORAGE_INVALID_SHAPE", {
        errorCode: "STORAGE_INVALID_SHAPE",
      });
      return { ok: true, data: null, error: null };
    }

    return { ok: true, data: normalized, error: null };
  } catch {
    logProfileEvent("ERROR", "PROFILE_STORAGE_READ_FAILED", {
      errorCode: "STORAGE_ERROR",
    });
    return {
      ok: false,
      data: null,
      error: {
        code: "STORAGE_ERROR",
        message: "Не вдалося прочитати дані профілю зі сховища",
      },
    };
  }
}

/**
 * Writes the profile object as JSON to AsyncStorage.
 */
export async function writeProfileToStorage(profile: Profile): Promise<Result<Profile>> {
  try {
    await AsyncStorage.setItem(PROFILE_CONFIG.storageKey, JSON.stringify(profile));
    return { ok: true, data: profile, error: null };
  } catch {
    logProfileEvent("ERROR", "PROFILE_STORAGE_WRITE_FAILED", {
      profileId: profile.id,
      errorCode: "STORAGE_ERROR",
    });
    return {
      ok: false,
      data: null,
      error: {
        code: "STORAGE_ERROR",
        message: "Не вдалося зберегти дані профілю у сховище",
      },
    };
  }
}

/**
 * Removes the profile entry from AsyncStorage.
 */
export async function removeProfileFromStorage(profileId?: string): Promise<Result<void>> {
  try {
    await AsyncStorage.removeItem(PROFILE_CONFIG.storageKey);
    return { ok: true, data: undefined, error: null };
  } catch {
    logProfileEvent("ERROR", "PROFILE_STORAGE_REMOVE_FAILED", {
      profileId,
      errorCode: "STORAGE_ERROR",
    });
    return {
      ok: false,
      data: null,
      error: {
        code: "STORAGE_ERROR",
        message: "Не вдалося видалити дані профілю зі сховища",
      },
    };
  }
}
