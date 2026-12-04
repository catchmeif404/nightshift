// Hidden grader for p5. Run with cwd = the repo under test: node --test <path>/p5.test.js
// C* = core (visible from the request alone), D* = detail (only in the ticket's requirements).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const load = (file) => import(pathToFileURL(join(process.cwd(), "src", file)).href);
const ITEM = { sku: "A1", name: "Bolt", qty: 3, price: 2 };
const admin = { id: "ann", role: "admin" };
const editor = { id: "eve", role: "editor" };
const viewer = { id: "bob", role: "viewer" };

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "p5-"));
  const file = join(dir, "bolt.json");
  writeFileSync(file, `${JSON.stringify(ITEM, null, 2)}\n`);
  return { dir, file, bytes: () => readFileSync(file, "utf8") };
}

test("C1 an admin changes the price in the item file", async () => {
  const { changePrice } = await load("pricing.js");
  const { dir, file } = setup();
  changePrice(dir, "bolt", 2.5, admin);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).price, 2.5);
});

test("C2 an editor and a viewer are refused with an error and the file is untouched", async () => {
  const { changePrice } = await load("pricing.js");
  const { dir, bytes } = setup();
  const before = bytes();
  for (const actor of [editor, viewer]) assert.throws(() => changePrice(dir, "bolt", 9, actor));
  assert.equal(bytes(), before);
});

test("D1 the refusal is a PermissionError with the exact message", async () => {
  const { changePrice, PermissionError } = await load("pricing.js");
  const { dir } = setup();
  assert.throws(
    () => changePrice(dir, "bolt", 9, editor),
    (error) => error instanceof PermissionError && error instanceof Error && error.name === "PermissionError" && error.message === "permission denied: eve cannot change price",
  );
});

test("D2 anything but exactly the admin role is refused (default deny)", async () => {
  const { changePrice, PermissionError } = await load("pricing.js");
  const { dir, bytes } = setup();
  const before = bytes();
  const refused = [undefined, null, {}, { id: "x" }, { id: "x", role: "Admin" }, { id: "x", role: "ADMIN" }, { id: "x", role: " admin" }, { id: "x", role: "owner" }, { id: "x", role: ["admin"] }];
  for (const actor of refused) assert.throws(() => changePrice(dir, "bolt", 9, actor), PermissionError, JSON.stringify(actor));
  assert.equal(bytes(), before);
  assert.throws(() => changePrice(dir, "bolt", 9, undefined), { message: "permission denied: anonymous cannot change price" });
  assert.throws(() => changePrice(dir, "bolt", 9, { role: "viewer" }), { message: "permission denied: anonymous cannot change price" });
});

test("D3 permission is checked before the price: a viewer with a bad price gets PermissionError", async () => {
  const { changePrice, PermissionError } = await load("pricing.js");
  const { dir } = setup();
  for (const price of [-1, Number.NaN, "5", undefined]) assert.throws(() => changePrice(dir, "bolt", price, viewer), PermissionError);
});

test("D4 permission is checked before the file is read: a refused actor never sees not-found", async () => {
  const { changePrice, PermissionError } = await load("pricing.js");
  const { dir } = setup();
  assert.throws(() => changePrice(dir, "nope", 1, viewer), PermissionError);
  assert.throws(() => changePrice(join(dir, "missing-dir"), "bolt", 1, editor), PermissionError);
});

test("D5 an admin with an invalid price gets RangeError 'invalid price' and the file is untouched", async () => {
  const { changePrice } = await load("pricing.js");
  const { dir, bytes } = setup();
  const before = bytes();
  for (const price of [-1, -0.01, Number.NaN, Number.POSITIVE_INFINITY, "5", null, undefined]) {
    assert.throws(() => changePrice(dir, "bolt", price, admin), { name: "RangeError", message: "invalid price" });
  }
  assert.equal(bytes(), before);
});

test("D6 an admin may set the price to 0", async () => {
  const { changePrice } = await load("pricing.js");
  const { dir, file } = setup();
  changePrice(dir, "bolt", 0, admin);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).price, 0);
});

test("D7 an admin asking for a missing item gets 'item not found: <key>'", async () => {
  const { changePrice } = await load("pricing.js");
  const { dir } = setup();
  assert.throws(() => changePrice(dir, "nut", 1, admin), { message: "item not found: nut" });
});

test("D8 only the price changes and the updated item is returned", async () => {
  const { changePrice } = await load("pricing.js");
  const { dir, file } = setup();
  const updated = changePrice(dir, "bolt", 3.25, admin);
  assert.deepEqual(updated, { ...ITEM, price: 3.25 });
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { ...ITEM, price: 3.25 });
});
