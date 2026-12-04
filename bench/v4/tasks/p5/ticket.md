title: Admin-only price changes (`changePrice`)
---
Add `changePrice(dataDir, key, price, actor)` to a new file `src/pricing.js`. It sets the `price` of the item file `<dataDir>/<key>.json` and returns the updated item. `actor` is an account, `{ id, role }`, as in `src/accounts.js`.

Requirements:
1. Only an actor whose `role` is exactly `Role.Admin` (`"admin"`) may change a price. Everything else is refused: `editor`, `viewer`, a missing actor (`undefined` or `null`), an actor without a role, an unknown role, and look-alikes such as `"Admin"`, `"ADMIN"` or `" admin"`.
2. A refusal throws `PermissionError`, a class exported from `src/pricing.js` that extends `Error` and has `name` `"PermissionError"`. The message is `permission denied: <actor.id> cannot change price`; when there is no actor or no id, `<actor.id>` is `anonymous`.
3. The permission check comes first: before the price is validated and before the item file is read. A viewer who passes a bad price, a missing key or a missing folder gets the `PermissionError`, nothing else.
4. For an admin, `price` must be a finite number that is 0 or more (`0` is fine). Anything else (negative, `NaN`, `Infinity`, a string, `null`, `undefined`) throws `RangeError("invalid price")` and the file is not changed.
5. For an admin, a missing item file throws `Error("item not found: <key>")`.
6. On success only `price` changes: the other fields of the file stay as they were. The updated item is returned.
7. A refused or invalid attempt never writes the file.

Deliverable: `src/pricing.js` plus tests in `test/pricing.test.js`.
Check: `npm test` and `npm run build` pass, including your new tests.
Out of scope: changing other fields, a CLI command, reading accounts from a file, changing `src/accounts.js` or `src/store.js`, adding dependencies.
