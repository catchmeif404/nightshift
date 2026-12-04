import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { listKeys, readItem, writeItem } from "../src/store.js";

const tempDir = () => mkdtempSync(join(tmpdir(), "inv-"));

test("readItem reads <key>.json", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "bolt.json"), JSON.stringify({ sku: "A1", name: "Bolt", qty: 1, price: 2 }));
  assert.equal(readItem(dir, "bolt").sku, "A1");
});

test("writeItem then readItem", () => {
  const dir = tempDir();
  const item = { sku: "B2", name: "Nut", qty: 4, price: 0.25 };
  writeItem(dir, "nut", item);
  assert.deepEqual(readItem(dir, "nut"), item);
});

test("listKeys is sorted and only lists .json files", () => {
  const dir = tempDir();
  writeFileSync(join(dir, "b.json"), "{}");
  writeFileSync(join(dir, "a.json"), "{}");
  writeFileSync(join(dir, "notes.txt"), "x");
  assert.deepEqual(listKeys(dir), ["a", "b"]);
});
