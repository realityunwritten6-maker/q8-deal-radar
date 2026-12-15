import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { T } from "../docs/i18n.js";

const app = readFileSync(new URL("../docs/app.js", import.meta.url), "utf8");
test("English and Arabic have the same keys", () => {
  assert.deepEqual(Object.keys(T.ar).filter((k) => !(k in T.en)), []);
  assert.deepEqual(Object.keys(T.en).filter((k) => !(k in T.ar)), []);
});
test("every key the app uses exists", () => {
  const used = new Set([...app.matchAll(/\bt\("([a-z_0-9A-Z]+)"/g)].map((m) => m[1]));
  for (const m of app.matchAll(/t\((?:[^()]*\?\s*)?"([a-z_]+)"\s*:\s*"([a-z_]+)"/g)) { used.add(m[1]); used.add(m[2]); }  // t(cond ? "a" : "b")
  const dyn = { c_: ["electronics", "gaming", "energy", "supplements", "groceries", "protein_food", "clothing", "outdoor", "gym", "restaurants", "other"],
    v_: ["genuine_low", "genuine", "minor", "insufficient_history", "unconfirmed", "misleading", "none"], fl_: ["was_never_charged", "was_not_seen_yet", "raised_before_sale", "permanent_sale", "implausible", "pack_size_unverified", "price_outlier"],
    sort_: ["rel", "best", "cheap", "disc", "new", "drop"], ch_: ["dropped", "new", "raised", "expired", "unchanged"], chx_: ["dropped", "new", "raised", "expired"],
    per_: ["kg", "L", "serving", "piece"], conf_: ["low", "medium", "high"], r_: ["1m", "3m", "6m", "1y", "all"], sg_: ["cat", "brand", "store"], th_: ["system", "light", "dark"] };
  for (const [p, xs] of Object.entries(dyn)) for (const x of xs) used.add(p + x);
  for (const v of dyn.v_) used.add("vx_" + v);
  const missing = [...used].filter((k) => !(k in T.en) && k.length > 1 && !k.endsWith("_") && !["name", "focus", "lang", "prefs", "tab", "use", "div", "bank", "deals"].includes(k));
  assert.deepEqual(missing, []);
});
