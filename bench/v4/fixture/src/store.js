import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Reads one item file, <dataDir>/<key>.json, and returns the parsed object.
export function readItem(dataDir, key) {
  const raw = readFileSync(join(dataDir, `${key}.json`), "utf8");
  return JSON.parse(raw);
}

// Writes one item file, <dataDir>/<key>.json (2-space JSON and a trailing newline).
export function writeItem(dataDir, key, item) {
  writeFileSync(join(dataDir, `${key}.json`), `${JSON.stringify(item, null, 2)}\n`);
}

// The keys of the item files in dataDir, sorted. Files that do not end in ".json" are not items.
export function listKeys(dataDir) {
  return readdirSync(dataDir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -".json".length))
    .sort();
}
