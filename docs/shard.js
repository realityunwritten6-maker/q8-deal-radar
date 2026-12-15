// Price history is split into 64 files so a product page loads ~1/64 of it. Shared by the build script and the app.
export const SHARDS = 64;
export function shardOf(id) {
  let h = 0x811c9dc5;  // FNV-1a
  for (let k = 0; k < id.length; k++) h = Math.imul(h ^ id.charCodeAt(k), 0x01000193) >>> 0;
  return String(h % SHARDS).padStart(2, "0");
}
