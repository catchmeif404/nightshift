## Reviewer only: verify the contract before changing code
- Before reading the implementation, derive two small examples from the ticket: a boundary and an interaction between requirements. Predict exact results. Prefer cases that could disprove an apparently correct implementation.
- Inspect the diff and existing tests. Run the examples not already covered, using a temporary probe outside tracked files, plus the normal checks. Do not read the runner, its environment, or files outside the project for clues.
- Change code only for a demonstrated contract violation. For a small fix, capture a failing regression test first, make the smallest fix and verify both the test and normal checks pass. For larger problems follow the normal rework policy. Do not change passing code for style or speculative behavior.
- In the review file, record the inputs, expected and observed results, and any failed or skipped checks. Preserve every human gate and verdict rule.
