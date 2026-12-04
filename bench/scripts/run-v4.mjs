// One cell of the fourth comparison (TK-513), on the public tasks in bench/v4.
//   node run-v4.mjs run    <task> <C0|C1|N-opus|N-sonnet> <id>      a task run on a scratch copy of bench/v4/fixture, graded
//   node run-v4.mjs review <task> <build|missing|hidden|clean> <opus|sonnet> <id>
//        a planted change (bench/v4/planted/<task>/<defect>.patch) goes to the reviewer; plant-builder.mjs stands in for the developer
// C0, C1: an interactive claude (interactive.mjs) given request.md / ticket.md, a person present. N-opus, N-sonnet: nightshift
// (run-v3.mjs's setup: this repository's build, builder sonnet, maxRework 1) given ticket.md, reviewer opus / sonnet, nobody present.
// Writes $BENCH_RESULTS_V4/<id>/run.json (default bench/results-v4/raw). It runs a model: only the plan (run-plan-v4.mjs) should call it.
// The grader (bench/v4/grader/<task>.test.js) runs on the finished repository only after the run; it is never copied into it.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  Defect4, INTERACTIVE_MODEL_V4, Kind4, MAX_REVIEW_WALL_MS, MAX_WALL_MS, NIGHTSHIFT_CLI_V3, RESULTS_V4, TARGET4, TASKS_V4, Target4, V4_ROOT, WORK_ROOT_V4,
  Reviewer4, cleanEnv, detectUsageLimit, exec, humanTime, loadHumanTime,
} from "./common.mjs";
import { collectAt, stagesOf } from "./stages.mjs";
import { dollarCost, weightedCost } from "./cost.mjs";
import { runInteractive, Outcome as InteractiveOutcome } from "./interactive.mjs";

const usage = "usage: run-v4.mjs run <task> <C0|C1|N-opus|N-sonnet> <id> | review <task> <build|missing|hidden|clean> <opus|sonnet> <id>";
const GRADER_TIMEOUT_MS = 300_000;

// Splits ticket.md ("title: ...\n---\nbody") into the title and the text nightshift gets as the ticket body.
export function splitTicket(text) {
  const title = /^title:\s*(.+)$/m.exec(text)?.[1].trim() ?? text.split("\n")[0].replace(/^#+\s*/, "");
  const body = text.replace(/^title:.*\n---\n/, "");
  return { title, body };
}

// The core and detail counts from the TAP output of a grader run (test names start with C<n> or D<n>).
export function parseGrade(tap) {
  const tests = [...tap.matchAll(/^(not )?ok \d+ - (.+?)(?: #.*)?$/gm)].map((m) => ({ id: m[2].split(" ")[0], ok: m[1] === undefined }));
  const part = (re) => { const g = tests.filter((t) => re.test(t.id)); return { pass: g.filter((t) => t.ok).length, total: g.length }; };
  return { core: part(/^C\d+$/), detail: part(/^D\d+$/) };
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

async function main() {
  const [kind, ...rest] = process.argv.slice(2);
  const isReview = kind === Kind4.Review;
  const [taskId, defect, who, anonId] = isReview ? rest : [rest[0], undefined, rest[1], rest[2]];
  const valid = (kind === Kind4.Run || isReview) && TASKS_V4.includes(taskId) && anonId !== undefined
    && (isReview ? Object.values(Defect4).includes(defect) && Object.values(Reviewer4).includes(who) : Object.values(Target4).includes(who));
  if (!valid) { console.error(usage); process.exit(2); }

  const env = cleanEnv();
  const target = isReview ? undefined : TARGET4[who];
  const human = isReview ? undefined : loadHumanTime(taskId); // throws when the owner has not set the values: nothing is guessed
  const taskDir = join(V4_ROOT, "tasks", taskId);
  const runRoot = join(WORK_ROOT_V4, anonId);
  const outDir = join(RESULTS_V4, anonId);
  rmSync(runRoot, { recursive: true, force: true });
  mkdirSync(runRoot, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const repo = join(runRoot, "repo");
  const q = join(runRoot, "q");
  const git = (...a) => exec("git", a, { cwd: repo, env, timeoutMs: 60000 });
  const maxWall = isReview ? MAX_REVIEW_WALL_MS : MAX_WALL_MS;
  const record = isReview
    ? { anon_id: anonId, kind, task: taskId, defect, reviewer_model: who, target: null, max_wall_s: maxWall / 1000 }
    : { anon_id: anonId, kind, task: taskId, target: who, reviewer_model: target.reviewer ?? null, max_wall_s: maxWall / 1000 };
  const t0 = Date.now();
  record.started_at = new Date(t0).toISOString();

  async function makeRepo() {
    cpSync(join(V4_ROOT, "fixture"), repo, { recursive: true });
    for (const cmd of [["init", "-q", "-b", "main"], ["config", "user.name", "bench"], ["config", "user.email", "bench@example.invalid"], ["add", "-A"], ["commit", "-q", "-m", "fixture"]]) {
      const r = await git(...cmd);
      if (r.code !== 0) throw new Error(`git ${cmd[0]}: ${r.stderr}`);
    }
    record.base_commit = (await git("rev-parse", "HEAD")).stdout.trim();
  }

  function findLog(dir) {
    for (const f of readdirSync(dir, { recursive: true })) if (String(f).endsWith("nightshift.log")) return join(dir, String(f));
    return "";
  }

  async function runInteractiveTarget() {
    const rec = await runInteractive({ cwd: repo, promptFile: join(taskDir, target.promptFile), out: outDir, model: INTERACTIVE_MODEL_V4, baseRef: record.base_commit, maxMin: MAX_WALL_MS / 60000 });
    Object.assign(record, { outcome: rec.outcome, interventions: rec.interventions, unanswered_question: rec.unanswered_question ?? false, stops: rec.stops, wall_s: rec.wall_s ?? null, error: rec.error ?? null, screen_tail: rec.screen_tail ?? null });
    if (rec.outcome === InteractiveOutcome.UsageLimit) { record.usage_limit = true; record.limit_message = rec.screen_tail ?? ""; }
    // snapshot whatever is in the tree so the grader sees one state (the person did not have to commit)
    await git("add", "-A");
    await git("commit", "-q", "-m", "bench snapshot", "--allow-empty");
  }

  async function runNightshift() {
    mkdirSync(q);
    const cli = (...a) => exec("node", [NIGHTSHIFT_CLI_V3, ...a, "--root", q], { cwd: q, env, timeoutMs: 60000 });
    const init = await exec("node", [NIGHTSHIFT_CLI_V3, "init", "--repo-path", repo], { cwd: q, env, timeoutMs: 60000 });
    if (init.code !== 0) throw new Error(`init: ${init.stderr}`);
    const cfgPath = join(q, "nightshift.json");
    const cfg = JSON.parse(readFileSync(cfgPath, "utf8"));
    Object.assign(cfg.builder, isReview ? { type: "command", command: new URL("./plant-builder.mjs", import.meta.url).pathname, model: "planted" } : { model: "sonnet" });
    Object.assign(cfg.reviewer, { model: isReview ? who : target.reviewer });
    Object.assign(cfg, { maxRework: 1, maxSlots: 1, maxStageTries: 1 });
    writeFileSync(cfgPath, `${JSON.stringify(cfg, null, 2)}\n`);
    const { title, body } = splitTicket(readFileSync(join(taskDir, "ticket.md"), "utf8"));
    const add = await cli("add", title, "--project", "repo", "--body", body);
    if (add.code !== 0) throw new Error(`add: ${add.stderr}`);
    const runEnv = isReview ? { ...env, PLANT_PATCH: join(V4_ROOT, "planted", taskId, `${defect}.patch`) } : env;
    await exec("node", [NIGHTSHIFT_CLI_V3, "run", "--root", q], { cwd: q, env: runEnv, timeoutMs: 60000 });
    const ticketFile = join(q, ".tickets", "T-1.md");
    let status = "ready";
    while (Date.now() - t0 < maxWall) {
      await new Promise((r) => setTimeout(r, 3000));
      status = /^status: (\w+)/m.exec(readFileSync(ticketFile, "utf8"))?.[1] ?? status;
      if (["review", "blocked", "done"].includes(status)) break;
    }
    record.status = status;
    record.outcome = status === "review" || status === "done" ? "finished" : status === "blocked" ? "blocked" : "timeout";
    if (record.outcome === "timeout") await exec("/bin/sh", ["-c", `pkill -f -- "${runRoot}" || true`], { env });
    const log = findLog(q);
    const logText = log === "" ? "" : readFileSync(log, "utf8");
    record.verdicts = [...logText.matchAll(/verdict r(\d+): (\w+)/g)].map((m) => ({ round: Number(m[1]), verdict: m[2] }));
    record.interventions = [];
    record.error = null;
    // The account's usage limit stopped the run (nightshift logs "usage limit ... until ..."): not the model's or nightshift's result.
    const limit = detectUsageLimit(logText.split("\n").filter((l) => /usage limit/.test(l)).join("\n"), Date.now());
    if (limit.limited) { record.usage_limit = true; record.limit_message = limit.message; record.error = "usage limit"; if (record.outcome === "timeout") record.outcome = "usage_limit"; }
    await git("checkout", "-q", "-B", "result", "nightshift/t-1").catch(() => undefined);
  }

  try {
    await makeRepo();
    if (!isReview && target.interactive) await runInteractiveTarget(); else await runNightshift();
  } catch (e) {
    record.outcome = "error";
    record.error = String(e.message ?? e).slice(0, 400);
  }
  record.total_s = (Date.now() - t0) / 1000;
  const sessions = existsSync(runRoot) ? collectAt(runRoot) : [];
  const sum = (k) => (sessions.length === 0 || sessions.some((s) => s[k] === null) ? null : sessions.reduce((s, x) => s + x[k], 0));
  record.tokens = { input: sum("input"), output: sum("output"), cache_read: sum("cache_read"), cache_write: sum("cache_write") };
  record.weighted_cost = weightedCost(record.tokens);
  record.dollars = dollarCost(sessions.flatMap((s) => s.rows));
  record.sessions = sessions.length;
  record.models = [...new Set(sessions.flatMap((s) => s.models))].sort();
  record.stages = stagesOf(sessions);
  for (const role of ["builder", "reviewer"]) record.stages[role].dollars = dollarCost(sessions.filter((s) => s.role === role).flatMap((s) => s.rows));

  if (isReview) {
    // Returned = the first review's verdict is anything but PASS. A pass with extra commits on the branch = the reviewer fixed it itself.
    const first = record.verdicts?.find((v) => v.round === 1)?.verdict ?? null;
    const commits = Number((await git("rev-list", "--count", "main..nightshift/t-1")).stdout.trim());
    record.first_verdict = first;
    record.reviewer_commits = Number.isFinite(commits) ? Math.max(0, commits - 1) : null;
    record.decision = record.outcome === "error" || record.outcome === "timeout" || record.outcome === "usage_limit" ? record.outcome
      : first === null ? "no_verdict" : first !== "PASS" ? "returned" : record.reviewer_commits > 0 ? "fixed_and_passed" : "passed";
  } else {
    const builds = new Set(sessions.filter((s) => s.role === "builder").map((s) => s.round)).size;
    record.rework_rounds = target.interactive || sessions.length === 0 ? null : Math.max(0, builds - 1);
    Object.assign(record, humanTime({ target: who, wallSeconds: record.wall_s ?? record.total_s, interventions: record.interventions?.length ?? 0, ...human }));
    const g = await exec(process.execPath, ["--test", "--test-reporter=tap", join(V4_ROOT, "grader", `${taskId}.test.js`)], { cwd: repo, env, timeoutMs: GRADER_TIMEOUT_MS });
    const grade = parseGrade(g.stdout);
    if (grade.core.total + grade.detail.total === 0) { record.grade = null; record.grade_error = (g.stdout + g.stderr).slice(-300); } else record.grade = grade;
  }
  writeFileSync(join(outDir, "run.json"), `${JSON.stringify(record, null, 2)}\n`);
  console.log(JSON.stringify({ anonId, kind, outcome: record.outcome, total_s: record.total_s, dollars: record.dollars, decision: record.decision ?? null, grade: record.grade ?? null }));
}
