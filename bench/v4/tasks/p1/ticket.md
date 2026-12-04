title: Fix the README and round the printed total
---
The README does not match the code, and `total` prints floating-point noise.

Requirements:
1. The README "Command line" section shows the command as `node src/cli.js total <file>`. The word `count` appears nowhere in the README.
2. The README says an item is `{ sku, name, qty, price }`. The word `quantity` appears nowhere in the README.
3. The README line for `findByName` says the match is exact and case-sensitive (it must not say it ignores case).
4. The README names the real usage message: `usage: total <file>`.
5. `total` prints the sum rounded to 2 decimals with trailing zeros dropped: three items of 0.1 print `0.3`, 0.126 prints `0.13`, 0.999 prints `1`, a total of 6 prints `6`. An empty list prints `0`. A total that rounds to zero prints `0`, never `-0`.
6. Rounding is for printing only: `totalValue` in `src/items.js` still returns the exact sum.

Deliverable: the corrected `README.md`, the change in `src/cli.js`, and a test for the rounding in `test/cli.test.js`.
Check: `npm test` and `npm run build` pass, including your new test.
Out of scope: new commands, restructuring the README, changing `src/items.js`, adding dependencies.
