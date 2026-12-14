import { PROFILE_CONFIG } from "./config";

export type LogLevel = "INFO" | "WARNING" | "ERROR";

export type ProfileLogEntry = {
  timestamp: string;
  level: LogLevel;
  event: string;
  profileId?: string;
  errorCode?: string;
};

type LogListener = (entry: ProfileLogEntry) => void;

const LOG_PRIORITY: Record<LogLevel, number> = {
  INFO: 0,
  WARNING: 1,
  ERROR: 2,
};

const entries: ProfileLogEntry[] = [];
const listeners = new Set<LogListener>();

function isDevEnvironment(): boolean {
  return typeof __DEV__ !== "undefined" ? __DEV__ : process.env.NODE_ENV !== "production";
}

function formatLogLine(entry: ProfileLogEntry): string {
  const parts = [`[${entry.timestamp}]`, `[${entry.level}]`, entry.event];
  if (entry.profileId) {
    parts.push(`profileId=${entry.profileId}`);
  }
  if (entry.errorCode) {
    parts.push(`code=${entry.errorCode}`);
  }
  return parts.join(" ");
}

/**
 * Dual logger for the Profile module:
 * 1) Writes structured diagnostic records (strictly without PII) to the in-memory ring buffer.
 * 2) Outputs to console (levels below WARNING are suppressed in release builds).
 */
export function logProfileEvent(
  level: LogLevel,
  event: string,
  meta?: { profileId?: string | null; errorCode?: string }
): ProfileLogEntry {
  const entry: ProfileLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(meta?.profileId ? { profileId: meta.profileId } : {}),
    ...(meta?.errorCode ? { errorCode: meta.errorCode } : {}),
  };

  entries.push(entry);
  if (entries.length > PROFILE_CONFIG.logger.maxEntries) {
    entries.shift();
  }

  for (const listener of listeners) {
    listener(entry);
  }

  const minConsoleLevel: LogLevel = isDevEnvironment() ? "INFO" : "WARNING";
  if (LOG_PRIORITY[level] >= LOG_PRIORITY[minConsoleLevel]) {
    const line = formatLogLine(entry);
    if (level === "ERROR") {
      console.error(line);
    } else if (level === "WARNING") {
      console.warn(line);
    } else {
      console.info(line);
    }
  }

  return entry;
}

export function getProfileLogs(): ProfileLogEntry[] {
  return [...entries];
}

export function clearProfileLogs(): void {
  entries.length = 0;
}

export function subscribeProfileLogs(listener: LogListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
