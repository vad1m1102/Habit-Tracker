import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { resolveAvatarFullUri } from "./avatarService";
import {
  changeProfileAvatar,
  createProfile,
  deleteProfile,
  getProfile,
  removeProfileAvatar,
  updateProfile,
} from "./profileService";
import type {
  AvatarSource,
  CreateProfileInput,
  Profile,
  Result,
  UpdateProfileInput,
} from "./types";

export type ProfileContextValue = {
  profile: Profile | null;
  avatarFullUri: string | null;
  isLoading: boolean;
  isSaving: boolean;
  isProcessingAvatar: boolean;
  refreshProfile: () => Promise<Result<Profile | null>>;
  createProfile: (input: CreateProfileInput) => Promise<Result<Profile>>;
  updateProfile: (patch: UpdateProfileInput) => Promise<Result<Profile>>;
  changeAvatar: (source: AvatarSource) => Promise<Result<Profile>>;
  removeAvatar: () => Promise<Result<Profile>>;
  deleteProfile: () => Promise<Result<void>>;
};

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isProcessingAvatar, setIsProcessingAvatar] = useState(false);

  const refreshProfile = useCallback(async (): Promise<Result<Profile | null>> => {
    const res = await getProfile();
    if (res.ok) {
      setProfile(res.data);
    }
    setIsLoading(false);
    return res;
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const res = await getProfile();
      if (!active) return;
      if (res.ok) {
        setProfile(res.data);
      }
      setIsLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleCreate = useCallback(async (input: CreateProfileInput): Promise<Result<Profile>> => {
    setIsSaving(true);
    try {
      const res = await createProfile(input);
      if (res.ok) {
        setProfile(res.data);
      }
      return res;
    } finally {
      setIsSaving(false);
    }
  }, []);

  const handleUpdate = useCallback(async (patch: UpdateProfileInput): Promise<Result<Profile>> => {
    setIsSaving(true);
    try {
      const res = await updateProfile(patch);
      if (res.ok) {
        setProfile(res.data);
      }
      return res;
    } finally {
      setIsSaving(false);
    }
  }, []);

  const handleChangeAvatar = useCallback(async (source: AvatarSource): Promise<Result<Profile>> => {
    setIsProcessingAvatar(true);
    try {
      const res = await changeProfileAvatar(source);
      if (res.ok) {
        setProfile(res.data);
      }
      return res;
    } finally {
      setIsProcessingAvatar(false);
    }
  }, []);

  const handleRemoveAvatar = useCallback(async (): Promise<Result<Profile>> => {
    setIsProcessingAvatar(true);
    try {
      const res = await removeProfileAvatar();
      if (res.ok) {
        setProfile(res.data);
      }
      return res;
    } finally {
      setIsProcessingAvatar(false);
    }
  }, []);

  const handleDelete = useCallback(async (): Promise<Result<void>> => {
    setIsSaving(true);
    try {
      const res = await deleteProfile();
      if (res.ok) {
        setProfile(null);
      }
      return res;
    } finally {
      setIsSaving(false);
    }
  }, []);

  const avatarFullUri = useMemo(
    () => resolveAvatarFullUri(profile?.avatarUri),
    [profile?.avatarUri]
  );

  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      avatarFullUri,
      isLoading,
      isSaving,
      isProcessingAvatar,
      refreshProfile,
      createProfile: handleCreate,
      updateProfile: handleUpdate,
      changeAvatar: handleChangeAvatar,
      removeAvatar: handleRemoveAvatar,
      deleteProfile: handleDelete,
    }),
    [
      profile,
      avatarFullUri,
      isLoading,
      isSaving,
      isProcessingAvatar,
      refreshProfile,
      handleCreate,
      handleUpdate,
      handleChangeAvatar,
      handleRemoveAvatar,
      handleDelete,
    ]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

/**
 * Hook for reading and managing the local user profile across the application.
 */
export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) {
    throw new Error("useProfile must be used inside ProfileProvider");
  }
  return ctx;
}
