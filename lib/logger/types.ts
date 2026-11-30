export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogSource =
  | "gateway"
  | "router"
  | "provider"
  | "proxy"
  | "auth"
  | "backup"
  | "system";

export interface LogRecord {
  ts: number;
  level: LogLevel;
  source: LogSource;
  message: string;
  fields?: Record<string, unknown>;
  id?: string;
}

export interface Logger {
  debug(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  error(message: string, fields?: Record<string, unknown>): void;
  child(source: LogSource): Logger;
}

export interface ConsoleSettings {
  minLevel: LogLevel;
  retentionHours: number;
  bufferLines: number;
  filePath: string;
}

export const LOG_LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export const LOG_LEVELS: LogLevel[] = ["debug", "info", "warn", "error"];

export function compareLevel(a: LogLevel, b: LogLevel): number {
  return LOG_LEVEL_RANK[a] - LOG_LEVEL_RANK[b];
}

export function levelAtLeast(level: LogLevel, min: LogLevel): boolean {
  return LOG_LEVEL_RANK[level] >= LOG_LEVEL_RANK[min];
}
