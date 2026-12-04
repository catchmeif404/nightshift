title: Store prices as whole cents and migrate old item files
---
Item files change format. Old files hold `{ "sku", "name", "qty", "price" }` with `price` in dollars (a number, and no `priceCents`). New files hold `{ "sku", "name", "qty", "priceCents" }` with `priceCents` a whole number (and no `price`). Existing data must not be lost.

Requirements:
1. `writeItem(dataDir, key, item)` takes an item with `price` in dollars and writes the new format, with the fields in the order `sku`, `name`, `qty`, `priceCents`, formatted as before (2-space JSON and a trailing newline). `priceCents` is `Math.round(price * 100)`: rounded, not cut off (`19.99` gives `1999`, `1.15` gives `115`, `0.07` gives `7`).
2. `readItem(dataDir, key)` returns `{ sku, name, qty, price }` for a new file, with `price` equal to `priceCents / 100` (`1999` gives `19.99`, `5` gives `0.05`). A file in the old format is returned as before.
3. `migrateDir(dataDir)` rewrites every old-format `.json` file in the folder to the new format and returns `{ migrated, skipped }`: `migrated` is the number of files rewritten (`0` for an empty folder), `skipped` is an array (see requirement 6).
4. Before a file is rewritten, its original content is copied byte for byte to `<key>.json.bak`. An existing `.bak` file is never overwritten (the data file is still migrated).
5. A file that is already in the new format is not touched and gets no `.bak`. Running `migrateDir` a second time migrates nothing.
6. A file that is not valid JSON (an empty file included), or that matches neither format (no price, a `price` that is not a number, a JSON value that is not an object), is left exactly as it is, gets no `.bak`, and its file name (`<key>.json`) is listed in `skipped`, sorted by key. The other files are still migrated.
7. Only files whose names end in `.json` are looked at. Other files, folders and `.bak` files are ignored.

Deliverable: the changes in `src/store.js` (`writeItem`, `readItem`, new `migrateDir`) plus tests in `test/store.test.js`.
Check: `npm test` and `npm run build` pass, including your new tests.
Out of scope: changing the item shape that callers see (`price` in dollars stays), deleting `.bak` files, a CLI command, other modules, adding dependencies.
