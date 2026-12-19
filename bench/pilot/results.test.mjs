// Offline checks for the published data. No model calls.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { weightedCost } from "../scripts/cost.mjs";

const { trials, summary } = JSON.parse(readFileSync(new URL("./scores.json", import.meta.url)));
test("every variant has a matched pair with identical inputs", () => {
  assert.equal(trials.length, 8);
  for (const task of ["p3", "p4"])
    for (const variant of ["clean", "hidden"]) {
      const pair = trials.filter((t) => t.task === task && t.variant === variant);
      assert.deepEqual(pair.map((t) => t.arm).sort(), ["A", "B"]);
      assert.equal(pair[0].tree, pair[1].tree);
      assert.deepEqual(pair[0].before, pair[1].before);
      assert.equal(pair[0].before.failed.length === 0, variant === "clean");
    }
});
test("reported results agree with trial counts and token components", () => {
  for (const arm of ["A", "B"]) {
    const rows = trials.filter((t) => t.arm === arm);
    const total = (f) => rows.reduce((sum, t) => sum + f(t), 0);
    const metrics = summary.find((s) => s.arm === arm);
    assert.equal(metrics.n, rows.length);
    assert.equal(
      metrics.weighted,
      total((t) => weightedCost(t.review.tokens)),
    );
    assert.equal(
      metrics.seconds,
      total((t) => t.seconds),
    );
    assert.equal(
      metrics.testChurn,
      total((t) => t.testChurn),
    );
    assert.equal(
      metrics.churn,
      total((t) => t.churn),
    );
    assert.equal(metrics.fixed, rows.filter((t) => t.variant === "hidden" && t.acceptedCorrect).length);
    assert.equal(
      metrics.passed,
      total((t) => t.after.total - t.after.failed.length),
    );
    assert.equal(
      metrics.checks,
      total((t) => t.after.total),
    );
    assert.ok(rows.every((t) => t.after.tests && t.after.build));
  }
  const change = (f) => ((f(summary[1]) / f(summary[0]) - 1) * 100).toFixed(1);
  assert.equal(
    change((s) => s.weighted),
    "12.8",
  );
  assert.equal(
    change((s) => s.seconds),
    "18.6",
  );
});
