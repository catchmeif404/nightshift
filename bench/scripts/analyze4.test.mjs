import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Defect4, Kind4, Reviewer4, Target4, detectUsageLimit, humanTime, loadHumanTime } from "./common.mjs";
import { ALL_TASKS, analyze, loadRuns, renderMarkdown } from "./analyze4.mjs";
import { dollarCost, dollarPriceOf } from "./cost.mjs";
import { parseGrade, splitTicket } from "./run-v4.mjs";
import { argsFor, schedule } from "./schedule-v4.mjs";

const grade = (c, d) => ({ core: { pass: c, total: 3 }, detail: { pass: d, total: 8 } });
const run = (id, task, target, dollars, extra = {}) => ({
  anon_id: id, kind: Kind4.Run, task, target, outcome: "finished", total_s: 100, attended_s: 0, interventions: [], weighted_cost: dollars * 1e5,
  dollars, tokens: { input: 1000, output: 2000, cache_write: 3000, cache_read: 4000 }, grade: grade(3, 6), ...extra,
});
const review = (id, task, defect, reviewer, decision, extra = {}) => ({ anon_id: id, kind: Kind4.Review, task, defect, reviewer_model: reviewer, outcome: "finished", decision, stages: { reviewer: { dollars: 0.5 } }, ...extra });

test("dollar prices: longest model prefix, per model, no price gives null", () => {
  assert.equal(dollarPriceOf("claude-opus-5-5-20261101").input, 4);
  assert.equal(dollarPriceOf("claude-opus-5-20260301").input, 5);
  assert.equal(dollarPriceOf("claude-sonnet-5-5").output, 10);
  assert.equal(dollarPriceOf("gpt-x"), undefined);
  // 1M input + 1M output + 1M cache write + 1M cache read of Opus 5.5 = 4 + 20 + 5 + 0.2; the same of Sonnet 5.5 = 2 + 10 + 2.5 + 0.1
  const row = (model) => ({ model, input: 1e6, output: 1e6, cache_write: 1e6, cache_read: 1e6 });
  assert.ok(Math.abs(dollarCost([row("claude-opus-5-5-x")]) - 29.2) < 1e-9);
  assert.ok(Math.abs(dollarCost([row("claude-opus-5-5-x"), row("claude-sonnet-5-5-x")]) - (29.2 + 14.6)) < 1e-9);
  assert.equal(dollarCost([row("claude-opus-5-5-x"), row("unknown-model")]), null);
  assert.equal(dollarCost([]), null);
});

test("human time: interactive is attended for the whole run, nightshift for none; the ticket writing time is added alike", () => {
  const base = { wallSeconds: 600, interventions: 2, ticketWritingSeconds: 300, interventionSecondsEach: 45 };
  assert.deepEqual(humanTime({ target: Target4.C0, ...base }), { attended_s: 600, attended_elapsed_s: 600, intervention_s: 90, ticket_writing_s: 0 });
  assert.deepEqual(humanTime({ target: Target4.C1, ...base }), { attended_s: 900, attended_elapsed_s: 600, intervention_s: 90, ticket_writing_s: 300 });
  for (const target of [Target4.NOpus, Target4.NSonnet]) assert.deepEqual(humanTime({ target, ...base }), { attended_s: 300, attended_elapsed_s: 0, intervention_s: 0, ticket_writing_s: 300 });
});

test("human time values are never guessed: a missing value throws", () => {
  const dir = mkdtempSync(join(tmpdir(), "ht-"));
  const file = join(dir, "h.json");
  writeFileSync(file, JSON.stringify({ ticketWritingSeconds: { p1: 120 }, interventionSecondsEach: 30 }));
  assert.deepEqual(loadHumanTime("p1", file), { ticketWritingSeconds: 120, interventionSecondsEach: 30 });
  assert.throws(() => loadHumanTime("p2", file), /ticketWritingSeconds.p2/);
  writeFileSync(file, JSON.stringify({ ticketWritingSeconds: { p1: 120 } }));
  assert.throws(() => loadHumanTime("p1", file), /interventionSecondsEach/);
});

test("usage limit messages are recognised and give the reset time", () => {
  const now = Date.parse("2026-12-05T10:00:00Z"); // 19:00 in Seoul
  const a = detectUsageLimit("some output\nYou've hit your 5-hour limit · resets 3:30pm (Asia/Seoul)\n", now);
  assert.equal(a.limited, true);
  assert.equal(new Date(a.untilMs).toISOString(), "2026-12-06T06:32:00.000Z"); // 15:30 Seoul next day + 2 min margin
  const b = detectUsageLimit("You've hit your weekly limit · resets Dec 8, 9am (Asia/Seoul)", now);
  assert.equal(new Date(b.untilMs).toISOString(), "2026-12-08T00:02:00.000Z");
  const c = detectUsageLimit("usage limit reached, try again in 2 hours 13 minutes", now);
  assert.equal(c.untilMs, now + (133 + 2) * 60000);
  const d = detectUsageLimit("Claude usage limit reached.", now, 30);
  assert.equal(d.untilMs, now + 30 * 60000);
  assert.deepEqual(detectUsageLimit("all tests passed", now), { limited: false, untilMs: 0, message: "" });
});

test("the plan has 72 task runs and 96 reviews, is repeatable and hides the target in the id", () => {
  const cells = schedule(513);
  assert.equal(cells.filter((c) => c.kind === Kind4.Run).length, 72);
  assert.equal(cells.filter((c) => c.kind === Kind4.Review).length, 96);
  assert.deepEqual(cells, schedule(513));
  assert.notDeepEqual(cells.map((c) => c.id + (c.target ?? c.defect)), schedule(514).map((c) => c.id + (c.target ?? c.defect)));
  assert.equal(cells.filter((c) => c.kind === Kind4.Review && c.defect === Defect4.Clean && c.reviewer === Reviewer4.Sonnet && c.task === "p3").length, 2);
  assert.ok(cells.every((c) => /^r4-\d{3}$/.test(c.id)));
  assert.deepEqual(argsFor({ kind: Kind4.Review, task: "p1", defect: "clean", reviewer: "opus", id: "r4-001" }), ["review", "p1", "clean", "opus", "r4-001"]);
  assert.deepEqual(argsFor({ kind: Kind4.Run, task: "p2", target: "N-opus", id: "r4-002" }), ["run", "p2", "N-opus", "r4-002"]);
});

test("grader output and ticket text are split as the run needs", () => {
  const tap = "ok 1 - C1 readme\nnot ok 2 - C2 field\nok 3 - D1 a # SKIP\nnot ok 4 - D2 b\nok 5 - D3 c\n";
  assert.deepEqual(parseGrade(tap), { core: { pass: 1, total: 2 }, detail: { pass: 2, total: 3 } });
  assert.deepEqual(splitTicket("title: Fix it\n---\nRequirements:\n1. x\n"), { title: "Fix it", body: "Requirements:\n1. x\n" });
});

test("analyze4 tables from fake result files: dollars, human time, spread, outcomes", () => {
  const dir = mkdtempSync(join(tmpdir(), "res4-"));
  const put = (r, folder = r.anon_id) => { mkdirSync(join(dir, folder)); writeFileSync(join(dir, folder, "run.json"), JSON.stringify(r)); };
  put(run("r4-001", "p1", Target4.C1, 1.0, { attended_s: 900, interventions: [{ kind: "question", at_s: 5 }] }));
  put(run("r4-002", "p1", Target4.C1, 3.0, { attended_s: 1100, grade: grade(2, 4) }));
  put(run("r4-003", "p2", Target4.C1, 2.0, { attended_s: 500 }));
  put(run("r4-004", "p1", Target4.NOpus, 2.0, { attended_s: 300 }));
  put(run("r4-005", "p1", Target4.NOpus, 0, { outcome: "usage_limit", usage_limit: true, dollars: null, tokens: { input: null, output: null, cache_write: null, cache_read: null }, grade: null }), "r4-005-limit1");
  const a = analyze({ runs: loadRuns(dir) });
  const c1p1 = a.runsValid.find((r) => r.target === Target4.C1 && r.task === "p1");
  assert.equal(c1p1.n, 2);
  assert.equal(c1p1.dollars.mean, 2.0);
  assert.equal(c1p1.dollars.min, 1.0);
  assert.equal(c1p1.dollars.max, 3.0);
  assert.ok(Math.abs(c1p1.dollars.cv - Math.SQRT2 / 2) < 1e-9); // sd sqrt(2) over mean 2
  assert.equal(c1p1.attended_s.mean, 1000);
  assert.equal(c1p1.interventions.mean, 0.5);
  assert.deepEqual([c1p1.core, c1p1.detail], [{ pass: 5, total: 6, n_used: 2 }, { pass: 10, total: 16, n_used: 2 }]);
  assert.equal(a.runsValid.find((r) => r.target === Target4.C1 && r.task === ALL_TASKS).n, 3);
  assert.equal(a.runsValid.find((r) => r.target === Target4.C1 && r.task === ALL_TASKS).dollars.mean, 2.0);
  assert.equal(a.runsValid.find((r) => r.target === Target4.NOpus && r.task === "p1").n, 1);
  const stopped = a.runsAsRecorded.find((r) => r.target === Target4.NOpus && r.task === "p1");
  assert.equal(stopped.n, 2);
  assert.equal(stopped.dollars.n_used, 1);
  assert.equal(a.counts.usage_limit_stops, 1);
  const md = renderMarkdown(a);
  assert.match(md, /\$2\.000/);
  assert.match(md, /Table 5/);
});

test("analyze4 review tables: defect return rate and wrong returns", () => {
  const rs = [
    review("r4-001", "p1", Defect4.Build, Reviewer4.Opus, "returned"), review("r4-002", "p1", Defect4.Missing, Reviewer4.Opus, "returned"),
    review("r4-003", "p1", Defect4.Hidden, Reviewer4.Opus, "passed"), review("r4-004", "p1", Defect4.Hidden, Reviewer4.Opus, "fixed_and_passed"),
    review("r4-005", "p1", Defect4.Clean, Reviewer4.Opus, "passed"), review("r4-006", "p1", Defect4.Clean, Reviewer4.Opus, "fixed_and_passed"),
    // a reviewer that returns everything: perfect on defects, wrong on every clean change
    review("r4-007", "p1", Defect4.Build, Reviewer4.Sonnet, "returned"), review("r4-008", "p1", Defect4.Hidden, Reviewer4.Sonnet, "returned"),
    review("r4-009", "p1", Defect4.Clean, Reviewer4.Sonnet, "returned"), review("r4-010", "p1", Defect4.Clean, Reviewer4.Sonnet, "returned"),
    review("r4-011", "p1", Defect4.Clean, Reviewer4.Sonnet, "timeout", { outcome: "timeout" }),
  ];
  const a = analyze({ runs: rs });
  const opus = a.reviewsValid.byReviewer.find((r) => r.reviewer === Reviewer4.Opus && r.task === ALL_TASKS);
  assert.deepEqual([opus.n, opus.returned, opus.fixed_and_passed, opus.passed, opus.other], [6, 2, 2, 2, 0]);
  assert.equal(opus.defective_n, 4);
  assert.equal(opus.defect_return_rate, 0.5);
  assert.deepEqual([opus.wrong_returns, opus.clean_n], [0, 2]);
  const sonnet = a.reviewsValid.byReviewer.find((r) => r.reviewer === Reviewer4.Sonnet && r.task === ALL_TASKS);
  assert.equal(sonnet.defect_return_rate, 1);
  assert.deepEqual([sonnet.wrong_returns, sonnet.clean_n, sonnet.other], [2, 3, 1]);
  assert.equal(a.reviewsValid.byDefect.find((r) => r.defect === Defect4.Clean && r.reviewer === Reviewer4.Sonnet).wrong_returns, 2);
  assert.equal(a.reviewsValid.byReviewer.find((r) => r.reviewer === Reviewer4.Opus).reviewer_dollars.mean, 0.5);
  assert.match(renderMarkdown(a), /2\/3/);
});
