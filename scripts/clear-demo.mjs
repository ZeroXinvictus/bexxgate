import fs from "fs";
import path from "path";

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), "data");
const file = path.join(dataDir, "bexxgate.json");

if (!fs.existsSync(file)) {
  console.error(`No state file at ${file}.`);
  process.exit(1);
}

const state = JSON.parse(fs.readFileSync(file, "utf8"));
const before = (state.logs || []).length;
state.logs = (state.logs || []).filter((l) => !l.demo);
const tmp = file + ".clear.tmp";
fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
fs.renameSync(tmp, file);
console.log(`Removed ${before - state.logs.length} sample rows. ${state.logs.length} rows remain.`);
