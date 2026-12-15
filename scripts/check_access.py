"""Verify that the site's login protects production AND preview URLs.

Usage: python scripts/check_access.py <pages-project-name | worker host like q8-deal-radar.you.workers.dev> [custom-domain]
Passes only when every URL answers like the login does for a signed-out visitor: a redirect to this
site's /login (or to <team>.cloudflareaccess.com), or 401/403. Any 200, 404 or other answer means the URL is open,
except a 404 on a workers.dev preview URL (preview URLs switched off: nothing is served there).
Run daily by .github/workflows/daily.yml; exit code 1 opens a security issue.
"""
import secrets
import sys
import urllib.error
import urllib.parse
import urllib.request


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def probe(url):
    opener = urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(url, headers={"User-Agent": "q8-deal-radar-access-check", "Accept": "text/html"})
    try:
        r = opener.open(req, timeout=30)
        return r.status, r.headers.get("Location", "")
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Location", "")


def protected(status, location):
    loc = urllib.parse.urlsplit(location)
    to_login = loc.netloc.endswith(".cloudflareaccess.com") or (not loc.netloc and loc.path == "/login")
    return (status in (301, 302, 303, 307) and to_login) or status in (401, 403)


def urls(project, domain=None):
    if project.endswith(".workers.dev"):  # Worker: <name>.<account>.workers.dev; previews are <alias>-<name>.<account>.workers.dev
        out = [f"https://{project}{p}" for p in ("/", "/data/latest.json", "/data/history.json", "/data/catalog.json", "/data/changes.json", "/data/h/00.json", "/api/watchlist", "/api/prices", "/api/prefs")]
        out += [f"https://{secrets.token_hex(4)}-{project}/", f"https://preview-{project}/data/latest.json"]
        return out + ([f"https://{domain}/", f"https://{domain}/data/latest.json"] if domain else [])
    base = f"{project}.pages.dev"
    out = [
        f"https://{base}/",                                   # production
        f"https://{base}/data/latest.json",                   # production data
        f"https://{base}/api/watchlist",                      # API
        f"https://{base}/api/prices",                         # your in-store prices
        f"https://{secrets.token_hex(4)}.{base}/",           # any per-deployment hash URL (wildcard)
        f"https://preview.{base}/",                           # a branch preview alias
        f"https://preview.{base}/data/latest.json",           # preview data
    ]
    if domain:
        out += [f"https://{domain}/", f"https://{domain}/data/latest.json"]
    return out


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    bad = 0
    for u in urls(argv[1], argv[2] if len(argv) > 2 else None):
        try:
            status, loc = probe(u)
            preview = u.split("/")[2].endswith("-" + argv[1])  # workers.dev preview URL, not the main host
            ok = protected(status, loc) or (status == 404 and preview)
        except Exception as e:  # DNS failure etc. counts as not verified
            status, loc, ok = type(e).__name__, "", False
        bad += not ok
        print(f"{'PROTECTED' if ok else 'NOT PROTECTED'}  {status}  {u}  {loc[:80]}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
