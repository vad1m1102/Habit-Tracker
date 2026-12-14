const path = require("node:path");

const expoPkgDir = path.dirname(require.resolve("expo/package.json"));
const expoModulesCoreDir = path.dirname(
  require.resolve("expo-modules-core/package.json", {
    paths: [process.cwd(), expoPkgDir],
  })
);

module.exports = {
  preset: "jest-expo",
  testTimeout: 30000,
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testMatch: ["**/__tests__/**/*.test.(ts|tsx)"],
  testPathIgnorePatterns: ["/node_modules/", "/app-example/", "/dist/"],
  moduleNameMapper: {
    "^expo-modules-core$": expoModulesCoreDir,
    "^expo-modules-core/(.*)$": `${expoModulesCoreDir}/$1`,
  },
  collectCoverageFrom: [
    "src/modules/profile/**/*.{ts,tsx}",
    "!src/modules/profile/**/__tests__/**",
    "!src/modules/profile/index.ts",
    "!src/modules/profile/types.ts",
  ],
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg)",
  ],
};
