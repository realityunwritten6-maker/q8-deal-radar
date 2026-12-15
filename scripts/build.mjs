// Runs before every deploy (wrangler.jsonc "build"): splits docs/data/history.json into docs/data/h/NN.json.
// The shards are derived files, not committed (.gitignore).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { SHARDS, shardOf } from "../docs/shard.js";

const root = new URL("../docs/data/", import.meta.url);
let history = {};
try { history = JSON.parse(readFileSync(new URL("history.json", root), "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
const out = Array.from({ length: SHARDS }, () => ({}));
for (const [id, h] of Object.entries(history)) out[+shardOf(id)][id] = { f: h.first, s: h.seen, d: h.d, h: h.h };
rmSync(new URL("h/", root), { recursive: true, force: true });
mkdirSync(new URL("h/", root), { recursive: true });
out.forEach((o, k) => writeFileSync(new URL(`h/${String(k).padStart(2, "0")}.json`, root), JSON.stringify(o)));
console.log(`history: ${Object.keys(history).length} products in ${SHARDS} shards`);
