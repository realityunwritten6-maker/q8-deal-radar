# BCHAM commercial preview
Independent of the private Q8 Deal Radar. Do not deploy docs/ or import its JSON/config into this public site.
## Run locally
Generate an empty, truthful catalogue: python catalog.py export --db /tmp/bcham.sqlite
Then python -m http.server 8080 --directory site (from bcham/).
## Grow coverage
35 candidate sources are not active integrations. For each retailer obtain written commercial permission or a licensed affiliate/feed agreement, verify display/storage/refresh rights and record approval_ref and allowed hosts in retailers.json. Only then set status approved. Import authorized CSV with python catalog.py ingest RETAILER feed.csv --db /private/catalog.sqlite. Export after every daily refresh. Keep source feeds and database outside public hosting. Never publish energy drink promotions, personal watchlists, bank-linked profiles or receipts. No scraping bypasses.
Targets: 50,000 fresh offers across 25 approved retailers, prioritizing grocery staples, household, electronics, beauty and baby. Measure distinct SKUs, availability, coverage by category, price accuracy and duplicates; do not equate offers with distinct products.
## Preview
Arabic-first bilingual search, price drops based on observations, in-stock and budget filters, exact-variant comparison, local saved list and shopping basket. Placeholder typographic mascot, not the approved Instagram asset. No accounts or external tracking; no automatic notifications yet. The catalogue is empty until authorized feeds arrive.
## Before production
Automate authorized feed refresh, add full-snapshot deletion and freshness checks, verify images and translations, shard/paginate catalogue for 50k offers, run mobile performance and accessibility tests, add consent-based alerts, and deploy only site/ to a separate public project. Keep old Worker unchanged. No live deployment in this branch.

## Coupon catalogue
The Coupons view is independent of the authorized product catalogue: see `site/coupons.js`. The assigned Mumzworld code (DCMnetwork, campaign 1387) permits coupon promotion, not unrestricted product-feed harvesting. Do not mark a retailer approved for product ingestion on this basis. Public merchant codes link directly to the retailer, with no other affiliate’s tracking links. Source checked dates are not checkout tests; `reviewBy` is a conservative internal recheck date, after which a code is hidden until reverified. Refresh the DCM My Coupons list and merchant coupon sources before these dates; remove recycled or withdrawn codes immediately. Do not claim a code is working without a checkout test. Show affiliate disclosure for BCHAM codes. Before adding Mumzworld products, obtain a licensed Kuwait product feed with display, storage, refresh and image rights and obtain permitted delivery method/schema; record its approval separately in retailers.json.
