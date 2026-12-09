// Verifies the Cloudflare Access JWT that Access adds to every request it lets through.
// Defense in depth: even if a route were reachable without Access, the API refuses it.
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(b64u(s)));
let certCache = { at: 0, keys: [] };

export async function verifyAccess(request, env, fetchImpl = fetch) {
  const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
  const team = env.ACCESS_TEAM_DOMAIN; // e.g. yourteam.cloudflareaccess.com
  if (!jwt || !team || !env.ACCESS_AUD) return null;
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  let header, payload;
  try { header = json(parts[0]); payload = json(parts[1]); } catch { return null; }
  if (header.alg !== "RS256") return null;
  if (Date.now() - certCache.at > 3600e3 || !certCache.keys.some((k) => k.kid === header.kid)) {
    const r = await fetchImpl(`https://${team}/cdn-cgi/access/certs`);
    if (!r.ok) return null;
    certCache = { at: Date.now(), keys: (await r.json()).keys || [] };
  }
  const jwk = certCache.keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  const now = Date.now() / 1000;
  if (!ok || !(payload.exp > now) || (payload.nbf && payload.nbf > now + 60)) return null;
  if (payload.iss !== `https://${team}` || ![].concat(payload.aud).includes(env.ACCESS_AUD)) return null;
  if (env.ALLOWED_EMAIL && String(payload.email || "").toLowerCase() !== env.ALLOWED_EMAIL.toLowerCase()) return null;
  return payload;
}

export function resetCertCache() { certCache = { at: 0, keys: [] }; }
