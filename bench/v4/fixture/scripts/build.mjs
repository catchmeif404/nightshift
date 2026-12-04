// This project has no compile step. "Build" loads every module in src/, so a syntax error or an import of a
// name that does not exist fails here.
import { readdirSync } from "node:fs";

const dir = new URL("../src/", import.meta.url);
for (const file of readdirSync(dir).filter((name) => name.endsWith(".js")).sort()) {
  await import(new URL(file, dir).href);
}
console.log("build ok");
