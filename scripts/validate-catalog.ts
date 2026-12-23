import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import { CatalogItemSchema } from "@/types/room";

const catalogPath = resolve(process.cwd(), process.argv[2] ?? "public/catalog.uk-eu.json");

let raw: Buffer;
try {
  raw = readFileSync(catalogPath);
} catch {
  console.error(`catalog not found: ${catalogPath}`);
  process.exit(1);
}

let entries: unknown;
try {
  entries = JSON.parse(raw.toString("utf8"));
} catch {
  console.error(`catalog is not valid JSON: ${catalogPath}`);
  process.exit(1);
}
if (!Array.isArray(entries)) {
  console.error("catalog must be a JSON array");
  process.exit(1);
}

const gzipped = gzipSync(raw).length;
let failed = false;
const seen = new Set<string>();
const counts = new Map<string, number>();
for (const [i, entry] of entries.entries()) {
  const parsed = CatalogItemSchema.safeParse(entry);
  if (!parsed.success) {
    console.error(`entry ${i}: ${parsed.error.issues[0]?.message ?? "invalid"}`);
    failed = true;
    continue;
  }
  const item = parsed.data;
  if (seen.has(item.id)) {
    console.error(`duplicate id: ${item.id}`);
    failed = true;
  }
  seen.add(item.id);
  if (item.id.split(":")[0] !== item.retailer) {
    console.error(`retailer mismatch for ${item.id}: retailer=${item.retailer}`);
    failed = true;
  }
  counts.set(item.retailer, (counts.get(item.retailer) ?? 0) + 1);
}
if (gzipped >= 100 * 1024) {
  console.error(`gzipped size ${gzipped} bytes exceeds 100 KB`);
  failed = true;
}
for (const [retailer, count] of [...counts].sort()) console.log(`${retailer}: ${count}`);
console.log(`total: ${entries.length} entries, gzipped ${gzipped} bytes`);
if (failed) process.exit(1);
