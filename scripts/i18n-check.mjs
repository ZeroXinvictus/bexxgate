import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function findStrings(dir) {
  const out = new Set();
  function walk(d) {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "locales") return;
        walk(p);
      } else if (/\.(ts|tsx)$/.test(entry.name)) {
        const src = fs.readFileSync(p, "utf8");
        const re = /\b(?:translate|t|tr)\s*\(\s*(["'])((?:[a-z0-9_-]+\.)+[a-z0-9_-]+)\1/g;
        let m;
        while ((m = re.exec(src))) out.add(m[2]);
      }
    }
  }
  walk(dir);
  return [...out];
}

const enPath = path.join(root, "lib/i18n/locales/en.json");
const idPath = path.join(root, "lib/i18n/locales/id.json");
const en = JSON.parse(fs.readFileSync(enPath, "utf8"));
const id = JSON.parse(fs.readFileSync(idPath, "utf8"));

function collect(obj, prefix = "") {
  if (typeof obj !== "object" || obj === null) return [];
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "object" && v !== null) out.push(...collect(v, p));
    else out.push(p);
  }
  return out;
}

const enKeys = new Set(collect(en));
const idKeys = new Set(collect(id));
const enMissing = [...idKeys].filter((k) => !enKeys.has(k));
const idMissing = [...enKeys].filter((k) => !idKeys.has(k));

const used = [...new Set([...findStrings(path.join(root, "app")), ...findStrings(path.join(root, "components"))])];
const unused = used.filter((k) => !enKeys.has(k));

let failures = 0;
if (enMissing.length) {
  failures++;
  console.error(`en.json missing keys present in id.json (${enMissing.length}):`);
  for (const k of enMissing) console.error("  " + k);
}
if (idMissing.length) {
  failures++;
  console.error(`id.json missing keys present in en.json (${idMissing.length}):`);
  for (const k of idMissing) console.error("  " + k);
}
if (unused.length) {
  failures++;
  console.error(`Keys used in source but missing from en.json (${unused.length}):`);
  for (const k of unused) console.error("  " + k);
}

if (failures === 0) {
  console.log(`i18n check ok: ${enKeys.size} keys in en.json, ${idKeys.size} in id.json, ${used.length} used.`);
} else {
  console.error(`i18n check failed with ${failures} issue(s).`);
  process.exit(1);
}
