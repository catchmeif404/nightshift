import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const BENCH_ROOT = new URL("..", import.meta.url).pathname;
export const WORK_ROOT = process.env.BENCH_WORK ?? "/tmp/ns-bench";
export const NIGHTSHIFT_CLI = process.env.NIGHTSHIFT_CLI ?? join(homedir(), ".local/share/nightshift/app/dist/src/cli.js");
export const MODEL = "sonnet";
export const PERMISSION_MODE = "auto";
export const MAX_REWORK = 2;
export const MAX_REWORK_V2 = 1;
export const PRIVATE_ROOT = process.env.BENCH_PRIVATE ?? join(homedir(), ".local/share/catchmeif404/nightshift-bench/v2");
export const WORK_ROOT_V2 = process.env.BENCH_WORK_V2 ?? "/tmp/ns-bench2";
export const Condition2 = { B0: "B0", B2: "B2", A2: "A2" };
// TK-461 (third comparison): nightshift arms only. The build under test is this repository's own (reviewHandoff exists only there).
export const Condition3 = { A2: "A2", A3: "A3", A4: "A4" };
export const WORK_ROOT_V3 = process.env.BENCH_WORK_V3 ?? "/tmp/ns-bench3";
export const RESULTS_V3 = process.env.BENCH_RESULTS_V3 ?? join(PRIVATE_ROOT, "..", "results-v3");
export const NIGHTSHIFT_CLI_V3 = process.env.NIGHTSHIFT_CLI ?? join(BENCH_ROOT, "..", "dist", "src", "cli.js");
export const Defect = { Build: "build", Missing: "missing", Hidden: "hidden" };
export const ARM3 = { A2: { reviewer: "opus", handoff: false }, A3: { reviewer: "opus", handoff: true }, A4: { reviewer: "sonnet", handoff: false } };
export const MAX_REVIEW_WALL_MS = 15 * 60 * 1000;
export const MAX_WALL_MS = 20 * 60 * 1000;

export const Condition = { On: "ON", Off: "OFF" };
export const Role = { Builder: "builder", Reviewer: "reviewer" };
export const Outcome = { Pass: "pass", Blocked: "blocked", Timeout: "timeout", Error: "error" };

export const ALLOWED_FILES = {
  t1: ["src/csv.js", "test/csv.test.js"],
  t2: ["src/store.js", "test/store.test.js"],
  t3: ["src/items.js", "src/cli.js", "test/items.test.js", "test/cli.test.js"],
};

const PARENT_SESSION_VARS = /^(CLAUDECODE|CLAUDE_CODE_|CODEX_)/;
export function cleanEnv() {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!PARENT_SESSION_VARS.test(k)) env[k] = v;
  return { ...env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8" };
}

// Runs a command; resolves { code, stdout, stderr, timedOut }. Kills the whole process group at timeoutMs.
export function exec(cmd, args, { cwd, env, timeoutMs }) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    const timer = timeoutMs === undefined ? undefined : setTimeout(() => {
      timedOut = true;
      try { process.kill(-child.pid, "SIGKILL"); } catch { /* already gone */ }
    }, timeoutMs);
    child.on("close", (code) => {
      if (timer !== undefined) clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr, timedOut });
    });
    child.on("error", (e) => resolve({ code: -1, stdout, stderr: String(e), timedOut }));
  });
}

export const encodeProjectDir = (path) => path.replace(/[^A-Za-z0-9]/g, "-");

export function sessionFiles(runRootReal) {
  const projects = join(homedir(), ".claude", "projects");
  if (!existsSync(projects)) return [];
  const prefix = encodeProjectDir(runRootReal);
  return readdirSync(projects)
    .filter((d) => d.startsWith(prefix))
    .flatMap((d) => readdirSync(join(projects, d)).filter((f) => f.endsWith(".jsonl")).map((f) => join(projects, d, f)));
}

export function readJsonl(file) {
  return readFileSync(file, "utf8").split("\n").filter((l) => l.trim() !== "").map((l) => {
    try { return JSON.parse(l); } catch { return undefined; }
  }).filter((x) => x !== undefined);
}

// ---- TK-513 (fourth comparison, public tasks in bench/v4) ----
export const V4_ROOT = join(BENCH_ROOT, "v4");
export const RESULTS_V4 = process.env.BENCH_RESULTS_V4 ?? join(BENCH_ROOT, "results-v4", "raw");
export const WORK_ROOT_V4 = process.env.BENCH_WORK_V4 ?? "/tmp/ns-bench4";
export const HUMAN_TIME_FILE = join(BENCH_ROOT, "config", "human-time.json");
export const Target4 = { C0: "C0", C1: "C1", NOpus: "N-opus", NSonnet: "N-sonnet" };
export const Kind4 = { Run: "run", Review: "review" };
export const Defect4 = { Build: "build", Missing: "missing", Hidden: "hidden", Clean: "clean" };
export const Reviewer4 = { Opus: "opus", Sonnet: "sonnet" };
export const TASKS_V4 = ["p1", "p2", "p3", "p4", "p5", "p6"];
export const INTERACTIVE_MODEL_V4 = "sonnet";
// interactive: a person is present; the prompt file is the task's request.md (C0) or ticket.md (C1). nightshift: nobody is present.
// `ticket`: the target is given the written ticket, so the time it took to write is added to its human time.
export const TARGET4 = {
  [Target4.C0]: { interactive: true, promptFile: "request.md", ticket: false, reviewer: undefined },
  [Target4.C1]: { interactive: true, promptFile: "ticket.md", ticket: true, reviewer: undefined },
  [Target4.NOpus]: { interactive: false, promptFile: "ticket.md", ticket: true, reviewer: Reviewer4.Opus },
  [Target4.NSonnet]: { interactive: false, promptFile: "ticket.md", ticket: true, reviewer: Reviewer4.Sonnet },
};

// Human time of a run (formula in PREREGISTRATION-v4.md): the whole elapsed time for an interactive target (a person is
// attached from the request to "done"), 0 for nightshift, plus ticketWritingSeconds for a target that is given the written ticket
// (C1 and both nightshift targets, the same value). `interventionSeconds` is part of the elapsed time, reported apart, never added.
export function humanTime({ target, wallSeconds, interventions, ticketWritingSeconds, interventionSecondsEach }) {
  const t = TARGET4[target];
  const attendedElapsed = t.interactive ? wallSeconds : 0;
  const ticketWriting = t.ticket ? ticketWritingSeconds : 0;
  return {
    attended_s: attendedElapsed + ticketWriting,
    attended_elapsed_s: attendedElapsed,
    intervention_s: t.interactive ? interventions * interventionSecondsEach : 0,
    ticket_writing_s: ticketWriting,
  };
}

// Reads config/human-time.json; throws (never guesses) when a value the run needs is missing.
export function loadHumanTime(task, file = HUMAN_TIME_FILE) {
  const cfg = JSON.parse(readFileSync(file, "utf8"));
  const ticketWritingSeconds = cfg.ticketWritingSeconds?.[task];
  if (!Number.isFinite(ticketWritingSeconds)) throw new Error(`${file}: ticketWritingSeconds.${task} is not set`);
  if (!Number.isFinite(cfg.interventionSecondsEach)) throw new Error(`${file}: interventionSecondsEach is not set`);
  return { ticketWritingSeconds, interventionSecondsEach: cfg.interventionSecondsEach };
}

// Usage-limit messages of Claude Code (a port of src/limits.ts, so the bench needs no build), for example
//   "You've hit your 5-hour limit · resets 3:30pm (Asia/Seoul)", "... weekly limit · resets Nov 18, 9am (Asia/Seoul)",
//   "... usage limit ... try again in 2 hours 13 minutes".
// Returns { limited, untilMs, message }; untilMs is when to run again (reset time plus a 2 minute margin; `fallbackMinutes` after
// `now` when the text names no time), 0 when not limited.
const LIMIT_HIT = /hit your [\w -]*limit|usage limit|rate limit reached|quota (?:exceeded|reached)/i;
const RESETS_AT = /resets\s+(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b(?:\s*\(([A-Za-z_]+\/[A-Za-z_/+-]+)\))?/i;
const TRY_IN = /try again in\s+(?:(\d+)\s*h(?:ours?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?)?)?)?/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MINUTE_MS = 60_000;
const LIMIT_MARGIN_MS = 2 * MINUTE_MS;

function zoneOffset(at, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(at));
  const get = (type) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - Math.floor(at / 1000) * 1000;
}
const validZone = (zone) => { try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); return true; } catch { return false; } };

function nextWallTime(now, timeZone, hour, minute, month, day) {
  const local = new Date(now + zoneOffset(now, timeZone));
  const today = { year: local.getUTCFullYear(), month: local.getUTCMonth(), day: local.getUTCDate() };
  const year = month >= 0 && month < today.month - 6 ? today.year + 1 : today.year;
  const base = month >= 0 ? { year, month, day } : today;
  let candidate = Date.UTC(base.year, base.month, base.day, hour, minute);
  candidate -= zoneOffset(candidate, timeZone);
  if (month < 0) while (candidate <= now) candidate += 24 * 60 * MINUTE_MS;
  return candidate;
}

export function detectUsageLimit(text, now, fallbackMinutes = 30) {
  const line = String(text).split("\n").find((l) => LIMIT_HIT.test(l));
  if (line === undefined) return { limited: false, untilMs: 0, message: "" };
  const message = line.trim().slice(0, 300);
  const resets = RESETS_AT.exec(line);
  if (resets) {
    let hour = Number(resets[3]) % 12;
    if ((resets[5] ?? "").toLowerCase() === "pm") hour += 12;
    const zone = resets[6] && validZone(resets[6]) ? resets[6] : Intl.DateTimeFormat().resolvedOptions().timeZone;
    const month = resets[1] ? MONTHS.indexOf(resets[1].toLowerCase().slice(0, 3)) : -1;
    return { limited: true, untilMs: nextWallTime(now, zone, hour, Number(resets[4] ?? "0"), month, resets[2] ? Number(resets[2]) : 0) + LIMIT_MARGIN_MS, message };
  }
  const tryIn = TRY_IN.exec(line);
  if (tryIn && (tryIn[1] || tryIn[2])) return { limited: true, untilMs: now + (Number(tryIn[1] ?? "0") * 60 + Number(tryIn[2] ?? "0")) * MINUTE_MS + LIMIT_MARGIN_MS, message };
  return { limited: true, untilMs: now + fallbackMinutes * MINUTE_MS, message };
}
