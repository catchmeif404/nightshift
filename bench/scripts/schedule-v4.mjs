// Seeded random order of the cells of the fourth comparison (TK-513). Usage: node schedule-v4.mjs [seed=513] [tasks=p1,...,p6]
// 72 task runs: per task C0, C1, N-opus, N-sonnet x 3 repeats. 96 reviews: per task x 4 changes (build, missing, hidden, clean)
// x 2 reviewers (opus, sonnet) x 2 repeats. Same seed gives the same order. Ids are r4-001... in run order (they do not reveal the target).
import { Defect4, Kind4, Reviewer4, TASKS_V4, Target4 } from "./common.mjs";
import { mulberry32 } from "./schedule-v2.mjs";

export const DEFAULT_SEED_V4 = 513;
export const RUN_REPEATS_V4 = 3;
export const REVIEW_REPEATS_V4 = 2;

export function schedule(seed = DEFAULT_SEED_V4, tasks = TASKS_V4) {
  const rand = mulberry32(seed);
  const cells = [
    ...tasks.flatMap((task) => Object.values(Target4).flatMap((target) => Array.from({ length: RUN_REPEATS_V4 }, () => ({ kind: Kind4.Run, task, target })))),
    ...tasks.flatMap((task) => Object.values(Defect4).flatMap((defect) => Object.values(Reviewer4).flatMap((reviewer) => Array.from({ length: REVIEW_REPEATS_V4 }, () => ({ kind: Kind4.Review, task, defect, reviewer }))))),
  ];
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  return cells.map((c, i) => ({ ...c, id: `r4-${String(i + 1).padStart(3, "0")}` }));
}

// The command-line arguments of run-v4.mjs for one cell.
export function argsFor(cell) {
  return cell.kind === Kind4.Run ? [Kind4.Run, cell.task, cell.target, cell.id] : [Kind4.Review, cell.task, cell.defect, cell.reviewer, cell.id];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const seed = Number(process.argv[2] ?? DEFAULT_SEED_V4);
  const tasks = process.argv[3] === undefined ? TASKS_V4 : process.argv[3].split(",");
  for (const c of schedule(seed, tasks)) console.log(`${c.id} ${argsFor(c).join(" ")}`);
}
