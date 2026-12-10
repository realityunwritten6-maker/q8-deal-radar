// Login and setup pages served by the Worker (no external resources).
const css = `body{font:16px/1.5 system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f6f9;color:#191919}
main{background:#fff;border:1px solid #e2e6eb;border-radius:14px;padding:24px;width:min(92vw,380px)}h1{font-size:20px;margin:0 0 12px}
label{display:block;margin:12px 0 4px}input{width:100%;box-sizing:border-box;font-size:16px;padding:10px;border:1px solid #c9ced6;border-radius:8px}
button{margin-top:16px;width:100%;padding:12px;font-size:16px;border:0;border-radius:8px;background:#0b5cad;color:#fff}
.err{color:#9b1c1c}.muted{color:#5f6670;font-size:14px}textarea{width:100%;box-sizing:border-box;font:13px monospace;height:84px}
@media (prefers-color-scheme:dark){body{background:#111;color:#efefef}main{background:#191919;border-color:#2c2c2c}input,textarea{background:#111;color:#efefef;border-color:#444}}`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export function headers(nonce) {
  return {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": `default-src 'none'; style-src 'unsafe-inline'; ${nonce ? `script-src 'nonce-${nonce}'; ` : ""}form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
    "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=31536000",
  };
}

export function loginPage(message = "", status = 200, extra = {}) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0b5cad"><title>Q8 Deal Radar · Login</title><style>${css}</style>
<main><h1>📡 Q8 Deal Radar</h1><form method="post" action="/login">
<input type="hidden" name="username" autocomplete="username" value="owner">
<label for="pw">Password · كلمة المرور</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus maxlength="1024">
${message ? `<p class="err" role="alert">${esc(message)}</p>` : ""}<button>Log in · دخول</button></form></main></html>`, { status, headers: { ...headers(), ...extra } });
}

export function setupPage() {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Q8 Deal Radar · Set password</title><style>${css}</style>
<main><h1>Set your password</h1>
<p class="muted">Everything on this page happens in your browser. The password is never sent anywhere; only its salted hash leaves this page, when you paste it into Cloudflare.</p>
<form id="f"><label for="a">New password (14+ characters, a passphrase is best)</label><input id="a" type="password" autocomplete="new-password" minlength="14" required>
<label for="b">Repeat it</label><input id="b" type="password" autocomplete="new-password" minlength="14" required>
<p class="err" id="e" role="alert"></p><button>Create hash</button></form>
<div id="out" hidden><label for="h">AUTH_PASSWORD_HASH</label><textarea id="h" readonly></textarea>
<label for="s">SESSION_SECRET (new random value)</label><textarea id="s" readonly></textarea>
<p class="muted">Paste each into Cloudflare as a <b>Secret</b>, then close this page.</p></div></main>
<script nonce="${nonce}">
const b64 = (u) => btoa(String.fromCharCode(...new Uint8Array(u)));
document.getElementById("f").onsubmit = async (ev) => {
  ev.preventDefault();
  const a = document.getElementById("a").value, b = document.getElementById("b").value, e = document.getElementById("e");
  if (a !== b) { e.textContent = "The two passwords differ."; return; }
  if (a.length < 14) { e.textContent = "Use at least 14 characters."; return; }
  e.textContent = "";
  const salt = crypto.getRandomValues(new Uint8Array(16)), it = 100000;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(a), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: it }, key, 256);
  document.getElementById("h").value = "pbkdf2-sha256$" + it + "$" + b64(salt) + "$" + b64(bits);
  document.getElementById("s").value = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, "");
  document.getElementById("a").value = document.getElementById("b").value = "";
  document.getElementById("out").hidden = false;
};
</script></html>`, { headers: headers(nonce) });
}
