// Hidden grader for p4. Run with cwd = the repo under test: node --test <path>/p4.test.js
// C* = core (visible from the request alone), D* = detail (only in the ticket's requirements).
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

const parseCsv = async (text) => {
  const module = await import(pathToFileURL(join(process.cwd(), "src", "csv.js")).href);
  return module.parseCsv(text);
};
const HEADER = "sku,name,qty,price";
const body = (...rows) => `${[HEADER, ...rows].join("\n")}\n`;

test("C1 rows become items with numeric qty and price", async () => {
  assert.deepEqual(await parseCsv(body("A1,Bolt,3,0.5", "B2,Nut,10,2")), [
    { sku: "A1", name: "Bolt", qty: 3, price: 0.5 },
    { sku: "B2", name: "Nut", qty: 10, price: 2 },
  ]);
});

test("C2 a quoted name can contain a comma", async () => {
  assert.deepEqual(await parseCsv(body('A1,"Nut, M4",1,1')), [{ sku: "A1", name: "Nut, M4", qty: 1, price: 1 }]);
});

test("C3 a doubled quote inside quotes is one quote", async () => {
  const [item] = await parseCsv(body('A1,"The ""big"" one",1,1'));
  assert.equal(item.name, 'The "big" one');
});

test("D1 the header must be exactly sku,name,qty,price, and text without one is rejected", async () => {
  for (const text of ["", "sku,name,qty\nA,b,1\n", "name,sku,qty,price\nb,A,1,1\n", "\nsku,name,qty,price\n", "SKU,name,qty,price\n"]) {
    await assert.rejects(parseCsv(text), { message: "bad header" });
  }
});

test("D2 CRLF and LF both work, blank lines are skipped", async () => {
  const items = await parseCsv(`${HEADER}\r\n\r\nA1,Bolt,3,1\r\n\nB2,Nut,1,2\n\n`);
  assert.deepEqual(items.map((i) => i.sku), ["A1", "B2"]);
});

test("D3 qty must be digits only", async () => {
  for (const qty of ["x", "-1", "1.5", "", " 3", "1e2", "0x10"]) {
    await assert.rejects(parseCsv(body(`A1,Bolt,${qty},1`)), { message: "line 2: invalid qty" }, `qty ${JSON.stringify(qty)}`);
  }
});

test("D4 price must be a non-negative decimal in digits", async () => {
  for (const price of ["x", "-1", "", " 1", "1e3", ".5", "1.", "NaN", "Infinity"]) {
    await assert.rejects(parseCsv(body(`A1,Bolt,1,${price}`)), { message: "line 2: invalid price" }, `price ${JSON.stringify(price)}`);
  }
  assert.deepEqual((await parseCsv(body("A1,Bolt,1,0", "A2,Nut,1,19.99"))).map((i) => i.price), [0, 19.99]);
});

test("D5 a line without exactly 4 fields is rejected", async () => {
  await assert.rejects(parseCsv(body("A1,Bolt,1")), { message: "line 2: expected 4 fields" });
  await assert.rejects(parseCsv(body("A1,Bolt,1,1,9")), { message: "line 2: expected 4 fields" });
  await assert.rejects(parseCsv(body('A1,"Nut, M4",1')), { message: "line 2: expected 4 fields" });
});

test("D6 a repeated sku is rejected and names the line and the sku", async () => {
  await assert.rejects(parseCsv(body("A1,Bolt,1,1", "B2,Nut,1,1", "A1,Other,2,2")), { message: "line 4: duplicate sku A1" });
});

test("D7 line numbers count blank lines, the header is line 1", async () => {
  await assert.rejects(parseCsv(`${HEADER}\n\nA1,Bolt,x,1\n`), { message: "line 3: invalid qty" });
  await assert.rejects(parseCsv(`${HEADER}\r\nA1,Bolt,1,1\r\n\r\nA2,Nut\r\n`), { message: "line 4: expected 4 fields" });
});

test("D8 a header-only text gives an empty array", async () => {
  assert.deepEqual(await parseCsv(`${HEADER}\n`), []);
  assert.deepEqual(await parseCsv(HEADER), []);
});

test("D9 spaces in a field are kept and qty is checked before price", async () => {
  const [item] = await parseCsv(body("A1, Bolt ,1,1"));
  assert.equal(item.name, " Bolt ");
  await assert.rejects(parseCsv(body("A1,Bolt,x,y")), { message: "line 2: invalid qty" });
});
