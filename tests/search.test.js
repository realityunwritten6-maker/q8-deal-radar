import { test } from "node:test";
import assert from "node:assert/strict";
import { Index, normalize, tokens, within } from "../docs/search.js";
import { shardOf } from "../docs/shard.js";

const docs = [
  ["Sony PlayStation 5 Slim Console", "gaming xcite"],
  ["Optimum Nutrition Gold Standard Whey Protein 2lb", "supplements sporter"],
  ["صدور دجاج طازجة 1 كجم", "groceries sultan"],
  ["Apple iPhone 18 Pro 256GB", "electronics xcite"],
  ["Red Bull Energy Drink 250ml", "energy akelny"],
];
const ix = new Index(docs);
const top = q => [...(ix.search(q) || new Map())].sort((a, b) => b[1] - a[1]).map(([d]) => d);

test("normalizes Arabic letter forms, diacritics and digits", () => {
  assert.equal(normalize("أَحْمَد ٢٥٠"), "احمد 250");
  assert.equal(normalize("مكتبة"), "مكتبه");
  assert.deepEqual(tokens("iPhone-18 Pro!"), ["iphone", "18", "pro"]);
});
test("edit distance with transpositions", () => {
  assert.ok(within("protien", "protein", 1));
  assert.ok(!within("prot", "protein", 2));
});
test("exact, prefix and multi-word", () => {
  assert.deepEqual(top("playstation"), [0]);
  assert.deepEqual(top("plays"), [0]);
  assert.deepEqual(top("iphone 18 pro"), [3]);
});
test("tolerates spelling mistakes", () => {
  assert.deepEqual(top("protien"), [1]);
  assert.deepEqual(top("iphnoe"), [3]);
  assert.deepEqual(top("playstaton"), [0]);
  assert.deepEqual(top("wey protein"), [1]);  // 3-letter typo
});
test("Arabic query finds English names and the reverse", () => {
  assert.deepEqual(top("ايفون"), [3]);
  assert.deepEqual(top("بروتين"), [1]);
  assert.deepEqual(top("chicken"), [2]);
  assert.deepEqual(top("دجاج"), [2]);
  assert.deepEqual(top("ريد بول"), [4]);
});
test("falls back to all-but-one words when nothing matches every word", () => {
  assert.deepEqual(top("whey protein zzzz"), [1]);
});
test("empty query returns null", () => assert.equal(ix.search("  "), null));
test("shards are stable and spread", () => {
  assert.equal(shardOf("xcite:546089"), shardOf("xcite:546089"));
  assert.equal(new Set(Array.from({ length: 500 }, (_, k) => shardOf("x:" + k))).size, 64);
});
test("searches 30,000 products quickly", () => {
  const words = ["samsung", "galaxy", "tv", "protein", "rice", "chicken", "shoes", "nike", "tent", "laptop", "gaming", "mouse", "دجاج", "رز"];
  const big = Array.from({ length: 30000 }, (_, k) => [`${words[k % 14]} ${words[(k * 7) % 14]} model${k} ${k % 500}gb`, "x"]);
  let t = performance.now(); const b = new Index(big); const build = performance.now() - t;
  t = performance.now(); for (const q of ["samsng galaxy", "protien", "lap", "nike shoes", "دجاج"]) b.search(q); const q5 = performance.now() - t;
  assert.ok(build < 3000 && q5 < 500, `build ${build}ms, 5 queries ${q5}ms`);
  console.log(`30k index ${build.toFixed(0)} ms, 5 queries ${q5.toFixed(0)} ms`);
});
