export const PROFILE_CONFIG = {
  storageKey: "@habit_tracker/profile",
  schemaVersion: 1,
  displayName: {
    minLength: 2,
    maxLength: 40,
  },
  bio: {
    maxLength: 160,
  },
  email: {
    maxLength: 254,
  },
  birthDate: {
    minYear: 1900,
  },
  avatar: {
    directoryName: "avatars",
    targetDimension: 512,
    compressQuality: 0.8,
    minCompressQuality: 0.4,
    targetMaxBytes: 300 * 1024, // 300 KB
    maxInputBytes: 10 * 1024 * 1024, // 10 MB
    allowedMimeTypes: [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/heic",
      "image/heif",
    ] as const,
    allowedExtensions: ["jpg", "jpeg", "png", "heic", "heif"] as const,
  },
  logger: {
    maxEntries: 200,
  },
} as const;
