export type ProfileErrorCode =
  | "PROFILE_EXISTS"
  | "PROFILE_NOT_FOUND"
  | "VALIDATION_ERROR"
  | "STORAGE_ERROR"
  | "FILE_TOO_LARGE"
  | "INVALID_FILE_TYPE"
  | "INVALID_AVATAR_PATH"
  | "PERMISSION_DENIED"
  | "IMAGE_PROCESSING_ERROR"
  | "SAVE_IN_PROGRESS"
  | "CANCELLED"
  | "UNKNOWN_ERROR";

export type ProfileError = {
  code: ProfileErrorCode;
  message: string;
  fieldErrors?: Record<string, string>;
};

export type Result<T> =
  | { ok: true; data: T; error: null }
  | { ok: false; data: null; error: ProfileError };

export type Profile = {
  id: string;
  displayName: string;
  bio: string | null;
  email: string | null;
  birthDate: string | null;
  avatarUri: string | null;
  createdAt: string;
  updatedAt: string;
  schemaVersion: number;
};

export type CreateProfileInput = {
  displayName: string;
  bio?: string | null;
  email?: string | null;
  birthDate?: string | null;
};

export type UpdateProfileInput = {
  displayName?: string;
  bio?: string | null;
  email?: string | null;
  birthDate?: string | null;
  avatarUri?: string | null;
};

export type ProfileFormValues = {
  displayName: string;
  bio: string;
  email: string;
  birthDate: string;
};

export type AvatarSource = "camera" | "gallery";

export type ProfileThemeColors = {
  bg: string;
  card: string;
  surface: string;
  text: string;
  sub: string;
  accent: string;
  danger: string;
  border: string;
};
