# Public Sentiment HQ

An interactive **drag-and-drop AI Newsroom Org Chart** paired with dedicated per-agent folders on GitHub so you can organize your hierarchy visually and edit/test each agent in its own Antigravity chat while keeping everything automatically synced.

## Live Dashboard
Open the interactive org chart in any browser:
**https://hpinilis10.github.io/Public-Sentiment-HQ/**

## Features
- **3-Zone Drag-and-Drop Org Chart**:
  - Drag onto the **left or right side** of another agent to place it on the **same level** (or reorder siblings).
  - Drag onto the **center** of another agent to make it **report underneath** that manager.
  - Drag onto the top **Public Sentiment HQ** banner to make it **Top-Level**.
- **Dedicated Folder for Every Agent** (`agents/<agent-id>/`):
  - `agent.md` — Plain-English instructions, status, model, attached tools, who it reports to, and who reports to it.
  - `handler.js` — Optional custom JavaScript code/abilities for that agent.
  - `HANDOFF.md` — Concise session handoff & next-steps log created automatically for every new and existing agent so fresh Antigravity chats resume without burning extra tokens.
- **One-Click Multi-File Save to GitHub**: Clicking **Save to GitHub** in the dashboard creates a single clean commit updating `agents.config.json` **and** every agent's own `agents/<agent-id>/agent.md`, `handler.js`, and new `HANDOFF.md` files automatically (while preserving existing handoff logs).
- **Per-Agent Antigravity Chats**: Every agent card has a **Copy Chat Kickoff** button inside its side drawer. Open a **New Chat** in your **Public Sentiment HQ** project, paste it, and `AGENTS.md` automatically tells Antigravity to read `HANDOFF.md` first and sync that exact agent's files without wasting tokens on unrelated code.

## Repository Structure
- `index.html` — Live interactive org chart dashboard.
- `agents.config.json` — Master org chart index (loaded automatically when you open the live dashboard).
- `AGENTS.md` — Automatic project rules loaded by Antigravity in every chat inside this project.
- `agents/<agent-id>/agent.md`, `handler.js`, & `HANDOFF.md` — Individual specification, code, and session handoff files for each agent.

### SEO verification
The morning newsroom writes approved articles to WordPress using Yoast SEO's registered REST fields. It preserves permanent article URLs and links to those URLs from the site. The dynamic article reader and other utility pages remain available but are marked noindex. The daily workflow then checks each published article's public URL, robots directives, canonical URL, SEO title/description, article structured data, and membership in the existing Yoast and Jetpack sitemaps. Warnings are recorded in `reports/newsroom/latest.json`, `reports/newsroom/latest.md`, and the GitHub Actions summary; publishing is not repeated to fix a warning.

- Tests (no network or publishing): `node --test tests/seo.test.mjs`
- Read-only live audit (does not change reports): `node scripts/check-published-seo.mjs --check-only`
- The audit does not request indexing or guarantee search placement. Google chooses when to index eligible pages.
