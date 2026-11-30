import { promises as fsp } from "fs";
import path from "path";
import crypto from "crypto";

export async function atomicWriteFile(file: string, data: string): Promise<void> {
  const dir = path.dirname(file);
  await fsp.mkdir(dir, { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  await fsp.writeFile(tmp, data, "utf8");
  await fsp.rename(tmp, file);
}

export async function atomicReadJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const raw = await fsp.readFile(file, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function withFileLock<T>(
  lockFile: string,
  fn: () => Promise<T>
): Promise<T> {
  await fsp.mkdir(path.dirname(lockFile), { recursive: true });
  const deadline = Date.now() + 10000;
  for (;;) {
    try {
      const fh = await fsp.open(lockFile, "wx");
      await fh.close();
      try {
        return await fn();
      } finally {
        await fsp.unlink(lockFile).catch(() => {});
      }
    } catch (err: any) {
      if (err?.code !== "EEXIST") throw err;
      if (Date.now() > deadline) throw new Error("state lock timeout");
      await new Promise((r) => setTimeout(r, 25));
    }
  }
}
