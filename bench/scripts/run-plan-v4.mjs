// Runs the plan of the fourth comparison sequentially and resumably (TK-513).
//   node run-plan-v4.mjs [--seed 513] [--tasks p1,p2,...] [--max N] [--dry-run]
// --dry-run only prints the order of the cells (no folder, no process, no model) and the counts.
// A cell whose results-v4/raw/<id>/run.json exists and is not a usage-limit stop is skipped, so the plan can be started again after
// any stop. When a run was stopped by the usage limit, its result folder is kept as <id>-limit<k> (it stays in the data), the plan
// waits until the reset time the message names (or BENCH_LIMIT_WAIT_MIN, default 30, when it names none) and runs the SAME cell again.
// A reset further away than BENCH_LIMIT_MAX_WAIT_H (default 12) ends the plan; start it again later.
import { existsSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { Kind4, RESULTS_V4, TASKS_V4, cleanEnv, detectUsageLimit } from "./common.mjs";
import { DEFAULT_SEED_V4, argsFor, schedule } from "./schedule-v4.mjs";

const HOUR_MS = 3_600_000;
const MAX_LIMIT_RETRIES = 6;
const flag = (name) => process.argv.includes(`--${name}`);
const option = (name) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? undefined : process.argv[i + 1]; };

const seed = Number(option("seed") ?? DEFAULT_SEED_V4);
const tasks = option("tasks")?.split(",") ?? TASKS_V4;
const maxRuns = option("max") === undefined ? Infinity : Number(option("max"));
const cells = schedule(seed, tasks);

if (flag("dry-run")) {
  for (const c of cells) console.log(`${c.id} ${argsFor(c).join(" ")}`);
  console.log(`${cells.filter((c) => c.kind === Kind4.Run).length} task runs, ${cells.filter((c) => c.kind === Kind4.Review).length} reviews, seed ${seed}`);
  process.exit(0);
}

const limitWaitMin = Number(process.env.BENCH_LIMIT_WAIT_MIN ?? 30);
const maxWaitMs = Number(process.env.BENCH_LIMIT_MAX_WAIT_H ?? 12) * HOUR_MS;
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const recordFile = (id) => join(RESULTS_V4, id, "run.json");
const readRecord = (id) => (existsSync(recordFile(id)) ? JSON.parse(readFileSync(recordFile(id), "utf8")) : { outcome: "no_record" });

// The stopped run stays in the data under the next free name <id>-limit<k>.
function keepStopped(id) {
  let k = 1;
  while (existsSync(join(RESULTS_V4, `${id}-limit${k}`))) k++;
  renameSync(join(RESULTS_V4, id), join(RESULTS_V4, `${id}-limit${k}`));
}

async function runCell(cell) {
  // wait for the child's EXIT, not for its pipes: a detached grandchild (nightshift daemon) may keep a pipe open for a long time
  const out = [];
  const child = spawn("node", [new URL("./run-v4.mjs", import.meta.url).pathname, ...argsFor(cell)], { env: cleanEnv(), stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (d) => out.push(String(d)));
  child.stderr.on("data", (d) => out.push(String(d)));
  const code = await new Promise((res) => child.on("exit", (c) => res(c ?? -1)));
  console.log(new Date().toISOString(), "end", cell.id, out.join("").trim().split("\n").pop(), code === 0 ? "" : `exit ${code}`);
}

let started = 0;
for (const cell of cells) {
  if (existsSync(recordFile(cell.id)) && readRecord(cell.id).usage_limit !== true) continue;
  if (started >= maxRuns) break;
  started++;
  for (let attempt = 1; ; attempt++) {
    if (existsSync(recordFile(cell.id)) && readRecord(cell.id).usage_limit === true) keepStopped(cell.id);
    console.log(new Date().toISOString(), "start", cell.id, argsFor(cell).join(" "));
    await runCell(cell);
    const rec = readRecord(cell.id);
    if (rec.usage_limit !== true) break;
    const limit = detectUsageLimit(rec.limit_message ?? "", Date.now(), limitWaitMin);
    const waitMs = Math.max(0, (limit.untilMs === 0 ? Date.now() + limitWaitMin * 60000 : limit.untilMs) - Date.now());
    if (attempt >= MAX_LIMIT_RETRIES || waitMs > maxWaitMs) {
      console.log(new Date().toISOString(), `usage limit on ${cell.id}: not waiting (${Math.round(waitMs / 60000)} min, attempt ${attempt}); start the plan again after the reset`);
      process.exit(3);
    }
    console.log(new Date().toISOString(), `usage limit on ${cell.id}: waiting ${Math.round(waitMs / 60000)} min (${limit.message || "no message"}), then the same cell again`);
    await sleep(waitMs);
  }
}
console.log("plan pass done");
