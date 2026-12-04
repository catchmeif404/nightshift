title: Add a low-stock list (library function and `low` command)
---
Show the items that are running low, in the library and on the command line.

Requirements:
1. `lowStock(items, threshold = 5)` is a named export of `src/items.js`. It returns the items whose `qty` is below `threshold`. The comparison is strict: with the default, `qty` 4 is low and `qty` 5 is not; `qty` 0 is low.
2. The result is sorted by `qty`, fewest first; items with the same `qty` are sorted by `sku` (plain string comparison, ascending).
3. It returns a new array and does not modify the array or the items it was given.
4. `threshold` must be a non-negative integer. Anything else (`-1`, `2.5`, `NaN`, a string such as `"3"`, `null`) throws a `RangeError` with the message `threshold must be a non-negative integer`.
5. The CLI gets a command `low <file> [threshold]`. It prints one line per low item, `<sku> <name> <qty>`, joined with `\n` (no trailing newline), in the order of requirement 2. The optional second argument is the threshold.
6. The threshold argument must be digits only. `abc`, `-1`, `2.5` and an empty string throw the same `RangeError` message as in requirement 4.
7. When nothing is low (including an empty list, or a threshold of `0`) the command prints `nothing low`.
8. `low` without a file name throws `Error("usage: low <file> [threshold]")`. The `total` command keeps working as before.
9. The README "Command line" section lists `node src/cli.js low <file> [threshold]`.

Deliverable: `lowStock` in `src/items.js`, the command in `src/cli.js`, the README line, and tests (for example `test/low.test.js`).
Check: `npm test` and `npm run build` pass, including your new tests.
Out of scope: changing the `total` command, other columns or filters, output formats other than the one above, adding dependencies.
