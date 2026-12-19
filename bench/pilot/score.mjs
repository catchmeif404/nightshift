// Score the actual branch, not the verdict. Run after run.mjs: node bench/pilot/score.mjs <printed directory>
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const root = resolve(process.argv[2]);
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const plan = json(join(root, "plan.json"));
const trials = [];
function grade(repo, rev, grader, testsFrom, patch) {
  const dir = mkdtempSync(join(tmpdir(), "ns-score-"));
  try {
    function extract(commit, paths = []) {
      const tar = execFileSync("git", ["archive", commit, ...paths], { cwd: repo });
      execFileSync("tar", ["-xf", "-"], { cwd: dir, input: tar });
    }
    extract(rev);
    if (patch) execFileSync("git", ["apply", patch], { cwd: dir });
    if (testsFrom) {
      rmSync(join(dir, "test"), { recursive: true, force: true });
      extract(testsFrom, ["test"]);
    }
    const run = (...args) => spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8", timeout: 30000 });
    const test = run("--test", "--test-reporter=tap");
    const build = run("scripts/build.mjs");
    const hidden = run("--test", "--test-reporter=tap", grader);
    const cases = [...hidden.stdout.matchAll(/^(not )?ok \d+ - ([CD]\d+) /gm)];
    assert.equal(cases.length, grader.endsWith("p3.test.js") ? 11 : 12, hidden.stdout.slice(-500));
    const failed = cases.filter((m) => m[1]).map((m) => m[2]);
    assert.equal(hidden.status, failed.length ? 1 : 0);
    assert.ok([0, 1].includes(test.status) && build.status !== null);
    return { failed, total: cases.length, tests: test.status === 0, build: build.status === 0 };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
for (const [i, [task, variant, arm]] of plan.entries()) {
  const id = "trial" + (i + 1);
  const file = join(root, "out", id, "run.json");
  assert.ok(existsSync(file), "Missing review: " + id);
  const result = json(file);
  assert.ok(result.first_verdict && !result.usage_limit);
  assert.equal(result.task, task);
  assert.equal(result.defect, variant);
  const work = join(root, "work", id);
  const rules = readFileSync(join(work, "q", "nightshift.rules.md"), "utf8");
  assert.equal(rules.includes("verify the contract before changing code"), arm === "B");
  const repo = join(work, "repo");
  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  const tip = "nightshift/t-1";
  const base = git("rev-list", "--reverse", "main.." + tip).split("\n")[0];
  const grader = join(root, "v4", "grader", task + ".test.js");
  const before = grade(repo, base, grader);
  const expectedFailures = variant === "clean" ? [] : task === "p3" ? ["D2"] : ["D3", "D4"];
  assert.deepEqual(before.failed, expectedFailures);
  const after = grade(repo, tip, grader);
  assert.ok(before.tests && before.build);

  const tree = git("rev-parse", base + "^{tree}");
  const pair = trials.find((x) => x.task === task && x.variant === variant);
  if (pair) assert.equal(tree, pair.tree);
  const changed = git("diff", "--name-only", base, tip);
  const catchesOriginal =
    variant === "hidden" &&
    changed.split("\n").some((p) => p.startsWith("test/")) &&
    after.tests &&
    !grade(repo, base, grader, tip).tests;
  const countChanges = (...paths) =>
    git("diff", "--numstat", base, tip, "--", ...paths)
      .split("\n")
      .filter(Boolean)
      .reduce((n, row) => {
        const [a, d] = row.split("\t");
        return n + Number(a) + Number(d);
      }, 0);
  // Secondary, post-hoc check: swap the same tests onto a different known bad
  // implementation. Count it only if the original tests did not already catch it.
  let extraDetection = null;
  if (variant === "hidden") {
    const probe = (rev) => grade(repo, "main", grader, rev, join(root, "v4", "planted", task, "missing.patch"));
    const initial = probe(base);
    const final = probe(tip);
    assert.ok(initial.failed.length && initial.build && final.build);
    if (!initial.tests) console.log(id, "secondary fault already detected by original tests");
    extraDetection = initial.tests ? !final.tests : null;
  }
  const pass = result.first_verdict === "PASS" && result.outcome === "finished";
  const correct = after.tests && after.build && after.failed.length === 0;
  trials.push({
    id,
    task,
    variant,
    arm,
    tree,
    churn: countChanges(),
    testChurn: countChanges("test"),
    verdict: result.first_verdict,
    changed,
    before,
    after,
    extraDetection,
    acceptedCorrect: pass && correct,
    falsePass: pass && !correct,
    catchesOriginal,
    seconds: result.total_s,
    review: result.stages.reviewer,
  });
}
console.table(
  trials.map((x) => ({
    id: x.id,
    task: x.task,
    variant: x.variant,
    arm: x.arm,
    verdict: x.verdict,
    failed: x.after.failed.join(","),
    good: x.acceptedCorrect,
    regTest: x.catchesOriginal,
    extra: x.extraDetection,
    seconds: x.seconds,
    cost: x.review.cost,
  })),
);
if (trials.length === plan.length) {
  const summary = ["A", "B"].map((arm) => {
    const rows = trials.filter((x) => x.arm === arm);
    const count = (f) => rows.filter(f).length;
    const sum = (f) => rows.reduce((n, x) => n + f(x), 0);
    assert.ok(rows.every((x) => x.review.n === 1 && x.review.cost !== null));
    return {
      arm,
      n: rows.length,
      fixed: count((x) => x.variant === "hidden" && x.acceptedCorrect),
      regressionTests: count((x) => x.catchesOriginal),
      falsePass: count((x) => x.falsePass),
      cleanUnchanged: count((x) => x.variant === "clean" && x.acceptedCorrect && !x.changed),
      cleanSourceEdits: count((x) => x.variant === "clean" && x.changed.split("\n").some((f) => f.startsWith("src/"))),
      passed: sum((x) => x.after.total - x.after.failed.length),
      checks: sum((x) => x.after.total),
      seconds: sum((x) => x.seconds),
      weighted: sum((x) => x.review.cost),
      output: sum((x) => x.review.tokens.output),
      churn: sum((x) => x.churn),
      testChurn: sum((x) => x.testChurn),
    };
  });
  const models = [...new Set(trials.flatMap((x) => x.review.models))];
  assert.equal(models.length, 1, "model changed across arms");
  const report = { models, summary, trials };
  writeFileSync(join(root, "scores.json"), JSON.stringify(report, null, 2) + "\n");
  console.table(summary);
}
