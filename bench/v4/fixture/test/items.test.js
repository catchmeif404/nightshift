import assert from "node:assert/strict";
import { test } from "node:test";
import { findByName, formatPrice, totalValue } from "../src/items.js";

const items = [
  { sku: "A1", name: "Bolt", qty: 10, price: 0.5 },
  { sku: "B2", name: "Nut", qty: 4, price: 0.25 },
];

test("totalValue", () => assert.equal(totalValue(items), 6));
test("findByName", () => assert.equal(findByName(items, "Nut")?.sku, "B2"));
test("findByName is exact", () => assert.equal(findByName(items, "nut"), undefined));
test("formatPrice", () => assert.equal(formatPrice(1.5), "$1.50"));
