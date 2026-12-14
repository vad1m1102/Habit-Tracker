import { clearProfileLogs, getProfileLogs, logProfileEvent, subscribeProfileLogs } from "../logger";

describe("profile logger", () => {
  const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__;

  beforeEach(() => {
    clearProfileLogs();
    jest.restoreAllMocks();
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
  });

  afterAll(() => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
  });

  it("records dual logs with timestamp, level, event, profileId and notifies subscribers", () => {
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    const listener = jest.fn();
    const unsubscribe = subscribeProfileLogs(listener);

    const entry = logProfileEvent("INFO", "PROFILE_CREATED", { profileId: "uuid-42" });

    expect(entry.level).toBe("INFO");
    expect(entry.event).toBe("PROFILE_CREATED");
    expect(entry.profileId).toBe("uuid-42");
    expect(getProfileLogs()).toHaveLength(1);
    expect(listener).toHaveBeenCalledWith(entry);
    expect(infoSpy).toHaveBeenCalledWith(expect.stringContaining("PROFILE_CREATED profileId=uuid-42"));

    unsubscribe();
  });

  it("suppresses console output below WARNING in release builds (__DEV__ = false)", () => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    const infoSpy = jest.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
    const errSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    logProfileEvent("INFO", "PROFILE_CREATED");
    expect(infoSpy).not.toHaveBeenCalled();

    logProfileEvent("WARNING", "PROFILE_STORAGE_CORRUPTED_JSON");
    expect(warnSpy).toHaveBeenCalledTimes(1);

    logProfileEvent("ERROR", "PROFILE_STORAGE_WRITE_FAILED", { errorCode: "STORAGE_ERROR" });
    expect(errSpy).toHaveBeenCalledTimes(1);
  });
});
