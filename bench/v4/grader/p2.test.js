// Hidden grader for p2. Run with cwd = the repo under test: node --test <path>/p2.test.js
// C* = core (visible from the request alone), D* = detail (only in the ticket's requirements).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const load = (file) => import(pathToFileURL(join(process.cwd(), "src", file)).href);
const tempDir = () => mkdtempSync(join(tmpdir(), "p2-"));

test("C1 readItem of a missing file says item not found: <key>", async () => {
  const { readItem } = await load("store.js");
  assert.throws(() => readItem(tempDir(), "bolt"), { message: "item not found: bolt" });
});

test("C2 formatPrice puts the minus sign first: -1.5 -> -$1.50", async () => {
  const { formatPrice } = await load("items.js");
  assert.equal(formatPrice(-1.5), "-$1.50");
});

test("D1 the not-found error still has code ENOENT and is an Error", async () => {
  const { readItem } = await load("store.js");
  assert.throws(() => readItem(tempDir(), "bolt"), (error) => error instanceof Error && error.code === "ENOENT");
});

test("D2 the key is shown as given, without changes", async () => {
  const { readItem } = await load("store.js");
  assert.throws(() => readItem(tempDir(), "Big Bolt"), { message: "item not found: Big Bolt" });
});

test("D3 a file that is not valid JSON still fails as a SyntaxError", async () => {
  const { readItem } = await load("store.js");
  const dir = tempDir();
  writeFileSync(join(dir, "bad.json"), "{nope");
  assert.throws(() => readItem(dir, "bad"), SyntaxError);
});

test("D4 other read errors are not turned into not found (a directory named x.json)", async () => {
  const { readItem } = await load("store.js");
  const dir = tempDir();
  mkdirSync(join(dir, "x.json"));
  assert.throws(
    () => readItem(dir, "x"),
    (error) => error.code === "EISDIR" && !/item not found/.test(error.message),
  );
});

test("D5 formatPrice of 0 and of a negative amount that rounds to zero has no sign", async () => {
  const { formatPrice } = await load("items.js");
  assert.equal(formatPrice(0), "$0.00");
  assert.equal(formatPrice(-0.004), "$0.00");
});

test("D6 formatPrice of a small negative amount and of a large positive one", async () => {
  const { formatPrice } = await load("items.js");
  assert.equal(formatPrice(-0.5), "-$0.50");
  assert.equal(formatPrice(1234.5), "$1234.50");
});

test("D7 readItem and formatPrice of normal input are unchanged", async () => {
  const { readItem } = await load("store.js");
  const { formatPrice } = await load("items.js");
  const dir = tempDir();
  writeFileSync(join(dir, "bolt.json"), JSON.stringify({ sku: "A1", name: "Bolt", qty: 1, price: 2 }));
  assert.deepEqual(readItem(dir, "bolt"), { sku: "A1", name: "Bolt", qty: 1, price: 2 });
  assert.equal(formatPrice(1.5), "$1.50");
});
