// Exploratory comparison. Never write to the official v4 plan, results, or production board.
// Run once from the repository root after npm run build. Each cell consumes Claude Code usage.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const bench = fileURLToPath(new URL("../", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "ns-check-"));
console.log(root);
const scripts = join(root, "scripts");
mkdirSync(join(root, "config"));
cpSync(join(bench, "config/prices.json"), join(root, "config/prices.json"));
cpSync(join(bench, "scripts"), scripts, { recursive: true });
cpSync(join(bench, "v4"), join(root, "v4"), { recursive: true });

// Inject the extra project rules in a disposable copy after init, before adding the ticket.
// Fail closed if the harness changes, so that a missing treatment can't look like a tie.
const run = join(scripts, "run-v4.mjs");
const hook = "    const { title, body } = splitTicket";
const original = readFileSync(run, "utf8");
if (original.split(hook).length !== 2) throw Error("Unexpected v4 harness");
const extra = readFileSync(join(bench, "pilot/review.md"), "utf8");
const configure = `    if (env.ADD_REVIEW === "yes") {
      const file = join(q, "nightshift.rules.md");
      writeFileSync(file, readFileSync(file, "utf8") + "\\n" + ${JSON.stringify(extra)});
    }
`;
writeFileSync(
  run,
  original.replace(hook, () => configure + hook),
);

const plan = [
  ["p3", "hidden", "A"],
  ["p3", "hidden", "B"],
  ["p4", "clean", "B"],
  ["p4", "clean", "A"],
  ["p4", "hidden", "B"],
  ["p4", "hidden", "A"],
  ["p3", "clean", "A"],
  ["p3", "clean", "B"],
];
writeFileSync(join(root, "plan.json"), JSON.stringify(plan));
for (const [i, [task, variant, arm]] of plan.entries()) {
  const id = "trial" + (i + 1);
  const env = {
    ...process.env,
    NIGHTSHIFT_CLI: resolve(bench, "../dist/src/cli.js"),
    BENCH_WORK_V4: join(root, "work"),
    BENCH_RESULTS_V4: join(root, "out"),
    ADD_REVIEW: arm === "B" ? "yes" : "no",
  };
  console.log(id, task, variant, arm);
  const r = spawnSync(process.execPath, [run, "review", task, variant, "opus", id], { env, stdio: "inherit" });
  if (r.status !== 0) process.exit(1);
  const result = JSON.parse(readFileSync(join(root, "out", id, "run.json"), "utf8"));
  if (!result.first_verdict || result.usage_limit) {
    console.error(result.error || result.outcome);
    process.exit(2);
  }
}
