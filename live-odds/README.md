# Live odds feed

The WordPress ticker, Market Pulse and category views check published public market quotes every 45 seconds while the page is visible. Article chart embeds use the same feed and keep their own contract URLs. The newsroom's article text, volume, and reported changes are publication snapshots.

Deploy the read-only Worker from the repository root with `npx wrangler deploy --config live-odds/wrangler.toml`. In the GitHub repository's **Settings → Secrets and variables → Actions → Variables**, set `LIVE_ODDS_FEED_URL` to the worker's HTTPS URL ending in `/quotes`. The page deploy and graph workflows read that variable. After merging to the publishing branch, run **Graph Agent — Generate Live Market Charts** to publish the updated chart configuration and **Deploy WordPress Site Redesign** to refresh the pages if the scheduled workflows haven't run yet.

The endpoint accepts only public event IDs and returns quotes cached for up to 45 seconds at the edge. It requires no model or exchange credentials. Without an endpoint configured, the browser can refresh Polymarket directly and displays snapshots for Kalshi. Legacy numbered embeds are kept for existing WordPress links. A post that predates the current numbered chart's contract needs its old embed relinked to the correct contract.

Test the Worker locally with `npx wrangler dev --config live-odds/wrangler.toml`. The page builder takes `LIVE_ODDS_FEED_URL` from the environment when testing against a local feed. WordPress write credentials can be omitted for a local template build.

## Existing WordPress articles

After the refreshed chart HTML is available on GitHub Pages, run `node scripts/resize-existing-article-charts.mjs` to list existing articles with chart frames that need updating. Run it with `--apply` and the existing WordPress application credentials to add the resizing listener and increase the initial frame height. The script preserves chart URLs and checks the article for concurrent edits before applying the change. New articles receive the listener from the publisher.
