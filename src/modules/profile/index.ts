export { PROFILE_CONFIG } from "./config";

export type {
  AvatarSource,
  CreateProfileInput,
  Profile,
  ProfileError,
  ProfileErrorCode,
  ProfileFormValues,
  ProfileThemeColors,
  Result,
  UpdateProfileInput,
} from "./types";

export {
  clearProfileLogs,
  getProfileLogs,
  logProfileEvent,
  subscribeProfileLogs,
  type LogLevel,
  type ProfileLogEntry,
} from "./logger";

export {
  avatarUriSchema,
  bioSchema,
  birthDateSchema,
  createProfileSchema,
  displayNameSchema,
  emailSchema,
  EMAIL_REGEX,
  ISO_DATE_REGEX,
  isSafeRelativeAvatarPath,
  isValidBirthDate,
  normalizeBirthDate,
  normalizeOptionalText,
  profileFormSchema,
  SAFE_AVATAR_RELATIVE_PATH_REGEX,
  sanitizeText,
  updateProfileSchema,
  zodErrorToFieldErrors,
} from "./profileSchema";

export {
  migrateProfile,
  normalizeProfile,
  readProfileFromStorage,
  removeProfileFromStorage,
  writeProfileToStorage,
} from "./profileStorage";

export {
  avatarFileExists,
  deleteAvatarFile,
  ensureAvatarsDirectory,
  pickAvatarAsset,
  prepareAvatarFromAsset,
  processAvatarImage,
  resolveAvatarFile,
  resolveAvatarFullUri,
  saveProcessedAvatarFile,
  validateInputImage,
  type PickedImageAsset,
} from "./avatarService";

export {
  changeProfileAvatar,
  createProfile,
  deleteProfile,
  generateUuidV4,
  getProfile,
  isWriteInProgress,
  removeProfileAvatar,
  replaceProfileAvatarPath,
  updateProfile,
} from "./profileService";

export { ProfileProvider, useProfile, type ProfileContextValue } from "./ProfileContext";

export {
  Avatar,
  getAvatarBackgroundColor,
  getInitials,
  type AvatarProps,
} from "./components/Avatar";
export {
  AvatarMenuModal,
  type AvatarMenuModalProps,
} from "./components/AvatarMenuModal";
export { ProfileSkeleton } from "./components/ProfileSkeleton";
export {
  ProfileScreen,
  type ProfileScreenProps,
} from "./components/ProfileScreen";
export {
  EditProfileScreen,
  type EditProfileScreenProps,
} from "./components/EditProfileScreen";
