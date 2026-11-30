import path from "path";
import fs from "fs";
import crypto from "crypto";
import {
  LogLevel,
  LogSource,
  Logger,
  LogRecord,
  ConsoleSettings,
  levelAtLeast,
} from "./types";
export { LOG_LEVELS, LOG_LEVEL_RANK, levelAtLeast } from "./types";
import { redact, redactString } from "./redact";
import { getConfig } from "../config";

class RingBuffer {
  private items: LogRecord[] = [];
  constructor(private capacity: number) {}

  setCapacity(n: number) {
    this.capacity = Math.max(50, n);
    if (this.items.length > this.capacity) this.items = this.items.slice(-this.capacity);
  }

  push(record: LogRecord) {
    this.items.push(record);
    if (this.items.length > this.capacity) {
      this.items.splice(0, this.items.length - this.capacity);
    }
  }

  slice(): LogRecord[] {
    return [...this.items];
  }

  clear(): void {
    this.items = [];
  }
}

class Emitter<T> {
  private listeners = new Set<(item: T) => void>();
  private backlog: T[] = [];

  subscribe(fn: (item: T) => void): () => void {
    this.listeners.add(fn);
    for (const item of this.backlog) fn(item);
    this.backlog = [];
    return () => {
      this.listeners.delete(fn);
    };
  }

  emit(item: T): void {
    const subs = [...this.listeners];
    if (subs.length === 0) {
      this.backlog.push(item);
      if (this.backlog.length > 200) this.backlog.shift();
      return;
    }
    for (const fn of subs) fn(item);
  }
}

class FileRotator {
  private queue: string[] = [];
  private flushing = false;
  private retentionHours: number;
  private filePath: string;

  constructor(logDir: string, prefix: string, retentionHours: number) {
    this.retentionHours = retentionHours;
    this.filePath = path.join(logDir, `${prefix}.log`);
    try {
      fs.mkdirSync(logDir, { recursive: true });
      this.pruneOld();
    } catch {
      // directory creation is best-effort; logging must never crash the caller
    }
  }

  getPath(): string {
    return this.filePath;
  }

  setRetentionHours(hours: number) {
    this.retentionHours = hours;
  }

  private pruneOld(): void {
    const cutoff = Date.now() - this.retentionHours * 3600_000;
    try {
      const dir = path.dirname(this.filePath);
      const files = fs.readdirSync(dir).filter((f) => f.startsWith("console."));
      for (const f of files) {
        const p = path.join(dir, f);
        const stat = fs.statSync(p);
        if (stat.mtimeMs < cutoff && f.endsWith(".log")) {
          fs.unlinkSync(p);
        }
      }
    } catch {
      // ignore missing directory or permission errors
    }
  }

  append(record: LogRecord): void {
    const line = JSON.stringify(record);
    this.queue.push(line + "\n");
    if (!this.flushing && this.queue.length >= 16) {
      void this.flush();
    }
  }

  async flush(): Promise<void> {
    if (this.flushing) return;
    this.flushing = true;
    const pending = this.queue.splice(0, this.queue.length);
    try {
      if (pending.length) {
        await fs.promises.appendFile(this.filePath, pending.join(""), "utf8");
        this.pruneOld();
      }
    } catch {
      this.queue.unshift(...pending);
    } finally {
      this.flushing = false;
    }
  }
}

class ConsoleLogger {
  private buffer: RingBuffer;
  private emitter = new Emitter<LogRecord>();
  private file: FileRotator;
  private settings: ConsoleSettings;

  constructor() {
    const cfg = getConfig();
    const logDir = path.join(cfg.dataDir, "logs");
    this.file = new FileRotator(logDir, "console", 72);
    this.settings = {
      minLevel: "info",
      retentionHours: 72,
      bufferLines: 500,
      filePath: this.file.getPath(),
    };
    this.buffer = new RingBuffer(this.settings.bufferLines);
  }

  applySettings(settings: Partial<ConsoleSettings>) {
    if (settings.minLevel && settings.minLevel !== this.settings.minLevel) {
      this.settings.minLevel = settings.minLevel;
    }
    if (typeof settings.retentionHours === "number" && settings.retentionHours > 0) {
      this.settings.retentionHours = settings.retentionHours;
      this.file.setRetentionHours(settings.retentionHours);
    }
    if (typeof settings.bufferLines === "number" && settings.bufferLines >= 50) {
      this.settings.bufferLines = settings.bufferLines;
      this.buffer.setCapacity(settings.bufferLines);
    }
    if (settings.filePath && settings.filePath !== this.settings.filePath) {
      this.settings.filePath = settings.filePath;
    }
  }

  getSettings(): ConsoleSettings {
    return { ...this.settings };
  }

  getBuffer(): LogRecord[] {
    return this.buffer.slice();
  }

  clearBuffer(): void {
    this.buffer.clear();
  }

  subscribe(fn: (record: LogRecord) => void): () => void {
    return this.emitter.subscribe(fn);
  }

  async drainToDisk(): Promise<void> {
    await this.file.flush();
  }

  write(
    level: LogLevel,
    source: LogSource,
    message: string,
    fields?: Record<string, unknown>
  ): void {
    if (!levelAtLeast(level, this.settings.minLevel)) return;
    const record: LogRecord = {
      ts: Date.now(),
      level,
      source,
      message,
      fields: redact(fields),
      id: crypto.randomUUID().slice(0, 8),
    };
    this.buffer.push(record);
    this.emitter.emit(record);
    this.file.append(record);
  }

  createLogger(source: LogSource): Logger {
    return {
      debug: (m, f) => this.write("debug", source, m, f),
      info: (m, f) => this.write("info", source, m, f),
      warn: (m, f) => this.write("warn", source, m, f),
      error: (m, f) => this.write("error", source, m, f),
      child: (childSource) => this.createLogger(childSource),
    };
  }
}

let instance: ConsoleLogger | null = null;

export function getLogger(): ConsoleLogger {
  if (!instance) instance = new ConsoleLogger();
  return instance;
}

export function resetLogger(): void {
  instance = null;
}

export function log(
  level: LogLevel,
  source: LogSource,
  message: string,
  fields?: Record<string, unknown>
): void {
  getLogger().write(level, source, redactString(message), fields);
}

export type { LogRecord, ConsoleSettings, LogLevel, LogSource, Logger } from "./types";

export function loggerFor(source: LogSource): Logger {
  return getLogger().createLogger(source);
}

export function subscribeConsole(fn: (record: LogRecord) => void): () => void {
  return getLogger().subscribe(fn);
}

export function getConsoleBuffer(): LogRecord[] {
  return getLogger().getBuffer();
}

export function clearConsoleBuffer(): void {
  getLogger().clearBuffer();
}

export function getConsoleSettings(): ConsoleSettings {
  return getLogger().getSettings();
}

export function setConsoleSettings(settings: Partial<ConsoleSettings>): ConsoleSettings {
  getLogger().applySettings(settings);
  return getLogger().getSettings();
}
