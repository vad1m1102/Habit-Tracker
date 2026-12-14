import { ImageManipulator } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { __mockFs } from "../../../../jest.setup";
import {
  avatarFileExists,
  deleteAvatarFile,
  pickAvatarAsset,
  prepareAvatarFromAsset,
  processAvatarImage,
  resolveAvatarFile,
  resolveAvatarFullUri,
  validateInputImage,
} from "../avatarService";
import { PROFILE_CONFIG } from "../config";

describe("avatarService", () => {
  beforeEach(() => {
    __mockFs.reset();
    jest.clearAllMocks();
  });

  describe("validateInputImage", () => {
    it("accepts JPEG, PNG, HEIC within 10 MB", () => {
      expect(
        validateInputImage({
          uri: "file:///cache/photo.jpg",
          mimeType: "image/jpeg",
          fileSize: 2 * 1024 * 1024,
        })
      ).toBeNull();
      expect(
        validateInputImage({
          uri: "file:///cache/photo.png",
          mimeType: "image/png",
          fileSize: 1024,
        })
      ).toBeNull();
      expect(
        validateInputImage({
          uri: "file:///cache/photo.heic",
          mimeType: "image/heic",
          fileSize: 1024,
        })
      ).toBeNull();
    });

    it("rejects unsupported formats like GIF/PDF", () => {
      const err = validateInputImage({
        uri: "file:///cache/anim.gif",
        mimeType: "image/gif",
        fileSize: 500,
      });
      expect(err?.code).toBe("INVALID_FILE_TYPE");
    });

    it("rejects files larger than 10 MB", () => {
      const err = validateInputImage({
        uri: "file:///cache/huge.jpg",
        mimeType: "image/jpeg",
        fileSize: PROFILE_CONFIG.avatar.maxInputBytes + 1,
      });
      expect(err?.code).toBe("FILE_TOO_LARGE");
    });
  });

  describe("processAvatarImage", () => {
    it("crops 1:1 square from center and resizes to 512x512 JPEG", async () => {
      const res = await processAvatarImage({
        uri: "file:///cache/raw.png",
        width: 1200,
        height: 800,
      });

      expect(res.ok).toBe(true);
      expect(ImageManipulator.manipulate).toHaveBeenCalledWith("file:///cache/raw.png");
      const ctx = (ImageManipulator.manipulate as jest.Mock).mock.results[0].value;
      expect(ctx.crop).toHaveBeenCalledWith({
        originX: 200,
        originY: 0,
        width: 800,
        height: 800,
      });
      expect(ctx.resize).toHaveBeenCalledWith({
        width: 512,
        height: 512,
      });
    });

    it("steps down compression quality when output exceeds 300 KB target", async () => {
      const saveAsyncMock = jest
        .fn()
        .mockImplementationOnce(async () => {
          const uri = "file:///mock-cache/big1.jpg";
          __mockFs.files.set(uri, { size: 420 * 1024, content: "big" });
          return { uri, width: 512, height: 512 };
        })
        .mockImplementationOnce(async () => {
          const uri = "file:///mock-cache/ok2.jpg";
          __mockFs.files.set(uri, { size: 180 * 1024, content: "ok" });
          return { uri, width: 512, height: 512 };
        });

      type Ctx = { crop: jest.Mock; resize: jest.Mock; renderAsync: jest.Mock };
      const ctx: Ctx = {
        crop: jest.fn((): Ctx => ctx),
        resize: jest.fn((): Ctx => ctx),
        renderAsync: jest.fn(async () => ({
          width: 512,
          height: 512,
          saveAsync: saveAsyncMock,
        })),
      };
      (ImageManipulator.manipulate as jest.Mock).mockReturnValueOnce(ctx);

      const res = await processAvatarImage({
        uri: "file:///cache/raw.jpg",
        width: 512,
        height: 512,
      });

      expect(res.ok).toBe(true);
      expect(saveAsyncMock).toHaveBeenCalledTimes(2);
      expect(res.data).toBe("file:///mock-cache/ok2.jpg");
    });
  });

  describe("prepareAvatarFromAsset, resolveAvatarFullUri & deleteAvatarFile", () => {
    it("saves processed image under avatars/ and deletes it cleanly", async () => {
      __mockFs.files.set("file:///mock-cache/src.jpg", { size: 100_000, content: "img" });
      const res = await prepareAvatarFromAsset({
        uri: "file:///mock-cache/src.jpg",
        width: 1000,
        height: 1000,
        mimeType: "image/jpeg",
        fileSize: 100_000,
      });

      expect(res.ok).toBe(true);
      if (!res.ok) return;

      expect(res.data).toMatch(/^avatars\/avatar_\d+_[a-z0-9]+\.jpg$/);
      expect(avatarFileExists(res.data)).toBe(true);
      expect(resolveAvatarFullUri(res.data)).toContain("avatars/avatar_");

      const del = await deleteAvatarFile(res.data, "profile-1");
      expect(del.ok).toBe(true);
      expect(avatarFileExists(res.data)).toBe(false);
      expect(resolveAvatarFullUri(res.data)).toBeNull();
    });

    it("blocks outside/traversal paths", async () => {
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
      expect(resolveAvatarFile("../outside.jpg")).toBeNull();
      expect(resolveAvatarFile("file:///etc/passwd.jpg")).toBeNull();

      const delRes = await deleteAvatarFile("../outside.jpg");
      expect(delRes.ok).toBe(false);
      expect(delRes.error?.code).toBe("INVALID_AVATAR_PATH");
      warnSpy.mockRestore();
    });
  });

  describe("pickAvatarAsset permissions", () => {
    it("returns PERMISSION_DENIED when camera permission is rejected", async () => {
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
      (ImagePicker.getCameraPermissionsAsync as jest.Mock).mockResolvedValueOnce({
        granted: false,
      });
      (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValueOnce({
        granted: false,
      });

      const res = await pickAvatarAsset("camera", "p-1");
      expect(res.ok).toBe(false);
      expect(res.error?.code).toBe("PERMISSION_DENIED");
      warnSpy.mockRestore();
    });

    it("returns asset when gallery image is picked", async () => {
      (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
        canceled: false,
        assets: [
          {
            uri: "file:///mock-cache/picked.jpg",
            width: 800,
            height: 800,
            mimeType: "image/jpeg",
            fileSize: 50_000,
          },
        ],
      });

      const res = await pickAvatarAsset("gallery", "p-1");
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.uri).toBe("file:///mock-cache/picked.jpg");
      }
    });

    it("returns PERMISSION_DENIED when gallery permission is rejected, and CANCELLED when user cancels", async () => {
      const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
      (ImagePicker.getMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValueOnce({
        granted: false,
      });
      (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValueOnce({
        granted: false,
      });

      const denied = await pickAvatarAsset("gallery", "p-1");
      expect(denied.ok).toBe(false);
      expect(denied.error?.code).toBe("PERMISSION_DENIED");

      (ImagePicker.launchCameraAsync as jest.Mock).mockResolvedValueOnce({
        canceled: true,
        assets: null,
      });
      const cancelled = await pickAvatarAsset("camera", "p-1");
      expect(cancelled.ok).toBe(false);
      expect(cancelled.error?.code).toBe("CANCELLED");

      (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce({
        canceled: true,
        assets: null,
      });
      const cancelledGallery = await pickAvatarAsset("gallery", "p-1");
      expect(cancelledGallery.ok).toBe(false);
      expect(cancelledGallery.error?.code).toBe("CANCELLED");

      warnSpy.mockRestore();
    });

    it("probes image dimensions when width/height are omitted and handles processing failure", async () => {
      const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      const ok = await processAvatarImage({ uri: "file:///mock-cache/no-dims.jpg" });
      expect(ok.ok).toBe(true);

      (ImageManipulator.manipulate as jest.Mock).mockImplementationOnce(() => {
        throw new Error("Manipulator crashed");
      });
      const fail = await processAvatarImage({ uri: "file:///mock-cache/bad.jpg" });
      expect(fail.ok).toBe(false);
      expect(fail.error?.code).toBe("IMAGE_PROCESSING_ERROR");

      const badAsset = await prepareAvatarFromAsset({
        uri: "file:///mock-cache/bad.txt",
        mimeType: "text/plain",
        fileSize: 100,
      });
      expect(badAsset.ok).toBe(false);
      expect(badAsset.error?.code).toBe("INVALID_FILE_TYPE");
      errSpy.mockRestore();
    });
  });
});
