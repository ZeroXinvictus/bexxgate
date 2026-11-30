import crypto from "crypto";
import { PlaygroundMessage, PlaygroundSession } from "../types";

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function defaultParams(body: any): PlaygroundSession["params"] {
  return {
    temperature: clampNumber(body?.temperature, 0, 2, 0.7),
    topP: clampNumber(body?.topP, 0, 1, 1),
    maxTokens: Math.round(clampNumber(body?.maxTokens, 1, 128000, 1024)),
    stop: Array.isArray(body?.stop)
      ? body.stop.filter((s: unknown) => typeof s === "string" && s).slice(0, 4)
      : [],
    seed: Number.isInteger(body?.seed) ? Number(body.seed) : undefined,
    stream: body?.stream === undefined ? false : Boolean(body.stream),
  };
}

export function normalizeMessage(value: any, index: number): PlaygroundMessage | null {
  if (!value || typeof value !== "object") return null;
  const role = ["system", "user", "assistant", "tool"].includes(value.role) ? value.role : null;
  if (!role) return null;
  const content = typeof value.content === "string" ? value.content.slice(0, 64000) : "";
  return {
    id: typeof value.id === "string" && value.id ? value.id : `${Date.now()}-${index}-${crypto.randomBytes(3).toString("hex")}`,
    role,
    content,
    images: Array.isArray(value.images)
      ? value.images.filter((i: unknown) => typeof i === "string").slice(0, 8)
      : undefined,
    toolCallId: typeof value.toolCallId === "string" ? value.toolCallId : undefined,
    createdAt: typeof value.createdAt === "number" ? value.createdAt : Date.now(),
    meta: value.meta && typeof value.meta === "object" ? value.meta : undefined,
  };
}
