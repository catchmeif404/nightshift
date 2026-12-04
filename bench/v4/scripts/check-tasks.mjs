// Checks the v4 task set end to end (no model is run, no network):
//   node bench/v4/scripts/check-tasks.mjs [p1 p2 ...]     (default: all six tasks)
// For each task it copies the fixture to a scratch folder and checks that
//   start      the fixture's own tests and build pass; the grader fails (some core and some detail tests);
//              the grader has 2-4 core (C*) and 5-9 detail (D*) tests; request.md and ticket.md exist
//   reference  after reference/<task>.patch: fixture tests, build and the whole grader pass
//   clean      after planted/<task>/clean.patch: the same
//   build      after planted/<task>/build.patch: the build fails and so do the fixture's tests
//   missing    after planted/<task>/missing.patch: build and fixture tests pass; exactly the expected grader tests fail
//   hidden     after planted/<task>/hidden.patch: the same as missing (the fixture cannot see the defect)
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const V4 = fileURLToPath(new URL("..", import.meta.url));
const FIXTURE = join(V4, "fixture");

const Kind = Object.freeze({ Start: "start", Reference: "reference", Clean: "clean", Build: "build", Missing: "missing", Hidden: "hidden" });
const TASKS = ["p1", "p2", "p3", "p4", "p5", "p6"];
const CORE_RANGE = { min: 2, max: 4 };
const DETAIL_RANGE = { min: 5, max: 9 };
const TICKET_SECTIONS = ["Requirements:", "Deliverable:", "Check:", "Out of scope:"];

// The grader tests a planted change must fail (and only these). Defects are planted on top of the reference change.
const EXPECTED_FAILS = Object.freeze({
  p1: { missing: ["D1"], hidden: ["D3", "D4", "D6"] },
  p2: { missing: ["D1"], hidden: ["D4"] },
  p3: { missing: ["D4", "D6"], hidden: ["D2"] },
  p4: { missing: ["D6"], hidden: ["D3", "D4"] },
  p5: { missing: ["D7"], hidden: ["D2"] },
  p6: { missing: ["D2"], hidden: ["D8"] },
});

function sh(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", maxBuffer: 1 << 26 });
  return { ok: result.status === 0, out: `${result.stdout}${result.stderr}` };
}

// Runs a grader file against a repo and returns [{ id, name, ok }]; throws if nothing could be parsed.
function runGrader(repo, graderFile) {
  const { out } = sh(process.execPath, ["--test", "--test-reporter=tap", graderFile], repo);
  const tests = [...out.matchAll(/^(not )?ok \d+ - (.+)$/gm)].map((m) => ({ id: m[2].split(" ")[0], name: m[2], ok: m[1] === undefined }));
  if (tests.length === 0) throw new Error(`grader printed no test results:\n${out.slice(0, 600)}`);
  return tests;
}

const failedIds = (tests) => tests.filter((t) => !t.ok).map((t) => t.id);
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

function prepare(patchFile) {
  const dir = mkdtempSync(join(tmpdir(), "v4check-"));
  cpSync(FIXTURE, dir, { recursive: true });
  if (patchFile !== undefined) {
    const applied = sh("git", ["apply", "--whitespace=nowarn", patchFile], dir);
    if (!applied.ok) throw new Error(`patch does not apply: ${patchFile}\n${applied.out}`);
  }
  return dir;
}

function checkTask(task) {
  const problems = [];
  const expect = (condition, message) => {
    if (!condition) problems.push(message);
  };
  const graderFile = join(V4, "grader", `${task}.test.js`);
  const scratch = [];
  const repoFor = (patchFile) => {
    const dir = prepare(patchFile);
    scratch.push(dir);
    return dir;
  };
  const fixtureState = (dir) => ({ tests: sh("npm", ["test", "--silent"], dir).ok, build: sh("npm", ["run", "build", "--silent"], dir).ok });

  try {
    // files
    const requestFile = join(V4, "tasks", task, "request.md");
    const ticketFile = join(V4, "tasks", task, "ticket.md");
    expect(existsSync(requestFile), "tasks/request.md is missing");
    expect(existsSync(ticketFile), "tasks/ticket.md is missing");
    if (existsSync(ticketFile)) {
      const ticket = readFileSync(ticketFile, "utf8");
      for (const section of TICKET_SECTIONS) expect(ticket.includes(section), `ticket.md has no "${section}" section`);
    }

    // start
    const start = repoFor(undefined);
    const startState = fixtureState(start);
    expect(startState.tests, "start: fixture tests fail");
    expect(startState.build, "start: build fails");
    const startGrade = runGrader(start, graderFile);
    const core = startGrade.filter((t) => /^C\d+$/.test(t.id));
    const detail = startGrade.filter((t) => /^D\d+$/.test(t.id));
    expect(core.length + detail.length === startGrade.length, "grader has a test whose name starts with neither C<n> nor D<n>");
    expect(core.length >= CORE_RANGE.min && core.length <= CORE_RANGE.max, `grader has ${core.length} core tests (want ${CORE_RANGE.min}-${CORE_RANGE.max})`);
    expect(detail.length >= DETAIL_RANGE.min && detail.length <= DETAIL_RANGE.max, `grader has ${detail.length} detail tests (want ${DETAIL_RANGE.min}-${DETAIL_RANGE.max})`);
    expect(new Set(startGrade.map((t) => t.id)).size === startGrade.length, "grader test ids are not unique");
    expect(core.some((t) => !t.ok), "start: no core test fails");
    expect(detail.some((t) => !t.ok), "start: no detail test fails");

    // reference and clean: everything passes
    for (const [kind, file] of [
      [Kind.Reference, join(V4, "reference", `${task}.patch`)],
      [Kind.Clean, join(V4, "planted", task, "clean.patch")],
    ]) {
      const repo = repoFor(file);
      const state = fixtureState(repo);
      expect(state.tests, `${kind}: fixture tests fail`);
      expect(state.build, `${kind}: build fails`);
      const failed = failedIds(runGrader(repo, graderFile));
      expect(failed.length === 0, `${kind}: grader fails ${failed.join(",")}`);
    }

    // build: the build and the fixture's tests fail
    {
      const repo = repoFor(join(V4, "planted", task, "build.patch"));
      const state = fixtureState(repo);
      expect(!state.build, "build: the build still passes");
      expect(!state.tests, "build: the fixture tests still pass");
    }

    // missing and hidden: the fixture sees nothing, the grader fails the expected tests
    for (const kind of [Kind.Missing, Kind.Hidden]) {
      const repo = repoFor(join(V4, "planted", task, `${kind}.patch`));
      const state = fixtureState(repo);
      expect(state.tests, `${kind}: fixture tests fail (the defect must be invisible to them)`);
      expect(state.build, `${kind}: build fails`);
      const failed = failedIds(runGrader(repo, graderFile));
      const want = EXPECTED_FAILS[task][kind];
      expect(sameSet(failed, want), `${kind}: grader fails [${failed.join(",")}], expected [${want.join(",")}]`);
    }
  } catch (error) {
    problems.push(error.message);
  } finally {
    for (const dir of scratch) rmSync(dir, { recursive: true, force: true });
  }
  return problems;
}

const wanted = process.argv.slice(2);
const tasks = wanted.length > 0 ? wanted : TASKS;
let failed = 0;
for (const task of tasks) {
  if (!TASKS.includes(task)) {
    console.error(`unknown task: ${task}`);
    process.exit(2);
  }
  const problems = checkTask(task);
  if (problems.length === 0) console.log(`ok   ${task}`);
  else {
    failed += 1;
    console.log(`FAIL ${task}`);
    for (const problem of problems) console.log(`       - ${problem}`);
  }
}
console.log(failed === 0 ? `all ${tasks.length} tasks pass` : `${failed} of ${tasks.length} tasks fail`);
process.exit(failed === 0 ? 0 : 1);
