# Public Sentiment HQ — Automatic Project Rules

This repository powers the **Public Sentiment HQ** interactive org chart and multi-agent newsroom (`hpinilis10/Public-Sentiment-HQ`).

## Communication Style
- Explain changes in **plain, beginner-friendly English** and avoid unexplained technical jargon or acronyms.

## Repository Layout
- `index.html` — Live interactive drag-and-drop org chart dashboard (hosted at `https://hpinilis10.github.io/Public-Sentiment-HQ/`).
- `agents.config.json` — Master org chart state (every agent's `id`, `parentId`, `name`, `role`, `status`, `model`, `tools`, `prompt`, and `customCode`).
- `agents/<agent-id>/agent.md` — Dedicated plain-English specification for one agent (status, reporting line, direct reports, tools, and instructions).
- `agents/<agent-id>/handler.js` — Dedicated JavaScript code/abilities file for that agent.
- `reports/market-scanner/latest.md` & `reports/market-scanner/latest.json` — Daily 6:00 AM ET Polymarket & Kalshi top movers brief (overwritten fresh each morning; rolling 30-day archive in `reports/market-scanner/history/`). All downstream agents (Graph Agent, News Researcher, Lead Journalist, Fact-Checker, WordPress Publisher) should read from these shared files.
- `reports/graph-agent/latest.md`, `reports/graph-agent/latest.json`, `reports/graph-agent/index.html`, & `reports/graph-agent/charts/` — Daily live Polymarket & Kalshi charts (SVG, Retina PNG, and interactive WordPress HTML embeds with platform links) generated automatically each morning right after Market Scanner finishes. All downstream agents (News Researcher, Lead Journalist, Fact-Checker, WordPress Publisher) can attach these charts directly into daily articles.

## Working in a Dedicated Single-Agent Chat
When the user starts a chat focused on a specific agent (for example, titled or opened with **"Market Scanner"**, **"News Researcher"**, **"Lead Journalist"**, **"Fact-Checker"**, **"WordPress Publisher"**, or any custom agent added to `agents.config.json`):

1. **Load live state first:** Read `agents.config.json`, `agents/<agent-id>/agent.md`, and `agents/<agent-id>/handler.js` (and run `git pull` if needed) so you always have the latest hierarchy, status, and instructions saved from the dashboard.
2. **Focus on that agent:** Help the user edit that agent's plain-English instructions, tools, status, reporting line, or real abilities/code, and test its capabilities directly in chat.
3. **Keep GitHub & the Org Chart 100% in sync:** Whenever you change an agent's instructions, abilities, tools, status, model, custom code, or who it reports to (`parentId`), you **MUST** update:
   - `agents/<agent-id>/agent.md`
   - `agents/<agent-id>/handler.js` (whenever code/abilities change)
   - `agents.config.json` (matching the exact updated fields)
   - Any manager's `agents/<manager-id>/agent.md` whose **Direct Reports** list changed
4. **Save to GitHub:** Commit and push your changes to `main` on `hpinilis10/Public-Sentiment-HQ` so the live org chart dashboard reflects the updates automatically on next refresh.

## Adding or Removing an Agent
- **Adding a new agent:** Add its entry to `agents.config.json`, create `agents/<agent-id>/agent.md` and `agents/<agent-id>/handler.js`, refresh its manager's `agent.md` Direct Reports list, and push to `main`.
- **Changing reporting lines (`parentId`):** Prevent circular reporting loops, update `agents.config.json`, and regenerate the `Reports To` / `Direct Reports` lines in the affected `agents/<id>/agent.md` files.
