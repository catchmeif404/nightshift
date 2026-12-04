title: Clearer error for a missing item file, and the sign of a negative price
---
Two small fixes: the message of `readItem` for a missing file, and `formatPrice` for negative amounts.

Requirements:
1. `readItem(dataDir, key)` on a missing file throws an `Error` with the message `item not found: <key>`, with the key exactly as it was passed.
2. That error keeps the property `code` equal to `"ENOENT"`.
3. Only a missing file is reworded. Every other failure passes through unchanged: a file with invalid JSON still fails with a `SyntaxError`, and a folder named `<key>.json` still fails with its own `EISDIR` error.
4. `formatPrice` puts the minus sign before the dollar sign: `-1.5` gives `-$1.50`, `-0.5` gives `-$0.50`.
5. An amount that rounds to zero is shown without a sign: `0` and `-0.004` both give `$0.00`.
6. Positive prices stay as they are, with no thousands separator: `1234.5` gives `$1234.50`.
7. Reading an existing item file works as before.

Deliverable: the changes in `src/store.js` and `src/items.js`, with tests in `test/store.test.js` and `test/items.test.js`.
Check: `npm test` and `npm run build` pass, including your new tests.
Out of scope: other error messages, other functions, a custom error class file, the README, adding dependencies.
