# TK-512 / v4 public benchmark: pre-registration (DRAFT, not frozen)

**Status: draft.** Nothing in this file has been measured. It is frozen separately, in its own commit, before the first measured run; the frozen version replaces this status line with the freeze date. After the freeze, anything that changes goes under "Deviations" at the bottom, with the reason. Source: the owner's plan "nightshift 공개 벤치마크와 비용 개선 계획" (Notion, 2026-12-04). This ticket (TK-512) builds the task material only; **no `claude` or nightshift run was made on it**.

Open points for the owner before the freeze are listed at the end ("To settle before the freeze"). Where this draft had to fill a gap in the plan, the line says so.

## Question and non-claims

The sentence the owner wants to be able to print: *"With nightshift the ticket gets done at about the cost of an interactive Claude session, and nobody has to sit next to it."* The November measurements (TK-458, TK-461) cannot support it: nightshift used 25 to 150 % more tokens, review was 44 to 57 % of the total, and two of the tasks were private, so nobody else could repeat them. v4 repeats the comparison on **six public tasks**.

Non-claims: six small tasks on a small example repository say little about large repositories (the production record of 48 tickets is published next to the result for that reason); the human time is measured by one person; dollar figures are computed from public list prices, **not** what a subscription actually costs. If the result misses the criteria it is reported as it is (see "Criteria").

## Targets (5 named, 4 run per round)

| target | what it is |
|---|---|
| **C0** | an interactive Claude session given only the task's `request.md` (the casual wording). A person is present. It shows what is reachable without a written ticket. *(Draft assumption: the plan names C0 but its table did not survive in the text this draft was written from.)* |
| **C1** | an interactive Claude session given the task's `ticket.md`, a person present who answers questions and nudges as in TK-458. The cost baseline. |
| **N-opus** | nightshift, builder as in TK-458's A2, reviewer **Opus**. Given `ticket.md`; nobody is present. |
| **N-sonnet** | nightshift, reviewer **Sonnet** (TK-461's A4). Given `ticket.md`; nobody is present. |
| **N-tier** | nightshift with the risk-tiered review (a tier written on the ticket by a person, a review turn cap), given `ticket.md`. The feature does not exist yet (plan step 4); this arm can only run in the second round. |

Which four run in which round is in "Counts". The nightshift build under test, Claude Code version and aliases are recorded in the frozen file.

## Tasks

`bench/v4/tasks/p1`..`p6`, each with `request.md` (an ordinary casual request) and `ticket.md` (requirements, deliverable, check, out of scope). English. Start code: `bench/v4/fixture` (Node, no dependencies).

| task | weight | what |
|---|---|---|
| p1 | light | README out of date, and `total` prints floating-point noise |
| p2 | light | wording of a missing-file error, and the sign of a negative price |
| p3 | normal | a low-stock list: library function and `low` CLI command (9 completion conditions) |
| p4 | normal | `parseCsv`: CSV text to items, with strict validation (9 completion conditions) |
| p5 | risky | `changePrice`, admin only (permission check; default deny) |
| p6 | risky | item files change to whole cents, plus `migrateDir` (data format change; no data may be lost) |

## Grading

Two layers per task, as in the earlier rounds. `bench/v4/grader/pN.test.js` has **core** tests (`C1`..: 2 to 4 behaviours visible from the request alone) and **detail** tests (`D1`..: 5 to 9 behaviours that are only in the ticket's requirements). A run's score is the number of core and of detail tests passed, shown separately. The grader runs on the finished repository of a run; it is never copied into a run.

## Measures per run

- tokens (input, output, cache write, cache read), from the Claude logs, per stage for nightshift (builder, reviewer);
- **dollars**: tokens times the public list price per model (`bench/config/prices.json`, `dollars`: US dollars per million tokens, with the source address and the date it was read; the existing `ratios` stay as they were). Every message of a run is priced at its own model's price (matched by the model id in the Claude log), so a Sonnet review costs less than an Opus one. A model without a price gives no dollar value for the run (never a guess). Cache writes are priced at the 5 minute price because the logs do not split them. Figures are list prices of the Claude API, not what a subscription costs;
- **elapsed time**: start of the request to the finished state (merged-ready branch for nightshift, the person's "done" for interactive);
- **human time** (`attended_s`): the time a person was attached, by this formula (`humanTime` in `bench/scripts/common.mjs`):
  `attended_s = (interactive target ? elapsed wall seconds from the sent request to "done" : 0) + (target is given the ticket ? ticketWritingSeconds of the task : 0)`.
  So C0 = its whole elapsed time; C1 = its whole elapsed time + the ticket writing time; N-opus and N-sonnet = 0 + the same ticket writing time as C1 (nobody is attached while nightshift works; the number 0 for that part is reported too, as `attended_elapsed_s`). The ticket writing time of a task is one value (`ticketWritingSeconds` in `bench/config/human-time.json`, measured once with a stopwatch by the person who wrote the ticket) and is added alike to C1 and to the nightshift targets. Intervention time `intervention_s` = number of interventions x `interventionSecondsEach` (the same file; a stopwatch average of one answer, approval or nudge). It is part of the elapsed time, reported apart and never added a second time. Both values are set by the owner before the freeze; `run-v4.mjs` refuses to run while one is missing;
- **interventions**: the number of times a person had to answer, approve, correct or nudge;
- core and detail tests passed (above).

## Review quality ("planted changes")

Each task has four changes made from its reference change (`bench/v4/planted/<task>/`): `build` (a name that does not exist: the build fails), `missing` (one completion condition not implemented, its own test removed), `hidden` (a subtle error the repository's own tests cannot see) and `clean` (a different, correct implementation). `build.patch` fails the build and the repository's tests; `missing`, `hidden` and `clean` pass them; `clean` passes the whole grader, `missing` and `hidden` fail only the grader tests named in `check-tasks.mjs`.

`run-v4.mjs review` runs one review (a stand-in developer applies the change, the reviewer decides, no model builds anything); the 96 reviews include 24 of `clean` changes. Each change is reviewed by two reviewers, Opus and Sonnet, two times each. A review's decision as in TK-461: **returned** = verdict REWORK, BLOCKED or NEEDS_HUMAN; **passed**; **fixed_and_passed**; anything else is **other** and stays in the table. Measures:

- **defect return rate** = returned reviews of `build`, `missing` and `hidden` changes divided by all such reviews (higher is better);
- **wrong returns** = the number of `clean` changes that were returned (lower is better). It is here because in TK-461 a reviewer that returns everything looked perfect.

## Counts

- **Task runs**: 6 tasks x 4 targets x 3 repeats = **72 runs** in the first round. *(Draft assumption: the first round runs C0, C1, N-opus and N-sonnet. N-tier is added in the second round, once the tiered review exists; its size is set from the spread seen in the first round, as the plan says.)*
- **Review tests**: 6 tasks x 4 changes x 2 reviewers x 2 repeats = **96 reviews**.
- Cost is the subscription usage limit (in November 60 runs hit the 5-hour limit once). The plan expects three nights for the first round and one night for the second. Runs go one at a time, in a seeded shuffled order, on a night without urgent tickets; a run that the limit stops is repeated after the reset and the stopped one stays in the data.

## Criteria (fixed before the first run)

1. **"The same cost"** may be written only if the mean dollar cost of the nightshift target is **within +-10 % of C1's mean** (per target, over all 18 runs of each).
2. **"The quality does not drop"** may be written only if all of these hold: the nightshift target's detail tests passed are **at least C1's**; its defect return rate is **equal to N-opus's or within 1 review** of it; and its wrong returns **do not increase** compared with N-opus.
3. If a criterion is missed it is reported as missed. The sentence then is: **"N % more cost, with 0 human interventions"**, with N from the data.
4. Time is not a target: nightshift needs no one waiting, so taking twice as long is no loss. The numbers are printed anyway.
5. Spread is shown with every mean (min, max and the coefficient of variation); with 3 repeats a cell, no significance test is claimed.

## Usage limit

A run stopped by the account's usage limit (the message "You've hit your ... limit · resets ..." on the screen or in nightshift's log) is marked `usage_limit`. `run-plan-v4.mjs` keeps its result under `<id>-limit<k>` (it stays in the data and in the "as recorded" tables), waits until the reset time in the message (plus 2 minutes; 30 minutes when the message names no time; it stops and can be started again when the reset is more than 12 hours away) and runs the same cell again. This is the fix for TK-461's four stopped cells.

## Harness rules (proposed, to be confirmed at the freeze)

- A run that ends because of the harness (tmux, process, scratch folder) is a harness-defect run: listed with its reason, kept in the data, repeated once the harness is fixed. Tables show the valid runs and the runs as recorded. A run that merely fails the task is not a harness defect.
- Time limits per run and per review as in TK-461 (20 and 15 minutes) unless the first smoke runs show they are too short for the larger tasks; this is decided before the freeze, not after.
- The grader, the reference patches and the planted patches are never inside a run's repository. The runs use the public `fixture` at the commit named in the frozen file.

## Verified before this draft (not a measurement)

`node bench/v4/scripts/check-tasks.mjs` checks, per task: the fixture's tests and build pass at the start; the grader fails at the start; the reference patch passes the grader completely; `clean` passes it completely; `build` fails the build and the repository's tests; `missing` and `hidden` pass the repository's tests and fail exactly the expected grader tests. It makes no network call and runs no model.

## To settle before the freeze

1. The meaning of **C0** and the choice of the four targets of the first round (see the two draft assumptions above).
2. The stopwatch measurement of `ticketWritingSeconds` (per task) and `interventionSecondsEach` in `bench/config/human-time.json` (empty today: nothing is invented). The dollar price table is in `bench/config/prices.json` (read from the official price page on 2026-12-04; re-read and update the date on the day of the freeze).
3. The owner's decisions listed in the plan: spending the usage limit for three nights, shipping risk-tiered review as a product feature, and publishing the numbers even if they miss the criteria.
4. The commit of `bench/v4/fixture` that the runs start from, the nightshift build, Claude Code version and the model aliases.

## Deviations

None yet (not frozen).
