"""Verify that Cloudflare Access protects production AND preview/per-deployment URLs of the Pages project.

Usage: python scripts/check_access.py <project-name> [custom-domain]
Passes only when every URL answers like Access does for a signed-out visitor: a redirect to
<team>.cloudflareaccess.com, or 401/403. Any 200, 404 or other answer means the URL is not behind Access.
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
    req = urllib.request.Request(url, headers={"User-Agent": "q8-deal-radar-access-check"})
    try:
        r = opener.open(req, timeout=30)
        return r.status, r.headers.get("Location", "")
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Location", "")


def protected(status, location):
    host = urllib.parse.urlsplit(location).netloc
    return (status in (301, 302, 303, 307) and host.endswith(".cloudflareaccess.com")) or status in (401, 403)


def urls(project, domain=None):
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
            ok = protected(status, loc)
        except Exception as e:  # DNS failure etc. counts as not verified
            status, loc, ok = type(e).__name__, "", False
        bad += not ok
        print(f"{'PROTECTED' if ok else 'NOT PROTECTED'}  {status}  {u}  {loc[:80]}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
