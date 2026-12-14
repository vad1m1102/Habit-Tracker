jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

// Global virtual in-memory filesystem store for expo-file-system tests
const mockFiles = new Map<string, { size: number; content: string }>();
const mockDirs = new Set<string>(["file:///mock-document", "file:///mock-cache"]);

function mockNormalizeUri(parts: Array<string | { uri: string }>): string {
  return parts
    .map((p) => (typeof p === "string" ? p : p.uri))
    .map((s) => s.replace(/\/+$/, ""))
    .join("/");
}

export const __mockFs = {
  files: mockFiles,
  dirs: mockDirs,
  reset() {
    mockFiles.clear();
    mockDirs.clear();
    mockDirs.add("file:///mock-document");
    mockDirs.add("file:///mock-cache");
  },
};

jest.mock("expo-file-system", () => {
  class MockDirectory {
    uri: string;
    constructor(...uris: Array<string | { uri: string }>) {
      this.uri = mockNormalizeUri(uris);
    }
    get exists(): boolean {
      return mockDirs.has(this.uri);
    }
    create(): void {
      mockDirs.add(this.uri);
    }
    delete(): void {
      mockDirs.delete(this.uri);
    }
  }

  class MockFile {
    uri: string;
    constructor(...uris: Array<string | { uri: string }>) {
      this.uri = mockNormalizeUri(uris);
    }
    get exists(): boolean {
      return mockFiles.has(this.uri);
    }
    get size(): number {
      return mockFiles.get(this.uri)?.size ?? 0;
    }
    async copy(destination: { uri: string }): Promise<void> {
      const existing = mockFiles.get(this.uri) ?? { size: 50_000, content: "mock-jpeg" };
      mockFiles.set(destination.uri, { ...existing });
    }
    delete(): void {
      mockFiles.delete(this.uri);
    }
  }

  return {
    Paths: {
      document: new MockDirectory("file:///mock-document"),
      cache: new MockDirectory("file:///mock-cache"),
    },
    Directory: MockDirectory,
    File: MockFile,
  };
});

type MockManipulatorCtx = {
  crop: jest.Mock<MockManipulatorCtx>;
  resize: jest.Mock<MockManipulatorCtx>;
  renderAsync: jest.Mock;
};

jest.mock("expo-image-manipulator", () => ({
  SaveFormat: {
    JPEG: "jpeg",
    PNG: "png",
    WEBP: "webp",
  },
  ImageManipulator: {
    manipulate: jest.fn((uri: string) => {
      const ctx: MockManipulatorCtx = {
        crop: jest.fn((): MockManipulatorCtx => ctx),
        resize: jest.fn((): MockManipulatorCtx => ctx),
        renderAsync: jest.fn(async () => ({
          width: 1024,
          height: 1024,
          saveAsync: jest.fn(async (opts?: { compress?: number }) => {
            const outUri = `file:///mock-cache/manipulated_${Date.now()}.jpg`;
            const quality = opts?.compress ?? 0.8;
            mockFiles.set(outUri, {
              size: Math.round(120_000 * quality),
              content: `jpeg:${uri}`,
            });
            return { uri: outUri, width: 512, height: 512 };
          }),
        })),
      };
      return ctx;
    }),
  },
}));

jest.mock("expo-image-picker", () => ({
  getCameraPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: "granted",
  })),
  requestCameraPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: "granted",
  })),
  getMediaLibraryPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: "granted",
  })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    status: "granted",
  })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));

jest.mock("@expo/vector-icons", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    Ionicons: ({ name }: { name: string }) => React.createElement(Text, null, name),
  };
});

jest.mock("@react-native-community/datetimepicker", () => {
  const React = require("react");
  const { View } = require("react-native");
  return function MockDateTimePicker() {
    return React.createElement(View, { testID: "mock-datetime-picker" });
  };
});
