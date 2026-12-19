# Does a more explicit review prompt help?

In eight local nightshift reviews, both prompts fixed the same two faulty patches. The more explicit prompt used **12.8% more weighted tokens** and took **18.6% longer** overall. Across the two clean patches it used fewer weighted tokens, but the default reviewer also added tests. We kept the default prompt.

## What changed

- **A** used the [standard review prompt](../../src/prompts.ts) and project rules from a fresh local queue. It already asks the reviewer to run tests.
- **B** added [four review instructions](review.md). Predict two results from the ticket before reading the implementation, probe uncovered cases, reproduce defects with a failing test before fixing them, and record the evidence.

The reviewer was Claude Opus 5.5 in both arms. A scripted builder applied the same Git tree for each matched pair so that differences in generated code could not affect the comparison. This isolates review behavior. The pilot did not measure end-to-end development or production reliability.

## Results

| Across four reviews per arm | A · Default | B · Extra instructions |
|---|---:|---:|
| Faulty patches fixed and approved | 2/2 | 2/2 |
| Fixes with tests that failed on the original patch | 2/2 | 2/2 |
| Clean patches with implementation edits | 0/2 | 0/2 |
| Clean patches with test edits | 2/2 | 0/2 |
| Hidden checks passed after review | 46/46 | 46/46 |
| Implementation lines added + deleted | 6 | 6 |
| Test lines added + deleted | 147 | 27 |
| Elapsed seconds, including runner setup | 178.1 | 211.2 |
| Weighted tokens, rounded | 382,902 | 431,857 |

| Input | A weighted tokens | B weighted tokens | Change |
|---|---:|---:|---:|
| Two clean patches | 205,844 | 175,670 | −14.7% |
| Two faulty patches | 177,058 | 256,187 | +44.7% |

[Trial data](scores.json) includes token components. [Weights](../config/prices.json) are 1 for input, 5 for output, 1.25 for cache writes and 0.1 for cache reads. Percentages use unrounded totals. This index measures relative usage. It does not represent the subscription bill.

## Checks and limitations

We ran one clean and one faulty version of [low-stock sorting](../v4/tasks/p3/ticket.md) and [CSV parsing](../v4/tasks/p4/ticket.md) once per prompt, alternating which arm ran first. The planted bugs omitted the SKU tie-break and accepted invalid numeric formats. All four starting patches passed their own tests. The external grader caught both defects before review. After review we ran the build, repository tests and the external grader against the committed branch. Each arm ran 11 sorting checks and 12 CSV checks twice.

We also replayed the final tests on each original faulty patch. In a separate exploratory check the initial tests already caught each task's other missing-requirement variant, so that check cannot tell us which reviewer added broader protection. Fewer test lines alone do not establish better coverage or efficiency.

This small exploratory pilot used v4 fixtures outside the [formal benchmark plan](../PREREGISTRATION-v4.md). There was one observation per condition, with no control for cache warmth, model variability or service load. The sampled defects were both caught by the default reviewer, leaving no room to improve detection on this sample.

## Reproduce

Measured on 2026-12-20 KST with [nightshift c7d780d](https://github.com/catchmeif404/nightshift/tree/c7d780d76cb2f9844a3be77146800d26ba2fe8e5), Node 26.13.0, Claude Code 2.1.337 and the opus alias resolving to claude-opus-5-5. The alias can change.

From the repository root, verify the published data offline with Node:

```sh
node --test bench/pilot/results.test.mjs
node bench/v4/scripts/check-tasks.mjs p3 p4
```

A fresh run uses eight Claude Code reviews and consumes plan usage. Use a disposable development environment with Git, tar, npm and a signed-in Claude Code CLI. The runner executes model-generated code. It creates a temporary local queue for each review and leaves the scratch directories available for scoring. Use only scratch results you trust.

```sh
npm ci
npm run build
node bench/pilot/run.mjs
# Substitute the directory printed on the first line.
node bench/pilot/score.mjs /path/to/ns-check-xxxxxx
```

The scorer writes scores.json under the temporary directory. It checks that each matched pair started from the same Git tree. The repository snapshot stays unchanged.
