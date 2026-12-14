import {
  avatarFileExists,
  deleteAvatarFile,
  pickAvatarAsset,
  prepareAvatarFromAsset,
} from "./avatarService";
import { PROFILE_CONFIG } from "./config";
import { logProfileEvent } from "./logger";
import {
  createProfileSchema,
  isSafeRelativeAvatarPath,
  updateProfileSchema,
  zodErrorToFieldErrors,
} from "./profileSchema";
import {
  readProfileFromStorage,
  removeProfileFromStorage,
  writeProfileToStorage,
} from "./profileStorage";
import type {
  AvatarSource,
  CreateProfileInput,
  Profile,
  Result,
  UpdateProfileInput,
} from "./types";

let writeInProgress = false;

/**
 * Generates an RFC 4122 v4 UUID string without requiring external runtime polyfills.
 */
export function generateUuidV4(): string {
  const cryptoObj = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return cryptoObj.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  // Set version (4) and RFC 4122 variant (10xx)
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(
    16,
    20
  )}-${hex.slice(20)}`;
}

async function withWriteLock<T>(task: () => Promise<Result<T>>): Promise<Result<T>> {
  if (writeInProgress) {
    return {
      ok: false,
      data: null,
      error: {
        code: "SAVE_IN_PROGRESS",
        message: "Збереження вже виконується",
      },
    };
  }

  writeInProgress = true;
  try {
    return await task();
  } finally {
    writeInProgress = false;
  }
}

export function isWriteInProgress(): boolean {
  return writeInProgress;
}

/**
 * Reads the current profile. If `avatarUri` points to a missing file on disk,
 * silently resets `avatarUri` to `null` without notifying the user.
 */
export async function getProfile(): Promise<Result<Profile | null>> {
  const readResult = await readProfileFromStorage();
  if (!readResult.ok || !readResult.data) {
    return readResult;
  }

  const profile = readResult.data;
  if (profile.avatarUri && !avatarFileExists(profile.avatarUri)) {
    logProfileEvent("WARNING", "AVATAR_MISSING_ON_DISK_RESET", {
      profileId: profile.id,
    });
    const cleaned: Profile = {
      ...profile,
      avatarUri: null,
    };
    const writeRes = await writeProfileToStorage(cleaned);
    return writeRes.ok ? writeRes : { ok: true, data: cleaned, error: null };
  }

  return { ok: true, data: profile, error: null };
}

/**
 * Creates the single local user profile.
 * Blocks creating a second profile with `PROFILE_EXISTS`.
 */
export async function createProfile(input: CreateProfileInput): Promise<Result<Profile>> {
  return withWriteLock(async () => {
    const existingResult = await readProfileFromStorage();
    if (!existingResult.ok) {
      return existingResult;
    }

    if (existingResult.data !== null) {
      logProfileEvent("WARNING", "PROFILE_CREATE_REJECTED_EXISTS", {
        profileId: existingResult.data.id,
        errorCode: "PROFILE_EXISTS",
      });
      return {
        ok: false,
        data: null,
        error: {
          code: "PROFILE_EXISTS",
          message: "Профіль уже існує. Другий профіль створити не можна.",
        },
      };
    }

    const parsed = createProfileSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors = zodErrorToFieldErrors(parsed.error);
      logProfileEvent("WARNING", "PROFILE_CREATE_VALIDATION_ERROR", {
        errorCode: "VALIDATION_ERROR",
      });
      return {
        ok: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Перевірте правильність заповнення полів",
          fieldErrors,
        },
      };
    }

    const now = new Date().toISOString();
    const profile: Profile = {
      id: generateUuidV4(),
      displayName: parsed.data.displayName,
      bio: parsed.data.bio ?? null,
      email: parsed.data.email ?? null,
      birthDate: parsed.data.birthDate ?? null,
      avatarUri: null,
      createdAt: now,
      updatedAt: now,
      schemaVersion: PROFILE_CONFIG.schemaVersion,
    };

    const writeRes = await writeProfileToStorage(profile);
    if (!writeRes.ok) {
      return writeRes;
    }

    logProfileEvent("INFO", "PROFILE_CREATED", { profileId: profile.id });
    return writeRes;
  });
}

/**
 * Updates only changed fields of the existing profile and refreshes `updatedAt`.
 */
export async function updateProfile(patch: UpdateProfileInput): Promise<Result<Profile>> {
  return withWriteLock(async () => {
    const existingResult = await readProfileFromStorage();
    if (!existingResult.ok) {
      return existingResult;
    }

    const current = existingResult.data;
    if (!current) {
      return {
        ok: false,
        data: null,
        error: {
          code: "PROFILE_NOT_FOUND",
          message: "Профіль не знайдено",
        },
      };
    }

    const parsed = updateProfileSchema.safeParse(patch);
    if (!parsed.success) {
      const fieldErrors = zodErrorToFieldErrors(parsed.error);
      logProfileEvent("WARNING", "PROFILE_UPDATE_VALIDATION_ERROR", {
        profileId: current.id,
        errorCode: "VALIDATION_ERROR",
      });
      return {
        ok: false,
        data: null,
        error: {
          code: "VALIDATION_ERROR",
          message: "Перевірте правильність заповнення полів",
          fieldErrors,
        },
      };
    }

    const data = parsed.data;
    const changedFields: Partial<Profile> = {};
    let hasChanges = false;

    if (data.displayName !== undefined && data.displayName !== current.displayName) {
      changedFields.displayName = data.displayName;
      hasChanges = true;
    }
    if (data.bio !== undefined && data.bio !== current.bio) {
      changedFields.bio = data.bio;
      hasChanges = true;
    }
    if (data.email !== undefined && data.email !== current.email) {
      changedFields.email = data.email;
      hasChanges = true;
    }
    if (data.birthDate !== undefined && data.birthDate !== current.birthDate) {
      changedFields.birthDate = data.birthDate;
      hasChanges = true;
    }
    if (data.avatarUri !== undefined && data.avatarUri !== current.avatarUri) {
      changedFields.avatarUri = data.avatarUri;
      hasChanges = true;
    }

    if (!hasChanges) {
      return { ok: true, data: current, error: null };
    }

    const next: Profile = {
      ...current,
      ...changedFields,
      updatedAt: new Date().toISOString(),
    };

    const writeRes = await writeProfileToStorage(next);
    if (!writeRes.ok) {
      return writeRes;
    }

    logProfileEvent("INFO", "PROFILE_UPDATED", { profileId: current.id });
    return writeRes;
  });
}

/**
 * Safely replaces the profile's avatar with an already-saved file inside `avatars/`:
 * 1) Updates profile to point to `newRelativeAvatarPath`
 * 2) Deletes the previous avatar file ONLY after profile update succeeds
 * 3) If profile update fails, rolls back by deleting `newRelativeAvatarPath`.
 */
export async function replaceProfileAvatarPath(
  newRelativeAvatarPath: string
): Promise<Result<Profile>> {
  if (!isSafeRelativeAvatarPath(newRelativeAvatarPath)) {
    logProfileEvent("WARNING", "AVATAR_UNSAFE_PATH_REJECTED", {
      errorCode: "INVALID_AVATAR_PATH",
    });
    return {
      ok: false,
      data: null,
      error: {
        code: "INVALID_AVATAR_PATH",
        message: "Неприпустимий шлях до файлу аватара",
      },
    };
  }

  return withWriteLock(async () => {
    const existingResult = await readProfileFromStorage();
    if (!existingResult.ok) {
      await deleteAvatarFile(newRelativeAvatarPath);
      return existingResult;
    }

    const current = existingResult.data;
    if (!current) {
      await deleteAvatarFile(newRelativeAvatarPath);
      return {
        ok: false,
        data: null,
        error: {
          code: "PROFILE_NOT_FOUND",
          message: "Профіль не знайдено",
        },
      };
    }

    const oldAvatarUri = current.avatarUri;
    const isReplacing = Boolean(oldAvatarUri);
    const next: Profile = {
      ...current,
      avatarUri: newRelativeAvatarPath,
      updatedAt: new Date().toISOString(),
    };

    const writeRes = await writeProfileToStorage(next);
    if (!writeRes.ok) {
      // Roll back the newly written avatar file so the previous avatar stays intact
      await deleteAvatarFile(newRelativeAvatarPath, current.id);
      return writeRes;
    }

    if (oldAvatarUri && oldAvatarUri !== newRelativeAvatarPath) {
      await deleteAvatarFile(oldAvatarUri, current.id);
    }

    logProfileEvent("INFO", isReplacing ? "AVATAR_REPLACED" : "AVATAR_SET", {
      profileId: current.id,
    });
    return writeRes;
  });
}

/**
 * Picks an image from camera or gallery, processes it (1:1, 512x512 JPEG),
 * writes the new file first, updates the profile, and deletes the old file.
 */
export async function changeProfileAvatar(source: AvatarSource): Promise<Result<Profile>> {
  const currentRes = await readProfileFromStorage();
  if (!currentRes.ok) {
    return currentRes;
  }
  if (!currentRes.data) {
    return {
      ok: false,
      data: null,
      error: {
        code: "PROFILE_NOT_FOUND",
        message: "Профіль не знайдено",
      },
    };
  }

  const picked = await pickAvatarAsset(source, currentRes.data.id);
  if (!picked.ok) {
    return picked;
  }

  const prepared = await prepareAvatarFromAsset(picked.data);
  if (!prepared.ok) {
    return prepared;
  }

  return replaceProfileAvatarPath(prepared.data);
}

/**
 * Removes the current avatar from the profile and deletes the underlying file.
 */
export async function removeProfileAvatar(): Promise<Result<Profile>> {
  return withWriteLock(async () => {
    const existingResult = await readProfileFromStorage();
    if (!existingResult.ok) {
      return existingResult;
    }

    const current = existingResult.data;
    if (!current) {
      return {
        ok: false,
        data: null,
        error: {
          code: "PROFILE_NOT_FOUND",
          message: "Профіль не знайдено",
        },
      };
    }

    if (!current.avatarUri) {
      return { ok: true, data: current, error: null };
    }

    const oldAvatarUri = current.avatarUri;
    const next: Profile = {
      ...current,
      avatarUri: null,
      updatedAt: new Date().toISOString(),
    };

    const writeRes = await writeProfileToStorage(next);
    if (!writeRes.ok) {
      return writeRes;
    }

    await deleteAvatarFile(oldAvatarUri, current.id);
    logProfileEvent("INFO", "AVATAR_REMOVED", { profileId: current.id });
    return writeRes;
  });
}

/**
 * Completely resets the profile and removes its avatar file.
 * Habits and completion logs are never touched.
 */
export async function deleteProfile(): Promise<Result<void>> {
  return withWriteLock(async () => {
    const existingResult = await readProfileFromStorage();
    if (!existingResult.ok) {
      return existingResult;
    }

    const current = existingResult.data;
    if (!current) {
      return {
        ok: false,
        data: null,
        error: {
          code: "PROFILE_NOT_FOUND",
          message: "Профіль не знайдено",
        },
      };
    }

    const profileId = current.id;
    const avatarUri = current.avatarUri;

    const removeRes = await removeProfileFromStorage(profileId);
    if (!removeRes.ok) {
      return removeRes;
    }

    if (avatarUri) {
      await deleteAvatarFile(avatarUri, profileId);
    }

    logProfileEvent("INFO", "PROFILE_DELETED", { profileId });
    return { ok: true, data: undefined, error: null };
  });
}
