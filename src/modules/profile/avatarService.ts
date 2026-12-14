import { Directory, File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { PROFILE_CONFIG } from "./config";
import { logProfileEvent } from "./logger";
import { isSafeRelativeAvatarPath } from "./profileSchema";
import type { AvatarSource, ProfileError, Result } from "./types";

export type PickedImageAsset = {
  uri: string;
  width?: number;
  height?: number;
  mimeType?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
};

function getAvatarsDirectory(): Directory {
  return new Directory(Paths.document, PROFILE_CONFIG.avatar.directoryName);
}

export function ensureAvatarsDirectory(): void {
  const dir = getAvatarsDirectory();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
}

/**
 * Safely resolves a relative `avatars/...` path to a `File` inside `documentDirectory/avatars/`.
 * Returns `null` if the path attempts directory traversal or points outside `avatars/`.
 */
export function resolveAvatarFile(relativePath: string | null | undefined): File | null {
  if (!relativePath || !isSafeRelativeAvatarPath(relativePath)) {
    if (relativePath) {
      logProfileEvent("WARNING", "AVATAR_INVALID_PATH_BLOCKED", {
        errorCode: "INVALID_AVATAR_PATH",
      });
    }
    return null;
  }

  const fileName = relativePath.slice(`${PROFILE_CONFIG.avatar.directoryName}/`.length);
  return new File(getAvatarsDirectory(), fileName);
}

/**
 * Checks whether the avatar file referenced by `relativePath` exists on disk.
 */
export function avatarFileExists(relativePath: string | null | undefined): boolean {
  const file = resolveAvatarFile(relativePath);
  if (!file) return false;
  try {
    return file.exists;
  } catch {
    return false;
  }
}

/**
 * Resolves a stored relative `avatarUri` to an absolute `file://` URI if the file exists.
 */
export function resolveAvatarFullUri(relativePath: string | null | undefined): string | null {
  const file = resolveAvatarFile(relativePath);
  if (!file) return null;
  try {
    return file.exists ? file.uri : null;
  } catch {
    return null;
  }
}

function extractExtension(value: string | null | undefined): string | null {
  if (!value) return null;
  const clean = value.split("?")[0].split("#")[0];
  const dotIdx = clean.lastIndexOf(".");
  if (dotIdx === -1 || dotIdx === clean.length - 1) return null;
  return clean.slice(dotIdx + 1).toLowerCase();
}

/**
 * Validates input image format (JPEG, PNG, HEIC) and size (<= 10 MB).
 */
export function validateInputImage(asset: PickedImageAsset): ProfileError | null {
  const allowedMimes: readonly string[] = PROFILE_CONFIG.avatar.allowedMimeTypes;
  const allowedExts: readonly string[] = PROFILE_CONFIG.avatar.allowedExtensions;

  const mime = asset.mimeType ? asset.mimeType.toLowerCase() : null;
  const ext = extractExtension(asset.fileName) ?? extractExtension(asset.uri);

  const mimeValid = mime ? allowedMimes.includes(mime) : false;
  const extValid = ext ? allowedExts.includes(ext) : false;

  if ((mime && !mimeValid) || (!mime && !extValid)) {
    return {
      code: "INVALID_FILE_TYPE",
      message: "Підтримуються лише зображення у форматах JPEG, PNG або HEIC",
    };
  }

  let fileSize = typeof asset.fileSize === "number" ? asset.fileSize : null;
  if (fileSize === null) {
    try {
      const sourceFile = new File(asset.uri);
      if (sourceFile.exists && typeof sourceFile.size === "number" && sourceFile.size > 0) {
        fileSize = sourceFile.size;
      }
    } catch {
      // Size might not be inspectable for certain virtual URIs before manipulation
    }
  }

  if (fileSize !== null && fileSize > PROFILE_CONFIG.avatar.maxInputBytes) {
    return {
      code: "FILE_TOO_LARGE",
      message: "Розмір файлу перевищує допустимий ліміт 10 МБ",
    };
  }

  return null;
}

/**
 * Crops the image to 1:1 center square, resizes to 512x512, and saves as JPEG (target <= 300 KB).
 */
export async function processAvatarImage(
  asset: PickedImageAsset
): Promise<Result<string>> {
  try {
    let width = asset.width;
    let height = asset.height;

    if (!width || !height || width <= 0 || height <= 0) {
      const probed = await ImageManipulator.manipulate(asset.uri).renderAsync();
      width = probed.width;
      height = probed.height;
    }

    const side = Math.min(width, height);
    const originX = Math.max(0, Math.floor((width - side) / 2));
    const originY = Math.max(0, Math.floor((height - side) / 2));

    const targetSize = PROFILE_CONFIG.avatar.targetDimension;
    const rendered = await ImageManipulator.manipulate(asset.uri)
      .crop({
        originX,
        originY,
        width: side,
        height: side,
      })
      .resize({
        width: targetSize,
        height: targetSize,
      })
      .renderAsync();

    let quality: number = PROFILE_CONFIG.avatar.compressQuality;
    let saved = await rendered.saveAsync({
      format: SaveFormat.JPEG,
      compress: quality,
    });

    // Step down compression if output still exceeds 300 KB target
    while (quality > PROFILE_CONFIG.avatar.minCompressQuality) {
      let currentSize = 0;
      try {
        const outFile = new File(saved.uri);
        currentSize = outFile.exists ? outFile.size : 0;
      } catch {
        currentSize = 0;
      }

      if (currentSize === 0 || currentSize <= PROFILE_CONFIG.avatar.targetMaxBytes) {
        break;
      }

      quality = Math.max(
        PROFILE_CONFIG.avatar.minCompressQuality,
        Number((quality - 0.15).toFixed(2))
      );
      saved = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: quality,
      });
    }

    return { ok: true, data: saved.uri, error: null };
  } catch {
    logProfileEvent("ERROR", "AVATAR_IMAGE_PROCESSING_FAILED", {
      errorCode: "IMAGE_PROCESSING_ERROR",
    });
    return {
      ok: false,
      data: null,
      error: {
        code: "IMAGE_PROCESSING_ERROR",
        message: "Не вдалося обробити зображення. Спробуйте інше фото",
      },
    };
  }
}

/**
 * Copies a processed temporary JPEG into `documentDirectory/avatars/` with a timestamped name
 * to prevent stale image caching, and returns the relative path `avatars/...`.
 */
export async function saveProcessedAvatarFile(tempUri: string): Promise<Result<string>> {
  try {
    ensureAvatarsDirectory();
    const timestamp = Date.now();
    const suffix = Math.random().toString(36).slice(2, 6);
    const fileName = `avatar_${timestamp}_${suffix}.jpg`;
    const relativePath = `${PROFILE_CONFIG.avatar.directoryName}/${fileName}`;

    const sourceFile = new File(tempUri);
    const targetFile = new File(getAvatarsDirectory(), fileName);
    await sourceFile.copy(targetFile);

    // Best-effort cleanup of temp cache file
    try {
      if (sourceFile.exists && sourceFile.uri !== targetFile.uri) {
        sourceFile.delete();
      }
    } catch {
      // Ignore temp cleanup failure
    }

    return { ok: true, data: relativePath, error: null };
  } catch {
    logProfileEvent("ERROR", "AVATAR_FILE_SAVE_FAILED", {
      errorCode: "STORAGE_ERROR",
    });
    return {
      ok: false,
      data: null,
      error: {
        code: "STORAGE_ERROR",
        message: "Не вдалося зберегти файл аватара на пристрій",
      },
    };
  }
}

/**
 * Deletes an avatar file inside `documentDirectory/avatars/`.
 */
export async function deleteAvatarFile(
  relativePath: string | null | undefined,
  profileId?: string
): Promise<Result<void>> {
  if (!relativePath) {
    return { ok: true, data: undefined, error: null };
  }

  const file = resolveAvatarFile(relativePath);
  if (!file) {
    return {
      ok: false,
      data: null,
      error: {
        code: "INVALID_AVATAR_PATH",
        message: "Неприпустимий шлях до файлу аватара",
      },
    };
  }

  try {
    if (file.exists) {
      file.delete();
      logProfileEvent("INFO", "AVATAR_FILE_DELETED", { profileId });
    }
    return { ok: true, data: undefined, error: null };
  } catch {
    logProfileEvent("ERROR", "AVATAR_FILE_DELETE_FAILED", {
      profileId,
      errorCode: "STORAGE_ERROR",
    });
    return {
      ok: false,
      data: null,
      error: {
        code: "STORAGE_ERROR",
        message: "Не вдалося видалити файл аватара",
      },
    };
  }
}

/**
 * Checks/requests camera or gallery permissions and opens the native picker.
 */
export async function pickAvatarAsset(
  source: AvatarSource,
  profileId?: string
): Promise<Result<PickedImageAsset>> {
  try {
    if (source === "camera") {
      const current = await ImagePicker.getCameraPermissionsAsync();
      let granted = current.granted;
      if (!granted) {
        const requested = await ImagePicker.requestCameraPermissionsAsync();
        granted = requested.granted;
      }
      if (!granted) {
        logProfileEvent("WARNING", "AVATAR_CAMERA_PERMISSION_DENIED", {
          profileId,
          errorCode: "PERMISSION_DENIED",
        });
        return {
          ok: false,
          data: null,
          error: {
            code: "PERMISSION_DENIED",
            message:
              "Доступ до камери заборонено. Увімкніть дозвіл у налаштуваннях пристрою, щоб зробити фото профілю.",
          },
        };
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });

      if (result.canceled || !result.assets?.[0]) {
        return {
          ok: false,
          data: null,
          error: { code: "CANCELLED", message: "Зйомку скасовано" },
        };
      }

      const asset = result.assets[0];
      return {
        ok: true,
        data: {
          uri: asset.uri,
          width: asset.width,
          height: asset.height,
          mimeType: asset.mimeType,
          fileName: asset.fileName,
          fileSize: asset.fileSize,
        },
        error: null,
      };
    }

    const current = await ImagePicker.getMediaLibraryPermissionsAsync();
    let granted = current.granted;
    if (!granted) {
      const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
      granted = requested.granted;
    }
    if (!granted) {
      logProfileEvent("WARNING", "AVATAR_GALLERY_PERMISSION_DENIED", {
        profileId,
        errorCode: "PERMISSION_DENIED",
      });
      return {
        ok: false,
        data: null,
        error: {
          code: "PERMISSION_DENIED",
          message:
            "Доступ до галереї заборонено. Увімкніть дозвіл у налаштуваннях пристрою, щоб обрати фото.",
        },
      };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });

    if (result.canceled || !result.assets?.[0]) {
      return {
        ok: false,
        data: null,
        error: { code: "CANCELLED", message: "Вибір фото скасовано" },
      };
    }

    const asset = result.assets[0];
    return {
      ok: true,
      data: {
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
        mimeType: asset.mimeType,
        fileName: asset.fileName,
        fileSize: asset.fileSize,
      },
      error: null,
    };
  } catch {
    logProfileEvent("ERROR", "AVATAR_PICKER_FAILED", {
      profileId,
      errorCode: "IMAGE_PROCESSING_ERROR",
    });
    return {
      ok: false,
      data: null,
      error: {
        code: "IMAGE_PROCESSING_ERROR",
        message: "Не вдалося відкрити вибір зображення",
      },
    };
  }
}

/**
 * Full pipeline: validate -> 1:1 crop & resize 512x512 JPEG -> save to `avatars/`.
 */
export async function prepareAvatarFromAsset(
  asset: PickedImageAsset
): Promise<Result<string>> {
  const validationError = validateInputImage(asset);
  if (validationError) {
    logProfileEvent("WARNING", "AVATAR_VALIDATION_FAILED", {
      errorCode: validationError.code,
    });
    return { ok: false, data: null, error: validationError };
  }

  const processed = await processAvatarImage(asset);
  if (!processed.ok) {
    return processed;
  }

  return saveProcessedAvatarFile(processed.data);
}
