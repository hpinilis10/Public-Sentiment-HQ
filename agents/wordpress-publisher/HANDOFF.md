# WordPress Publisher — Chat Handoff (`wordpress-publisher`)

- **Last Updated:** 2026-12-14 | **Status:** `idle` | **Role:** CMS Packaging & Distribution
- **Reports To:** Lead Journalist (`lead-journalist`) | **Direct Reports:** None | **Configured Model:** `Gemini 2.5 Flash`

## Token-Saving Context Rule
Read **only** `agents/wordpress-publisher/HANDOFF.md`, `agents/wordpress-publisher/agent.md`, `agents/wordpress-publisher/handler.js`, and `"wordpress-publisher"` in `agents.config.json` first. **Skip** `index.html`, `reports/graph-agent/charts/*.html`, and other agents' large `.mjs` files unless directly needed.

## What Is Already Built & Working
- CMS packaging specification in `agents/wordpress-publisher/agent.md` with 4 of 5 tools active (`WordPress REST API`, `Yoast SEO & JSON-LD`, `Media Library & Alt-Text`, `Slack Editorial Webhook`; `X / Newsletter Auto-Post` is toggled OFF).
- **Code status:** `agents/wordpress-publisher/handler.js` is currently a `null` stub — live Gutenberg formatting and WordPress REST API posting are not implemented yet.

## Key Files & Upstream / Downstream Links
- **Agent files:** `agents/wordpress-publisher/agent.md`, `agents/wordpress-publisher/handler.js`
- **Upstream inputs available now:** Interactive chart `<iframe>` snippets and direct URLs in `reports/graph-agent/latest.json` & `latest.md`; market data in `reports/market-scanner/latest.json`.
- **Gate dependency:** Requires an `APPROVED` verdict from `fact-checker` before publishing.

## Key Decisions & Guardrails
- Never publish articles without a `Fact-Checker` `APPROVED` verdict — hold flagged drafts as **Pending Review**.
- Package verified copy into WordPress Gutenberg blocks with URL slug, SEO meta title (≤60 chars), meta description (≤155 chars), `NewsArticle` JSON-LD schema, and ticker/topic tags.

## Recommended Next Steps
1. Implement Gutenberg block + `NewsArticle` JSON-LD packager (e.g., `agents/wordpress-publisher/publisher.mjs` wired into `handler.js`) that embeds `reports/graph-agent/latest.json` chart iframes cleanly.
2. Wire WordPress REST API draft/publish calls using repository secrets (`WP_SITE_URL`, `WP_USERNAME`, `WP_APP_PASSWORD`) and update `agents.config.json`, `agent.md`, and this `HANDOFF.md` before pushing.
- Articles open directly with story text. The previous Interactive Market Terminal banner and telemetry heading are no longer inserted.
