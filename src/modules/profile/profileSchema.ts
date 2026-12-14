import { z } from "zod";
import { PROFILE_CONFIG } from "./config";

/**
 * Regex for email validation: name@domain.tld
 */
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Regex for ISO calendar date (YYYY-MM-DD)
 */
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Safe relative path inside `avatars/` directory (blocks traversal and external URIs).
 */
export const SAFE_AVATAR_RELATIVE_PATH_REGEX = /^avatars\/[A-Za-z0-9][A-Za-z0-9_-]*\.(jpg|jpeg)$/i;

/**
 * Strips ASCII control characters and trims surrounding whitespace.
 */
export function sanitizeText(value: string): string {
  // Remove C0 control chars (U+0000..U+001F) and DEL (U+007F)
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}

/**
 * Normalizes optional text inputs: sanitizes and converts empty strings to null.
 */
export function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const cleaned = sanitizeText(value);
  return cleaned.length === 0 ? null : cleaned;
}

/**
 * Validates that a string is a valid calendar date in YYYY-MM-DD format
 * between `PROFILE_CONFIG.birthDate.minYear` and today's date (inclusive).
 */
export function isValidBirthDate(raw: string): boolean {
  const cleaned = sanitizeText(raw);
  const datePart = cleaned.length > 10 && cleaned[10] === "T" ? cleaned.slice(0, 10) : cleaned;

  if (!ISO_DATE_REGEX.test(datePart)) {
    return false;
  }

  const [yearStr, monthStr, dayStr] = datePart.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (year < PROFILE_CONFIG.birthDate.minYear) {
    return false;
  }

  // Verify calendar validity (e.g. reject 2024-02-30 or month 13)
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return false;
  }

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;

  return datePart <= todayStr;
}

/**
 * Normalizes a valid birth date input to `YYYY-MM-DD` (or `null` if empty).
 */
export function normalizeBirthDate(value: string | null | undefined): string | null {
  const cleaned = normalizeOptionalText(value);
  if (!cleaned) return null;
  return cleaned.length > 10 && cleaned[10] === "T" ? cleaned.slice(0, 10) : cleaned;
}

/**
 * Checks whether an avatar path is strictly relative within `avatars/`.
 */
export function isSafeRelativeAvatarPath(avatarUri: string | null | undefined): boolean {
  if (avatarUri === null || avatarUri === undefined) return true;
  if (typeof avatarUri !== "string") return false;
  if (avatarUri.includes("..") || avatarUri.includes("\\") || avatarUri.includes(":")) {
    return false;
  }
  return SAFE_AVATAR_RELATIVE_PATH_REGEX.test(avatarUri);
}

export const displayNameSchema = z
  .string({ required_error: "Введіть ім'я" })
  .transform(sanitizeText)
  .refine((val) => val.length >= PROFILE_CONFIG.displayName.minLength, {
    message: `Ім'я має містити щонайменше ${PROFILE_CONFIG.displayName.minLength} символи`,
  })
  .refine((val) => val.length <= PROFILE_CONFIG.displayName.maxLength, {
    message: `Ім'я не може перевищувати ${PROFILE_CONFIG.displayName.maxLength} символів`,
  });

export const bioSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => normalizeOptionalText(val))
  .refine((val) => val === null || val.length <= PROFILE_CONFIG.bio.maxLength, {
    message: `Підпис не може перевищувати ${PROFILE_CONFIG.bio.maxLength} символів`,
  });

export const emailSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => normalizeOptionalText(val))
  .refine((val) => val === null || val.length <= PROFILE_CONFIG.email.maxLength, {
    message: `E-mail не може перевищувати ${PROFILE_CONFIG.email.maxLength} символів`,
  })
  .refine((val) => val === null || EMAIL_REGEX.test(val), {
    message: "Некоректний формат e-mail (приклад: name@domain.tld)",
  });

export const birthDateSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => normalizeBirthDate(val))
  .refine((val) => val === null || isValidBirthDate(val), {
    message: "Введіть коректну дату (РРРР-ММ-ДД) від 1900 р. не пізніше сьогодні",
  });

export const avatarUriSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => (val === undefined ? null : val))
  .refine((val) => isSafeRelativeAvatarPath(val), {
    message: "Неприпустимий шлях до аватара",
  });

export const createProfileSchema = z.object({
  displayName: displayNameSchema,
  bio: bioSchema.optional().default(null),
  email: emailSchema.optional().default(null),
  birthDate: birthDateSchema.optional().default(null),
});

export const updateProfileSchema = z.object({
  displayName: displayNameSchema.optional(),
  bio: bioSchema.optional(),
  email: emailSchema.optional(),
  birthDate: birthDateSchema.optional(),
  avatarUri: avatarUriSchema.optional(),
});

/**
 * Form schema for React Hook Form (`EditProfileScreen`).
 * Keeps all fields as strings so controlled inputs behave cleanly.
 */
export const profileFormSchema = z.object({
  displayName: displayNameSchema,
  bio: z
    .string()
    .transform(sanitizeText)
    .refine((val) => val.length <= PROFILE_CONFIG.bio.maxLength, {
      message: `Підпис не може перевищувати ${PROFILE_CONFIG.bio.maxLength} символів`,
    }),
  email: z
    .string()
    .transform(sanitizeText)
    .refine((val) => val.length === 0 || val.length <= PROFILE_CONFIG.email.maxLength, {
      message: `E-mail не може перевищувати ${PROFILE_CONFIG.email.maxLength} символів`,
    })
    .refine((val) => val.length === 0 || EMAIL_REGEX.test(val), {
      message: "Некоректний формат e-mail (приклад: name@domain.tld)",
    }),
  birthDate: z
    .string()
    .transform(sanitizeText)
    .refine((val) => val.length === 0 || isValidBirthDate(val), {
      message: "Введіть коректну дату (РРРР-ММ-ДД) від 1900 р. не пізніше сьогодні",
    }),
});

export function zodErrorToFieldErrors(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : "_form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}
