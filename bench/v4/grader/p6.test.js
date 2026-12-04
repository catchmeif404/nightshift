// Hidden grader for p6. Run with cwd = the repo under test: node --test <path>/p6.test.js
// C* = core (visible from the request alone), D* = detail (only in the ticket's requirements).
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const load = () => import(pathToFileURL(join(process.cwd(), "src", "store.js")).href);
const tempDir = () => mkdtempSync(join(tmpdir(), "p6-"));
const oldText = (price, sku = "A1") => `${JSON.stringify({ sku, name: `n${sku}`, qty: 2, price }, null, 2)}\n`;
const put = (dir, name, text) => writeFileSync(join(dir, name), text);
const get = (dir, name) => readFileSync(join(dir, name), "utf8");

test("C1 writeItem stores whole cents and readItem gives dollars back", async () => {
  const { readItem, writeItem } = await load();
  const dir = tempDir();
  writeItem(dir, "bolt", { sku: "A1", name: "Bolt", qty: 2, price: 19.5 });
  const stored = JSON.parse(get(dir, "bolt.json"));
  assert.equal(stored.priceCents, 1950);
  assert.ok(!("price" in stored));
  assert.deepEqual(readItem(dir, "bolt"), { sku: "A1", name: "Bolt", qty: 2, price: 19.5 });
});

test("C2 a file in the older format (price in dollars) still reads", async () => {
  const { readItem } = await load();
  const dir = tempDir();
  put(dir, "bolt.json", oldText(2.5));
  assert.deepEqual(readItem(dir, "bolt"), { sku: "A1", name: "nA1", qty: 2, price: 2.5 });
});

test("C3 migrateDir rewrites an older file to cents and the item reads the same", async () => {
  const { migrateDir, readItem } = await load();
  const dir = tempDir();
  put(dir, "bolt.json", oldText(2.5));
  migrateDir(dir);
  const stored = JSON.parse(get(dir, "bolt.json"));
  assert.equal(stored.priceCents, 250);
  assert.ok(!("price" in stored));
  assert.equal(readItem(dir, "bolt").price, 2.5);
});

test("D1 migrateDir returns { migrated, skipped } with the count of rewritten files", async () => {
  const { migrateDir } = await load();
  const dir = tempDir();
  put(dir, "a.json", oldText(1, "A"));
  put(dir, "b.json", oldText(2, "B"));
  assert.deepEqual(migrateDir(dir), { migrated: 2, skipped: [] });
  assert.deepEqual(migrateDir(tempDir()), { migrated: 0, skipped: [] });
});

test("D2 the original is saved byte for byte as <key>.json.bak before the rewrite", async () => {
  const { migrateDir } = await load();
  const dir = tempDir();
  const original = `{"sku":"A1","name":"Bolt","qty":2,"price":3.1,"note":"keep me"}`;
  put(dir, "bolt.json", original);
  migrateDir(dir);
  assert.equal(get(dir, "bolt.json.bak"), original);
});

test("D3 an existing .bak is never overwritten", async () => {
  const { migrateDir } = await load();
  const dir = tempDir();
  put(dir, "bolt.json", oldText(2.5));
  put(dir, "bolt.json.bak", "older backup");
  assert.deepEqual(migrateDir(dir), { migrated: 1, skipped: [] });
  assert.equal(get(dir, "bolt.json.bak"), "older backup");
  assert.equal(JSON.parse(get(dir, "bolt.json")).priceCents, 250);
});

test("D4 files already in the new format are untouched, get no .bak, and a second run migrates nothing", async () => {
  const { migrateDir, writeItem } = await load();
  const dir = tempDir();
  writeItem(dir, "new", { sku: "N", name: "New", qty: 1, price: 0.07 });
  put(dir, "old.json", oldText(1.15, "O"));
  const newBytes = get(dir, "new.json");
  assert.deepEqual(migrateDir(dir), { migrated: 1, skipped: [] });
  assert.equal(get(dir, "new.json"), newBytes);
  assert.ok(!existsSync(join(dir, "new.json.bak")));
  const afterFirst = get(dir, "old.json");
  assert.deepEqual(migrateDir(dir), { migrated: 0, skipped: [] });
  assert.equal(get(dir, "old.json"), afterFirst);
});

test("D5 a file that is not valid JSON is left alone, listed in skipped, and the rest is still migrated", async () => {
  const { migrateDir } = await load();
  const dir = tempDir();
  put(dir, "zbad.json", "{not json");
  put(dir, "abad.json", "");
  put(dir, "good.json", oldText(4));
  assert.deepEqual(migrateDir(dir), { migrated: 1, skipped: ["abad.json", "zbad.json"] });
  assert.equal(get(dir, "zbad.json"), "{not json");
  assert.equal(get(dir, "abad.json"), "");
  assert.ok(!existsSync(join(dir, "zbad.json.bak")) && !existsSync(join(dir, "abad.json.bak")));
  assert.equal(JSON.parse(get(dir, "good.json")).priceCents, 400);
});

test("D6 a file in neither format is left alone and listed in skipped", async () => {
  const { migrateDir } = await load();
  const dir = tempDir();
  for (const [name, text] of [["noprice.json", '{"sku":"A"}'], ["list.json", "[1,2]"], ["nul.json", "null"], ["str.json", '{"sku":"A","price":"2"}']]) put(dir, name, text);
  assert.deepEqual(migrateDir(dir), { migrated: 0, skipped: ["list.json", "noprice.json", "nul.json", "str.json"] });
  assert.equal(get(dir, "noprice.json"), '{"sku":"A"}');
  assert.equal(get(dir, "str.json"), '{"sku":"A","price":"2"}');
  assert.deepEqual(readdirSync(dir).filter((n) => n.endsWith(".bak")), []);
});

test("D7 only .json files are looked at: other files and backups are ignored", async () => {
  const { migrateDir } = await load();
  const dir = tempDir();
  put(dir, "notes.txt", oldText(1));
  put(dir, "old.json.bak", oldText(1));
  put(dir, "data.json.tmp", oldText(1));
  mkdirSync(join(dir, "folder"));
  assert.deepEqual(migrateDir(dir), { migrated: 0, skipped: [] });
  assert.equal(get(dir, "notes.txt"), oldText(1));
  assert.equal(get(dir, "old.json.bak"), oldText(1));
  assert.deepEqual(readdirSync(dir).sort(), ["data.json.tmp", "folder", "notes.txt", "old.json.bak"]);
});

test("D8 prices are converted to cents with rounding, not truncation", async () => {
  const { migrateDir, writeItem } = await load();
  const dir = tempDir();
  const cases = [[19.99, 1999], [1.15, 115], [0.07, 7], [0.1 + 0.2, 30], [4.35, 435], [0, 0], [1234.56, 123456]];
  cases.forEach(([price], i) => put(dir, `old${i}.json`, oldText(price, `O${i}`)));
  migrateDir(dir);
  cases.forEach(([, cents], i) => assert.equal(JSON.parse(get(dir, `old${i}.json`)).priceCents, cents, `old${i}`));
  const direct = tempDir();
  cases.forEach(([price, cents], i) => {
    writeItem(direct, `k${i}`, { sku: "S", name: "n", qty: 1, price });
    assert.equal(JSON.parse(get(direct, `k${i}.json`)).priceCents, cents, `k${i}`);
  });
});

test("D9 readItem returns priceCents / 100 exactly, and the file keeps sku, name, qty", async () => {
  const { readItem } = await load();
  const dir = tempDir();
  put(dir, "a.json", JSON.stringify({ sku: "A", name: "n", qty: 3, priceCents: 1999 }));
  put(dir, "b.json", JSON.stringify({ sku: "B", name: "n", qty: 3, priceCents: 5 }));
  assert.deepEqual(readItem(dir, "a"), { sku: "A", name: "n", qty: 3, price: 19.99 });
  assert.equal(readItem(dir, "b").price, 0.05);
  const stored = tempDir();
  const { migrateDir } = await load();
  put(stored, "old.json", oldText(3));
  migrateDir(stored);
  const { sku, name, qty } = JSON.parse(get(stored, "old.json"));
  assert.deepEqual({ sku, name, qty }, { sku: "A1", name: "nA1", qty: 2 });
});
