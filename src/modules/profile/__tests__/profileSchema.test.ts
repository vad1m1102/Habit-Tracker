import {
  avatarUriSchema,
  bioSchema,
  birthDateSchema,
  createProfileSchema,
  displayNameSchema,
  emailSchema,
  isSafeRelativeAvatarPath,
  isValidBirthDate,
  profileFormSchema,
  sanitizeText,
} from "../profileSchema";

describe("profileSchema", () => {
  describe("sanitizeText", () => {
    it("trims whitespace and removes ASCII control characters", () => {
      expect(sanitizeText("  Вадим\u0000\u0007\u001F  ")).toBe("Вадим");
      expect(sanitizeText("\u007FПривіт\t\n")).toBe("Привіт");
    });
  });

  describe("displayNameSchema", () => {
    it("accepts valid names (2-40 chars after trim)", () => {
      expect(displayNameSchema.parse("  Аня  ")).toBe("Аня");
      expect(displayNameSchema.parse("А".repeat(40))).toHaveLength(40);
    });

    it("rejects names shorter than 2 chars after trimming or > 40 chars", () => {
      expect(displayNameSchema.safeParse(" ").success).toBe(false);
      expect(displayNameSchema.safeParse("Я").success).toBe(false);
      expect(displayNameSchema.safeParse("А".repeat(41)).success).toBe(false);
    });
  });

  describe("bioSchema", () => {
    it("normalizes empty or null bio to null", () => {
      expect(bioSchema.parse("")).toBeNull();
      expect(bioSchema.parse("   ")).toBeNull();
      expect(bioSchema.parse(null)).toBeNull();
      expect(bioSchema.parse(undefined)).toBeNull();
    });

    it("accepts up to 160 chars and rejects > 160 chars", () => {
      expect(bioSchema.parse("Щодня крокую до мети")).toBe("Щодня крокую до мети");
      expect(bioSchema.safeParse("А".repeat(160)).success).toBe(true);
      expect(bioSchema.safeParse("А".repeat(161)).success).toBe(false);
    });
  });

  describe("emailSchema", () => {
    it("accepts valid email or empty/null", () => {
      expect(emailSchema.parse("")).toBeNull();
      expect(emailSchema.parse("  user@example.com ")).toBe("user@example.com");
      expect(emailSchema.parse("vadim.v@univ.edu.ua")).toBe("vadim.v@univ.edu.ua");
    });

    it("rejects malformed emails or > 254 chars", () => {
      expect(emailSchema.safeParse("invalid-email").success).toBe(false);
      expect(emailSchema.safeParse("name@domain").success).toBe(false);
      expect(emailSchema.safeParse("@domain.com").success).toBe(false);
      const longLocal = "a".repeat(250);
      expect(emailSchema.safeParse(`${longLocal}@ex.ua`).success).toBe(false);
    });
  });

  describe("birthDateSchema", () => {
    it("accepts valid dates between 1900 and today", () => {
      expect(birthDateSchema.parse("2003-05-14")).toBe("2003-05-14");
      expect(birthDateSchema.parse("1900-01-01")).toBe("1900-01-01");
      expect(birthDateSchema.parse("2003-05-14T10:00:00.000Z")).toBe("2003-05-14");
      expect(birthDateSchema.parse("")).toBeNull();
    });

    it("rejects invalid calendar dates, pre-1900, and future dates", () => {
      expect(isValidBirthDate("1899-12-31")).toBe(false);
      expect(isValidBirthDate("2025-02-30")).toBe(false);
      expect(isValidBirthDate("2025-13-01")).toBe(false);
      expect(isValidBirthDate("2099-01-01")).toBe(false);
      expect(birthDateSchema.safeParse("2099-01-01").success).toBe(false);
    });
  });

  describe("avatar path safety", () => {
    it("accepts relative paths strictly inside avatars/", () => {
      expect(isSafeRelativeAvatarPath("avatars/avatar_1700000000.jpg")).toBe(true);
      expect(isSafeRelativeAvatarPath(null)).toBe(true);
      expect(avatarUriSchema.safeParse("avatars/avatar_1.jpeg").success).toBe(true);
    });

    it("blocks path traversal and external URIs", () => {
      expect(isSafeRelativeAvatarPath("../secret.jpg")).toBe(false);
      expect(isSafeRelativeAvatarPath("avatars/../secret.jpg")).toBe(false);
      expect(isSafeRelativeAvatarPath("/etc/passwd.jpg")).toBe(false);
      expect(isSafeRelativeAvatarPath("file:///tmp/a.jpg")).toBe(false);
      expect(isSafeRelativeAvatarPath("avatars\\a.jpg")).toBe(false);
      expect(avatarUriSchema.safeParse("../outside.jpg").success).toBe(false);
    });
  });

  describe("createProfileSchema & profileFormSchema", () => {
    it("requires only displayName on creation", () => {
      const res = createProfileSchema.parse({ displayName: "Вадим" });
      expect(res).toEqual({
        displayName: "Вадим",
        bio: null,
        email: null,
        birthDate: null,
      });
    });

    it("validates form values cleanly", () => {
      const ok = profileFormSchema.safeParse({
        displayName: "Вадим",
        bio: "",
        email: "",
        birthDate: "",
      });
      expect(ok.success).toBe(true);
    });
  });
});
