// Hidden grader for p3. Run with cwd = the repo under test: node --test <path>/p3.test.js
// C* = core (visible from the request alone), D* = detail (only in the ticket's requirements).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const load = (file) => import(pathToFileURL(join(process.cwd(), "src", file)).href);
const it = (sku, qty) => ({ sku, name: `n${sku}`, qty, price: 1 });
const skus = (items) => items.map((i) => i.sku);

async function low(items, ...args) {
  const { run } = await load("cli.js");
  const file = join(mkdtempSync(join(tmpdir(), "p3-")), "items.json");
  writeFileSync(file, JSON.stringify(items));
  return run(["low", file, ...args]);
}

test("C1 low lists the items with fewer than 5 as '<sku> <name> <qty>' lines", async () => {
  assert.equal(await low([it("A", 1), it("B", 20), it("C", 3)]), "A nA 1\nC nC 3");
});

test("C2 an item with exactly 5 is not low, one with 0 is", async () => {
  assert.equal(await low([it("A", 0), it("B", 5)]), "A nA 0");
});

test("D1 lowStock is exported from items.js with a default threshold of 5 and takes another one", async () => {
  const { lowStock } = await load("items.js");
  assert.deepEqual(skus(lowStock([it("A", 4), it("B", 5), it("C", 9)])), ["A"]);
  assert.deepEqual(skus(lowStock([it("A", 4), it("B", 5), it("C", 9)], 10)), ["A", "B", "C"]);
  assert.deepEqual(lowStock([it("A", 0)], 0), []);
});

test("D2 lowStock sorts by qty, then sku", async () => {
  const { lowStock } = await load("items.js");
  assert.deepEqual(skus(lowStock([it("C", 2), it("B", 1), it("A", 2), it("D", 0)])), ["D", "B", "A", "C"]);
});

test("D3 lowStock returns a new array and does not touch its input", async () => {
  const { lowStock } = await load("items.js");
  const input = [it("B", 3), it("A", 1), it("C", 0)];
  const copy = structuredClone(input);
  const out = lowStock(input);
  assert.notEqual(out, input);
  assert.deepEqual(input, copy);
});

test("D4 lowStock rejects a threshold that is not a non-negative integer", async () => {
  const { lowStock } = await load("items.js");
  for (const bad of [-1, 2.5, Number.NaN, "3", null]) {
    assert.throws(() => lowStock([], bad), { name: "RangeError", message: "threshold must be a non-negative integer" });
  }
});

test("D5 the CLI takes a threshold as a second argument", async () => {
  assert.equal(await low([it("A", 1), it("B", 9), it("C", 12)], "10"), "A nA 1\nB nB 9");
  assert.equal(await low([it("A", 1)], "0"), "nothing low");
});

test("D6 the CLI rejects a threshold that is not digits only", async () => {
  for (const bad of ["abc", "-1", "2.5", ""]) {
    await assert.rejects(low([it("A", 1)], bad), { name: "RangeError", message: "threshold must be a non-negative integer" });
  }
});

test("D7 the CLI prints 'nothing low' when nothing is low", async () => {
  assert.equal(await low([it("A", 50)]), "nothing low");
  assert.equal(await low([]), "nothing low");
});

test("D8 low without a file is a usage error, total still works", async () => {
  const { run } = await load("cli.js");
  assert.throws(() => run(["low"]), { message: "usage: low <file> [threshold]" });
  const file = join(mkdtempSync(join(tmpdir(), "p3-")), "items.json");
  writeFileSync(file, JSON.stringify([{ sku: "A", name: "a", qty: 2, price: 3 }]));
  assert.equal(run(["total", file]), "6");
});

test("D9 README lists the low command", () => {
  assert.ok(readFileSync(join(process.cwd(), "README.md"), "utf8").includes("low <file> [threshold]"));
});
