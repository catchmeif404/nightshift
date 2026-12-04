# bench: nightshift ON/OFF paired pilot (TK-454)

Reproduction material for the pilot described in [REPORT.md](REPORT.md). Not a product feature: nothing here is imported by
`src/`, and it is not part of the published package (`files` in package.json excludes it).

- `PREREGISTRATION.md` tasks, scoring and stop rules, committed before the first run.
- `fixture/` the identical start code. `tasks/` the ticket text. `grader/` hidden acceptance tests (never copied into a run).
- `scripts/` `run-one.mjs` (one run), `finish-run.mjs` (usage collection + blind grading), `analyze.mjs` (tables), `run-all.sh` (fixed order).
- `results/` `runs.csv`, `summary.json`, `summary.md`, `raw/<id>.json` (+ `.patch`), `usage/<id>.jsonl` (de-duplicated usage rows, no message text), `runs/<id>.json` (arm key and timing).

## Reproduce

Needs: Node >= 20, git, a signed-in `claude` CLI (no API key; it uses your current plan, so it spends some of its usage:
about 6 short runs), and nightshift installed (`NIGHTSHIFT_CLI` = path to its `dist/src/cli.js`, default
`~/.local/share/nightshift/app/dist/src/cli.js`). Pilot versions: nightshift 0.1.0, Claude Code 2.1.318 (Claude Code).

```sh
cd bench
./scripts/run-all.sh                 # 6 runs, sequential, scratch repos under /tmp/ns-bench (BENCH_WORK to change)
node scripts/analyze.mjs             # recomputes runs.csv, summary.json, summary.md from results/raw/*.json
```

Run one by hand: `node scripts/run-one.mjs t1 ON r-xxxx && node scripts/finish-run.mjs r-xxxx`. Re-running overwrites the files of
the same id; use new ids for a new sample. Never point it at an operational queue or repository.

## Second comparison, phase 1 (TK-458): interactive harness

`PREREGISTRATION-v2.md` (frozen before the first measured run). Generic, task-independent tools:

- `scripts/interactive.mjs` drives one interactive `claude` in a tmux window like a person typing one request (Stop-hook finish, one fixed
  nudge, permission/question dialogs, stall and time limits) and writes `interactive.json`.
- `scripts/run-v2.mjs <task> <B0|B2|A2> <id>` runs one cell; task data and raw results are private (`$BENCH_PRIVATE`, default
  `~/.local/share/catchmeif404/nightshift-bench/v2`), see the header of the file for the `task.json` format.
- `scripts/schedule-v2.mjs` seeded run order; `scripts/cost.mjs` price-weighted cost (`config/prices.json`; also recomputes TK-454 into
  `results/weighted-tk454.md`); `scripts/analyze2.mjs` per-arm spread (CV) and phase-2 sample sizes; `scripts/run-plan-v2.mjs` the resumable sequential plan; `scripts/stats.test.mjs` tests
  (`node --test scripts/stats.test.mjs`). Needs tmux and a signed-in `claude`.

Results of phase 1: [REPORT-v2.md](REPORT-v2.md), aggregates in `results-v2/` (task and owner text stay private).

## Third comparison (TK-461): handoff to the reviewer, Sonnet review

`PREREGISTRATION-v3.md` (frozen before the first measured run), results in [REPORT-v3.md](REPORT-v3.md) and `results-v3/`. Arms A2 (reviewer opus), A3 (opus + the `reviewHandoff` option), A4 (reviewer sonnet);
plus 36 reviews of planted-defect changes (build failure, missing requirement, hidden error) per the pre-registration. Needs this repository built (`npm run build`; `NIGHTSHIFT_CLI` defaults to `../dist/src/cli.js`), tmux is not needed.

- `scripts/run-v3.mjs run <task> <A2|A3|A4> <id>` a full nightshift run, graded; `run-v3.mjs review <task> <build|missing|hidden> <arm> <id>` a planted-defect review (`plant-builder.mjs` is the stand-in developer).
- `scripts/schedule-v3.mjs 461 <taskA>,<taskB>` the seeded order of the 56 cells; `scripts/run-plan-v3.mjs 461 <taskA>,<taskB>` runs it (resumable, sequential).
- `scripts/stages.mjs` per-stage cost and time; `scripts/analyze3.mjs <taskA>,<taskB>` writes `results-v3/` (`runs.csv`, `reviews.csv`, `summary.json`, `summary.md`) from the private raw results; `node --test scripts/analyze3.test.mjs`.
- Task data, planted patches and raw results are private (`$BENCH_PRIVATE`, `$BENCH_RESULTS_V3`).

## Fourth comparison (TK-512): public tasks, v4

`PREREGISTRATION-v4.md` is a **draft** (frozen in its own commit before the first measured run). Unlike v2 and v3, **everything is public**: start code, task texts, hidden grader, reference answers and planted changes. No measurement has been run on this material yet; `bench/v4` only holds what a run needs.

```
bench/v4/
  fixture/         start code: a small Node inventory library, no dependencies, with its own tests (`npm test`, `npm run build`)
  tasks/p1..p6/    request.md (an ordinary casual request) and ticket.md (requirements, deliverable, check, out of scope)
  grader/pN.test.js  core tests (C1.., from the request alone) and detail tests (D1.., only in the ticket)
  reference/pN.patch a reference answer (code and tests), applied on the fixture
  planted/pN/{build,missing,hidden,clean}.patch  four full changes for the review test
  scripts/check-tasks.mjs  checks all of the above (no model, no network)
```

The six tasks: p1 and p2 are light (fix a README and a rounding bug; reword an error and fix a sign), p3 and p4 are normal (a feature with 9 completion conditions each), p5 and p6 are risky (an admin-only permission check; a data format change with a migration). The planted changes: `build` fails the build, `missing` leaves one completion condition out, `hidden` has an error the repository's tests cannot see, `clean` is a correct change that differs from the reference.

Check the material (about half a minute; needs Node >= 20, git and npm; it runs no model):

```sh
node bench/v4/scripts/check-tasks.mjs          # all six tasks, or: ... p3 p5
```

Per task it confirms: the fixture's tests and build pass at the start; the grader fails at the start; the reference and `clean` pass the whole grader; `build` fails the build and the repository's tests; `missing` and `hidden` pass the repository's tests and fail only the grader tests expected for that defect.

Run the grader by hand on a finished repository: `cd <repo> && node --test <path-to>/bench/v4/grader/p3.test.js`. Apply a patch to a copy of the fixture: `cd <copy> && git apply <path-to>/bench/v4/reference/p3.patch`. The grader and patches must never be copied into the repository a model works in.

## Measuring tools for v4 (TK-513)

No measurement has been run with these tools yet (running them spends the account's usage limit). They run the public tasks in `bench/v4`:

- `config/prices.json` has the old price `ratios` and, new, `dollars`: list prices per million tokens per model, with `source` and `verifiedOn`. `scripts/cost.mjs` exports `dollarCost(rows)` (each message at its own model's price; no price for a model = null).
- `config/human-time.json`: `ticketWritingSeconds` per task and `interventionSecondsEach`, to be measured with a stopwatch by the owner (empty today; `run-v4.mjs` refuses to run without them). The formula for human time is in `PREREGISTRATION-v4.md`.
- `scripts/run-v4.mjs run <task> <C0|C1|N-opus|N-sonnet> <id>` runs one cell (C0, C1 with `interactive.mjs`; N-opus, N-sonnet as in `run-v3.mjs`) on a copy of `v4/fixture` and runs the grader; `run-v4.mjs review <task> <build|missing|hidden|clean> <opus|sonnet> <id>` reviews one planted change. Results go to `results-v4/raw/<id>/run.json`.
- `scripts/schedule-v4.mjs [seed=513]` the seeded order of 168 cells (72 task runs, 96 reviews); `scripts/run-plan-v4.mjs [--seed N] [--tasks p1,p2] [--max N] [--dry-run]` runs it one cell at a time and can be started again (finished cells are skipped). `--dry-run` only prints the order. On a usage-limit message it waits for the reset time and runs the same cell again; the stopped run stays in the data as `<id>-limit<k>`.
- `scripts/analyze4.mjs` writes `results-v4/` (`runs.csv`, `reviews.csv`, `summary.json`, `summary.md`): per task and target the tokens by kind, weighted total, dollars (mean, min-max, CV), elapsed time, human time, interventions, core and detail tests passed; per task and reviewer the returned, fixed-and-passed, passed and other counts, the defect return rate and the wrong returns (clean changes sent back).
- Tests: `node --test bench/scripts/*.test.mjs` (fake result files; no model is run).
