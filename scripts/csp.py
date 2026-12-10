"""Writes docs/_headers (Cloudflare Pages security headers). The CSP pins the dashboard's one inline script by hash,
so re-run this after editing index.html:  python3 scripts/csp.py   (a unit test fails if you forget)."""
import base64, hashlib, os, re

DOCS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs")


def headers():
    page = open(os.path.join(DOCS, "index.html"), encoding="utf8").read()
    hashes = " ".join("'sha256-%s'" % base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()
                      for s in re.findall(r"<script>(.*?)</script>", page, re.S))
    csp = ("default-src 'self'; "
           f"script-src 'self' {hashes} 'wasm-unsafe-eval'; "  # wasm: the on-device receipt OCR
           "style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; connect-src 'self'; worker-src 'self'; "
           "manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
    return ("/*\n"
            f"  Content-Security-Policy: {csp}\n"
            "  X-Content-Type-Options: nosniff\n"
            "  X-Frame-Options: DENY\n"
            "  Referrer-Policy: no-referrer\n"
            "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()\n"
            "  Strict-Transport-Security: max-age=31536000\n"
            "  Cross-Origin-Opener-Policy: same-origin\n"
            "/data/*\n"
            "  Cache-Control: no-cache\n")


if __name__ == "__main__":
    open(os.path.join(DOCS, "_headers"), "w", encoding="utf8").write(headers())
    print("wrote docs/_headers")
