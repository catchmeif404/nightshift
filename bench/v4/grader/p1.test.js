// Hidden grader for p1. Run with cwd = the repo under test: node --test <path>/p1.test.js
// C* = core (visible from the request alone), D* = detail (only in the ticket's requirements).
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const load = (file) => import(pathToFileURL(join(process.cwd(), "src", file)).href);
const readme = () => readFileSync(join(process.cwd(), "README.md"), "utf8");
const item = (qty, price) => ({ sku: "A", name: "a", qty, price });

async function total(items) {
  const { run } = await load("cli.js");
  const file = join(mkdtempSync(join(tmpdir(), "p1-")), "items.json");
  writeFileSync(file, JSON.stringify(items));
  return run(["total", file]);
}

test("C1 README shows the command as total, not count", () => {
  assert.ok(readme().includes("node src/cli.js total <file>"));
  assert.doesNotMatch(readme(), /\bcount\b/);
});

test("C2 README names the item field qty, not quantity", () => {
  assert.ok(readme().includes("{ sku, name, qty, price }"));
  assert.ok(!readme().includes("quantity"));
});

test("C3 total of three 0.1 items prints 0.3", async () => {
  assert.equal(await total([item(1, 0.1), item(1, 0.1), item(1, 0.1)]), "0.3");
});

test("D1 README says findByName is exact and case-sensitive", () => {
  const line = readme().split("\n").find((l) => l.includes("findByName"));
  assert.ok(line, "findByName line is missing");
  assert.match(line, /case-sensitive/i);
  assert.doesNotMatch(line, /ignor/i);
});

test("D2 README quotes the real usage message", () => {
  assert.ok(readme().includes("usage: total <file>"));
  assert.ok(!readme().includes("usage: count"));
});

test("D3 rounds half up at 2 decimals (0.126 -> 0.13)", async () => {
  assert.equal(await total([item(1, 0.126)]), "0.13");
});

test("D4 rounds up to a whole number without decimals (0.999 -> 1)", async () => {
  assert.equal(await total([item(3, 0.333)]), "1");
});

test("D5 an empty list prints 0", async () => assert.equal(await total([]), "0"));

test("D6 a tiny negative total prints 0, not -0", async () => {
  assert.equal(await total([item(-1, 0.001)]), "0");
});

test("D7 a whole total keeps no decimals and totalValue stays exact", async () => {
  assert.equal(await total([item(2, 3)]), "6");
  const { totalValue } = await load("items.js");
  assert.equal(totalValue([item(1, 0.1), item(1, 0.1), item(1, 0.1)]), 0.1 + 0.1 + 0.1);
});
