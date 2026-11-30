import crypto from "crypto";
import { getConfig } from "./config";

const ALG = "aes-256-gcm";

function deriveKey(secret: string, salt: string): Buffer {
  return crypto.scryptSync(secret, salt, 32);
}

export function encryptSecret(plain: string, secret?: string): string {
  const s = secret || getConfig().encryptionSecret;
  const salt = crypto.randomBytes(12).toString("hex");
  const key = deriveKey(s, salt);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALG, key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:${salt}:${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
}

export function decryptSecret(encoded: string, secret?: string): string {
  if (!encoded.startsWith("enc:")) return encoded;
  const parts = encoded.split(":");
  const [, salt, ivHex, tagHex, dataHex] = parts;
  const s = secret || getConfig().encryptionSecret;
  const key = deriveKey(s, salt);
  const decipher = crypto.createDecipheriv(ALG, key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return decipher.update(Buffer.from(dataHex, "hex"), "utf8") + decipher.final("utf8");
}

export function maskKey(raw: string): string {
  if (raw.length <= 8) return "****";
  return raw.slice(0, 4) + "..." + raw.slice(-4);
}
