# WordPress Publisher — Chat Handoff (`wordpress-publisher`)

- **Last Updated:** 2027-01-02 | **Status:** `completed` | **Role:** CMS Packaging & Distribution
- **Reports To:** Lead Journalist (`lead-journalist`) | **Direct Reports:** None | **Configured Model:** `Gemini 2.5 Flash`

## Token-Saving Context Rule
Read **only** `agents/wordpress-publisher/HANDOFF.md`, `agents/wordpress-publisher/agent.md`, `agents/wordpress-publisher/handler.js`, and `"wordpress-publisher"` in `agents.config.json` first. **Skip** `index.html`, `reports/graph-agent/charts/*.html`, and other agents' large `.mjs` files unless directly needed.

## What Is Already Built & Working
- CMS packaging specification in `agents/wordpress-publisher/agent.md` with 4 of 5 tools active (`WordPress REST API`, `Yoast SEO & JSON-LD`, `Media Library & Alt-Text`, `Slack Editorial Webhook`; `X / Newsletter Auto-Post` is toggled OFF).
- The handler formats Gutenberg blocks, attaches featured media, and submits drafts or approved posts through the WordPress REST API. File photos receive linked credits. Generated illustrations receive an AI disclosure.

## Key Files & Upstream / Downstream Links
- **Agent files:** `agents/wordpress-publisher/agent.md`, `agents/wordpress-publisher/handler.js`
- **Upstream inputs available now:** Interactive chart `<iframe>` snippets and direct URLs in `reports/graph-agent/latest.json` & `latest.md`; market data in `reports/market-scanner/latest.json`.
- **Gate dependency:** Requires an `APPROVED` verdict from `fact-checker` before publishing.

## Key Decisions & Guardrails
- Never publish articles without a `Fact-Checker` `APPROVED` verdict — hold flagged drafts as **Pending Review**.
- Package verified copy into WordPress Gutenberg blocks with a stable WordPress permalink, SEO title (≤60 chars), description (≤155 chars), and `NewsArticle` structured data.
- Articles open directly with story text. The previous Interactive Market Terminal banner and telemetry heading are no longer inserted.

New chart embeds use a taller initial height and accept resize messages from the project chart host only. Existing native WordPress articles need the updated chart block to resize automatically.

## SEO publishing safeguards — 2026-12-28
- `seo.mjs` writes Yoast 29+ registered WordPress REST fields separately from content. Confirms saved values; permission or network warnings do not create duplicate posts.
- Published articles use the confirmed WordPress permalink as canonical; keep existing published slugs. Drafts remain non-public.
- `scripts/deploy-flow-preview.mjs` links markets and reader cards to real article URLs and sets Yoast noindex on the four search/duplicate utility pages. Keep the functional reader; do not point public article links to it.
- `scripts/check-published-seo.mjs` checks public HTML, robots directives, canonical, metadata, article schema and both live sitemaps; daily run records warnings in newsroom JSON/Markdown and Actions summary. No indexing API or paid service.
- Run `node --test tests/seo.test.mjs` (mocked, no writes) and `node scripts/check-published-seo.mjs --check-only` (read-only live check). Use next normal newsroom run to verify new metadata; never rerun live publishing just to test SEO.

## Newsletter funnel — 2027-01-02
- Native article footer links to `/subscribe/`; shared site templates use that verified route. Jetpack custom signup is revealed only after provider form validation, with a visible native fallback. No confirmed signups inferred from attempt events; newsletter auto-post remains off.
- SEO checks now distinguish non-200 responses from missing metadata and fetch sequentially. Run `node --test tests/newsletter.test.mjs` before deployment. Verify mobile opt-in and delivery using a controlled email before launch.
