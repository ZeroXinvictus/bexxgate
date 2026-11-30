import crypto from "crypto";
import fs from "fs";
import path from "path";

const COST_TABLE = {
  default: { prompt: 0.003, completion: 0.015 },
  mini: { prompt: 0.0004, completion: 0.0016 },
  haiku: { prompt: 0.00025, completion: 0.00125 },
  sonnet: { prompt: 0.003, completion: 0.015 },
  opus: { prompt: 0.015, completion: 0.075 },
  gpt4o: { prompt: 0.0025, completion: 0.01 },
};

function demoCost(model, promptTokens, completionTokens) {
  const m = String(model).toLowerCase();
  const price = m.includes("haiku")
    ? COST_TABLE.haiku
    : m.includes("opus")
    ? COST_TABLE.opus
    : m.includes("sonnet")
    ? COST_TABLE.sonnet
    : m.includes("mini") || m.includes("flash")
    ? COST_TABLE.mini
    : m.includes("4o") || m.includes("4.1")
    ? COST_TABLE.gpt4o
    : COST_TABLE.default;
  return (promptTokens * price.prompt + completionTokens * price.completion) / 1000;
}

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "data");
const file = path.join(dataDir, "bexxgate.json");
const count = Number(process.env.COUNT || 520);
const days = Number(process.env.DAYS || 7);

if (!fs.existsSync(file)) {
  console.error(`No state file at ${file}. Start the server once so it creates the store, then add a provider and a combo.`);
  process.exit(1);
}

const state = JSON.parse(fs.readFileSync(file, "utf8"));
const providers = (state.providers || []).filter((p) => p.enabled);
const combos = (state.modelMap || []).filter((m) => m.enabled);
const key = (state.apiKeys || []).find((k) => !k.revoked);

if (providers.length === 0 || combos.length === 0) {
  console.error("Seed needs at least one enabled provider and one enabled combo.");
  process.exit(1);
}

let seed = Number(process.env.SEED || 20261129);
function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
function between(min, max) {
  return min + rand() * (max - min);
}
function pick(list) {
  return list[Math.floor(rand() * list.length)];
}

const now = Date.now();
const spanMs = days * 24 * 3600_000;
const generated = [];

for (let i = 0; i < count; i++) {
  const offset = Math.pow(rand(), 0.82) * spanMs;
  const ts = Math.round(now - offset);
  const hour = new Date(ts).getHours();
  if (hour < 7 && rand() < 0.72) {
    i -= 1;
    continue;
  }

  const combo = pick(combos);
  const lane = combo.providers?.[0];
  const provider = providers.find((p) => p.id === lane?.providerId) || pick(providers);
  const upstreamModel = lane?.modelIds?.[0] || provider.modelIds?.[0] || combo.virtualModel;
  const promptTokens = Math.round(between(90, 1400));
  const completionTokens = Math.round(between(25, 780));
  const roll = rand();
  const status = roll > 0.972 ? (roll > 0.99 ? 500 : 429) : 200;
  const latencyMs = Math.round(between(240, 1900) + (status === 200 ? 0 : between(60, 900)));
  const stream = rand() < 0.46;
  const fallbacks = status === 200 && rand() < 0.06 ? 1 : 0;

  generated.push({
    id: crypto.randomUUID(),
    ts,
    model: upstreamModel,
    virtualModel: combo.virtualModel,
    providerId: status === 200 ? provider.id : "",
    providerName: status === 200 ? provider.name : "none",
    promptTokens: status === 200 ? promptTokens : 0,
    completionTokens: status === 200 ? completionTokens : 0,
    latencyMs,
    status,
    error: status === 200 ? undefined : status === 429 ? "Provider answered 429 on every lane" : "Provider answered 500 on every lane",
    costUsd: status === 200 ? demoCost(upstreamModel, promptTokens, completionTokens) : 0,
    stream,
    fallbacks,
    clientIp: `203.0.113.${Math.round(between(2, 240))}`,
    apiKeyId: key?.id,
    clientKey: key?.key,
    demo: true,
  });
}

state.logs = (state.logs || []).filter((l) => !l.demo).concat(generated);
const tmp = file + ".seed.tmp";
fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
fs.renameSync(tmp, file);

const totals = generated.reduce(
  (acc, l) => {
    acc.tokens += l.promptTokens + l.completionTokens;
    acc.cost += l.costUsd;
    if (l.status >= 400) acc.errors += 1;
    return acc;
  },
  { tokens: 0, cost: 0, errors: 0 }
);

console.log(`Seeded ${generated.length} sample rows over ${days} days into ${file}`);
console.log(`Rows are marked demo: true and are excluded the next time you run this script.`);
console.log(`tokens=${totals.tokens} errors=${totals.errors} estCost=$${totals.cost.toFixed(4)}`);
console.log(`To clear them, delete the data file or run: node scripts/clear-demo.mjs`);
