# mini-inventory

A tiny inventory library and command line tool. No dependencies.

## Command line

    node src/cli.js count <file>

Prints the total value (qty x price) of the items in `<file>`, a JSON array of items, rounded to 2 decimals.
Without a file name it fails with `usage: count <file>`.

## Items

An item is `{ sku, name, quantity, price }`.

## Library

- `totalValue(items)`: the sum of qty x price.
- `findByName(items, name)`: the first item whose name equals `name`, ignoring case.
- `formatPrice(price)`: a price as text, for example `$1.50`.
- `readItem(dataDir, key)`, `writeItem(dataDir, key, item)`, `listKeys(dataDir)`: item files, one `<dataDir>/<key>.json` per item.
- `Role`, `findAccount(accounts, id)`: accounts have an `id` and a `role` (`viewer`, `editor` or `admin`).

## Tests

    npm test

`npm run build` loads every module in `src/` and fails on a syntax error or a missing import.
