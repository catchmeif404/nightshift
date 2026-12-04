import assert from "node:assert/strict";
import { test } from "node:test";
import { Role, findAccount } from "../src/accounts.js";

const accounts = [
  { id: "ann", role: Role.Admin },
  { id: "bob", role: Role.Viewer },
];

test("findAccount", () => assert.equal(findAccount(accounts, "bob")?.role, "viewer"));
test("findAccount of an unknown id", () => assert.equal(findAccount(accounts, "zed"), undefined));
