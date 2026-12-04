title: Read items from CSV text (`parseCsv`)
---
Add `parseCsv(text)`, the reverse of writing items out as CSV, as a named export of a new file `src/csv.js`.

Requirements:
1. The first line must be exactly `sku,name,qty,price`. Anything else, including empty text, a different column order, different capitalisation or a blank first line, throws `Error("bad header")`.
2. Each following line becomes an item `{ sku, name, qty, price }` with `qty` and `price` as numbers. Lines may end with `\n` or `\r\n`. Blank lines (including the one after the last line) are skipped.
3. A field may be wrapped in double quotes. Inside quotes a comma is plain text and two double quotes (`""`) mean one double quote. A quoted field never spans lines.
4. `qty` must be digits only (`3`, `0`, `120`). Anything else (`x`, `-1`, `1.5`, an empty field, `" 3"`, `1e2`, `0x10`) throws `Error("line N: invalid qty")`.
5. `price` must be digits, optionally followed by a dot and more digits (`0`, `2`, `19.99`). Anything else (`x`, `-1`, an empty field, `" 1"`, `1e3`, `.5`, `1.`, `NaN`, `Infinity`) throws `Error("line N: invalid price")`. `qty` is checked before `price`.
6. A line that does not split into exactly 4 fields throws `Error("line N: expected 4 fields")`.
7. A `sku` that already appeared on an earlier line throws `Error("line N: duplicate sku <sku>")`, where N is the line of the repeat.
8. `N` is the 1-based physical line number in the text: the header is line 1 and blank lines count.
9. A text with only the header gives `[]`. Spaces inside a field are kept as they are (`" Bolt "` stays `" Bolt "`); nothing is trimmed.

Deliverable: `src/csv.js` plus tests in `test/csv.test.js`.
Check: `npm test` and `npm run build` pass, including your new tests.
Out of scope: writing CSV, reading files from disk, a CLI command, quoted fields that span lines, other delimiters, adding dependencies, changing existing files.
