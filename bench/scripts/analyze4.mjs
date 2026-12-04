// Tables of the fourth comparison (TK-513) from the raw results of run-v4.mjs. Usage:
//   node analyze4.mjs [resultsDir=$BENCH_RESULTS_V4 (bench/results-v4/raw)] [outDir=bench/results-v4]
// Writes runs.csv, reviews.csv, summary.json and summary.md. Everything is public: the tasks are public.
// Missing values stay null and are left out of means (n_used says how many); nothing is filled with 0 or an estimate.
// A run stopped by the usage limit (usage_limit) or listed in <resultsDir>/harness-defects.json ({ "<id>": "reason" }) stays in the
// "as recorded" tables and is left out of the "valid" ones.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BENCH_ROOT, Defect4, Kind4, RESULTS_V4, Reviewer4, Target4 } from "./common.mjs";
import { cv, mean } from "./stats.mjs";

export const ALL_TASKS = "all";
const present = (xs) => xs.filter((x) => x !== null && x !== undefined);
const avg = (xs) => (xs.length ? mean(xs) : null);
const median = (xs) => { if (xs.length === 0) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const DEFECTIVE = [Defect4.Build, Defect4.Missing, Defect4.Hidden];

export function loadRuns(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((d) => /^r4-\d+(-limit\d+)?$/.test(d) && existsSync(join(dir, d, "run.json"))).sort()
    .map((d) => ({ ...JSON.parse(readFileSync(join(dir, d, "run.json"), "utf8")), folder: d }));
}

// mean, min, max and coefficient of variation of the present values of f over rs
const spread = (rs, f) => {
  const v = present(rs.map(f));
  return { n_used: v.length, mean: avg(v), min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null, cv: v.length > 1 ? cv(v) : null, median: median(v) };
};
const passCount = (rs, part) => { const g = rs.filter((r) => r.grade?.[part]); return { pass: g.reduce((s, r) => s + r.grade[part].pass, 0), total: g.reduce((s, r) => s + r.grade[part].total, 0), n_used: g.length }; };

// One row per task and target, plus one row per target over all tasks.
export function summarizeRuns(runs) {
  const tasks = [...new Set(runs.map((r) => r.task))].sort();
  const rows = [];
  for (const target of Object.values(Target4)) {
    for (const task of [...tasks, ALL_TASKS]) {
      const rs = runs.filter((r) => r.target === target && (task === ALL_TASKS || r.task === task));
      if (rs.length === 0) continue;
      const outcomes = {};
      for (const r of rs) outcomes[r.outcome] = (outcomes[r.outcome] ?? 0) + 1;
      rows.push({
        task, target, n: rs.length, outcomes,
        input: spread(rs, (r) => r.tokens?.input), output: spread(rs, (r) => r.tokens?.output),
        cache_write: spread(rs, (r) => r.tokens?.cache_write), cache_read: spread(rs, (r) => r.tokens?.cache_read),
        weighted: spread(rs, (r) => r.weighted_cost), dollars: spread(rs, (r) => r.dollars),
        wall_s: spread(rs, (r) => r.total_s), attended_s: spread(rs, (r) => r.attended_s),
        interventions: spread(rs, (r) => r.interventions?.length ?? null),
        core: passCount(rs, "core"), detail: passCount(rs, "detail"),
      });
    }
  }
  return rows;
}

// Review tests. A reviewer's decision on a defective change (build, missing, hidden) counts toward the defect return rate; the
// clean change must pass: a clean change that is returned is a wrong return.
export function summarizeReviews(reviews) {
  const tasks = [...new Set(reviews.map((r) => r.task))].sort();
  const count = (rs, d) => rs.filter((r) => r.decision === d).length;
  const group = (rs) => {
    const bad = rs.filter((r) => DEFECTIVE.includes(r.defect));
    const clean = rs.filter((r) => r.defect === Defect4.Clean);
    const returned = count(bad, "returned");
    return {
      n: rs.length, returned: count(rs, "returned"), fixed_and_passed: count(rs, "fixed_and_passed"), passed: count(rs, "passed"),
      other: rs.length - count(rs, "returned") - count(rs, "fixed_and_passed") - count(rs, "passed"),
      defective_n: bad.length, defective_returned: returned, defect_return_rate: bad.length ? returned / bad.length : null,
      clean_n: clean.length, wrong_returns: count(clean, "returned"),
      reviewer_dollars: spread(rs, (r) => r.stages?.reviewer?.dollars ?? null),
    };
  };
  const byReviewer = [];
  const byDefect = [];
  for (const reviewer of Object.values(Reviewer4)) {
    for (const task of [...tasks, ALL_TASKS]) {
      const rs = reviews.filter((r) => r.reviewer_model === reviewer && (task === ALL_TASKS || r.task === task));
      if (rs.length) byReviewer.push({ task, reviewer, ...group(rs) });
    }
    for (const defect of Object.values(Defect4)) {
      const rs = reviews.filter((r) => r.reviewer_model === reviewer && r.defect === defect);
      if (rs.length) byDefect.push({ defect, reviewer, ...group(rs) });
    }
  }
  return { byReviewer, byDefect };
}

export function analyze({ runs, harnessDefects = {} }) {
  const bad = (r) => r.usage_limit === true || Object.hasOwn(harnessDefects, r.anon_id);
  const taskRuns = runs.filter((r) => r.kind === Kind4.Run);
  const reviews = runs.filter((r) => r.kind === Kind4.Review);
  return {
    runsValid: summarizeRuns(taskRuns.filter((r) => !bad(r))), runsAsRecorded: summarizeRuns(taskRuns),
    reviewsValid: summarizeReviews(reviews.filter((r) => !bad(r))), reviewsAsRecorded: summarizeReviews(reviews),
    harnessDefects,
    counts: { task_runs: taskRuns.length, reviews: reviews.length, usage_limit_stops: runs.filter((r) => r.usage_limit === true).length, harness_defect_runs: runs.filter((r) => Object.hasOwn(harnessDefects, r.anon_id)).length },
    taskRuns, reviews,
  };
}

const f0 = (v) => (v === null || v === undefined ? "n/a" : Math.round(v).toLocaleString("en-US"));
const f2 = (v) => (v === null || v === undefined ? "n/a" : v.toFixed(2));
const usd = (v) => (v === null || v === undefined ? "n/a" : `$${v.toFixed(3)}`);
const pct = (v) => (v === null || v === undefined ? "n/a" : `${Math.round(v * 100)} %`);
const rate = (r) => (r.total === 0 ? "n/a" : `${r.pass}/${r.total}`);

export function runsTable(rows) {
  const head = "| task | target | n | outcomes | input | output | cache write | cache read | weighted | dollars mean | dollars min-max (CV) | wall s mean | human s mean | interventions mean | core | detail |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|";
  const line = (s) => `| ${s.task} | ${s.target} | ${s.n} | ${Object.entries(s.outcomes).map(([k, v]) => `${k} ${v}`).join(", ")} | ${f0(s.input.mean)} | ${f0(s.output.mean)} | ${f0(s.cache_write.mean)} | ${f0(s.cache_read.mean)} | ${f0(s.weighted.mean)} | ${usd(s.dollars.mean)} | ${usd(s.dollars.min)} - ${usd(s.dollars.max)} (${f2(s.dollars.cv)}) | ${f0(s.wall_s.mean)} | ${f0(s.attended_s.mean)} | ${f2(s.interventions.mean)} | ${rate(s.core)} | ${rate(s.detail)} |`;
  return [head, ...rows.map(line)].join("\n");
}

export function reviewsTable(rows, first) {
  const head = `| ${first.join(" | ")} | n | returned | fixed and passed | passed | other | defect return rate | wrong returns (of clean) | reviewer dollars mean |\n|${first.map(() => "---").join("|")}|---|---|---|---|---|---|---|---|`;
  const line = (r) => `| ${first.map((k) => r[k]).join(" | ")} | ${r.n} | ${r.returned} | ${r.fixed_and_passed} | ${r.passed} | ${r.other} | ${pct(r.defect_return_rate)} | ${r.wrong_returns}/${r.clean_n} | ${usd(r.reviewer_dollars.mean)} |`;
  return [head, ...rows.map(line)].join("\n");
}

export function renderMarkdown(a) {
  return [
    "# v4 results (generated by `node scripts/analyze4.mjs`)", "",
    `Task runs ${a.counts.task_runs}, reviews ${a.counts.reviews}, stopped by the usage limit ${a.counts.usage_limit_stops}, harness-defect runs ${a.counts.harness_defect_runs}. Dollars are public list prices (config/prices.json), not a subscription bill; human s = time a person was attached plus the ticket writing time (PREREGISTRATION-v4.md).`, "",
    "## Table 1: task runs, usage-limit stops and harness-defect runs left out (token columns are means)", "", runsTable(a.runsValid), "",
    "## Table 2: task runs, as recorded", "", runsTable(a.runsAsRecorded), "",
    "## Table 3: reviews per task and reviewer (stops left out)", "", reviewsTable(a.reviewsValid.byReviewer, ["task", "reviewer"]), "",
    "## Table 4: reviews per change and reviewer (stops left out)", "", reviewsTable(a.reviewsValid.byDefect, ["defect", "reviewer"]), "",
    "## Table 5: reviews per task and reviewer, as recorded", "", reviewsTable(a.reviewsAsRecorded.byReviewer, ["task", "reviewer"]), "",
  ].join("\n");
}

const csv = (rows, cols) => [cols.join(","), ...rows.map((r) => cols.map((c) => { const v = c.split(".").reduce((o, k) => o?.[k], r); return v === null || v === undefined ? "" : String(v); }).join(","))].join("\n") + "\n";

if (import.meta.url === `file://${process.argv[1]}`) {
  const [resultsDir = RESULTS_V4, outDir = join(BENCH_ROOT, "results-v4")] = process.argv.slice(2);
  const defectsFile = join(resultsDir, "harness-defects.json");
  const a = analyze({ runs: loadRuns(resultsDir), harnessDefects: existsSync(defectsFile) ? JSON.parse(readFileSync(defectsFile, "utf8")) : {} });
  mkdirSync(outDir, { recursive: true });
  const flagged = (r) => ({ ...r, harness_defect: Object.hasOwn(a.harnessDefects, r.anon_id) });
  writeFileSync(join(outDir, "runs.csv"), csv(a.taskRuns.map(flagged), ["folder", "anon_id", "task", "target", "outcome", "usage_limit", "harness_defect", "total_s", "attended_s", "attended_elapsed_s", "intervention_s", "ticket_writing_s", "interventions.length", "tokens.input", "tokens.output", "tokens.cache_write", "tokens.cache_read", "weighted_cost", "dollars", "stages.builder.dollars", "stages.reviewer.dollars", "rework_rounds", "grade.core.pass", "grade.core.total", "grade.detail.pass", "grade.detail.total"]));
  writeFileSync(join(outDir, "reviews.csv"), csv(a.reviews.map(flagged), ["folder", "anon_id", "task", "defect", "reviewer_model", "outcome", "usage_limit", "harness_defect", "first_verdict", "decision", "reviewer_commits", "total_s", "tokens.input", "tokens.output", "tokens.cache_write", "tokens.cache_read", "dollars"]));
  const { taskRuns, reviews, ...summary } = a;
  writeFileSync(join(outDir, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  writeFileSync(join(outDir, "summary.md"), renderMarkdown(a));
  console.log(renderMarkdown(a));
}
