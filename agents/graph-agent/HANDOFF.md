# Graph Agent — Chat Handoff (`graph-agent`)

- **Last Updated:** 2027-01-02 | **Status:** `completed` | **Role:** Live Market Chart & Visual Data Desk
- **Reports To:** Lead Journalist (`lead-journalist`) | **Direct Reports:** None | **Configured Model:** `Gemini 2.5 Flash`

## Token-Saving Context Rule
Read **only** `agents/graph-agent/HANDOFF.md`, `agents/graph-agent/agent.md`, `agents/graph-agent/handler.js`, and `"graph-agent"` in `agents.config.json` first. **Critical token warning:** `grapher.mjs` is ~87 KB and `reports/graph-agent/charts/story-1..5-embed.html` are 56–282 KB each — **never** load full chart HTML files into chat, and search `grapher.mjs` by function or line range.

## What Is Already Built & Working
- **Full automated Node 22 chart engine** in `agents/graph-agent/grapher.mjs` (exported via `handler.js`, runnable with `node agents/graph-agent/grapher.mjs`).
- Triggered automatically every morning after Market Scanner inside `.github/workflows/market-scanner-daily.yml` and standalone via `.github/workflows/graph-agent.yml`.
- Pulls live 24H/7D/30D histories from Polymarket & Kalshi (no API keys), merges matching cross-platform outcome names (`New York J` → `New York Jets`, `Los Angeles R` → `Los Angeles Rams`), refreshes live odds in-browser, and includes a Hypothetical Bet & Payout Calculator.
- **Tools:** All 5 attached tools active.

## Key Files & Upstream / Downstream Links
- **Code & workflows:** `agents/graph-agent/grapher.mjs`, `agents/graph-agent/handler.js`, `.github/workflows/graph-agent.yml`, `.github/workflows/market-scanner-daily.yml`
- **Upstream input:** `reports/market-scanner/latest.json`
- **Outputs (overwritten daily):** `reports/graph-agent/charts/story-1-embed.html`..`story-5-embed.html`, `reports/graph-agent/index.html`, `reports/graph-agent/latest.json`, `reports/graph-agent/latest.md`

## Key Decisions & Guardrails
- **Interactive HTML charts only** — strictly **no SVG or PNG images**.
- Each embed includes 3 views (*Top Mover: Polymarket vs. Kalshi*, *Polymarket All Options*, *Kalshi All Options*), 24H/7D/30D toggles, hover tooltips, options filter/search, and direct links to both platforms.

## Editorial chart v2
- Responsive full-range probability chart, compact editorial header, readable venue quotes and source/status note, payout calculator hidden; historical ranges no longer silently substitute another range.
- Existing published embeds are not rewritten by this change; next scheduled graph generation uses v2. Review mobile and desktop live embeds after the scheduled run.

## Cross-exchange integrity
- Secondary markets with different exact outcome wording are excluded from generated charts. Same wording is not proof of equivalent settlement rules.

## Recommended Next Steps
1. Adjust chart styling, WordPress `<iframe>` sizing/responsiveness, or outcome-matching edge cases in targeted sections of `grapher.mjs` as needed.
2. Wire `lead-journalist` and `wordpress-publisher` to consume `reports/graph-agent/latest.json` embed snippets automatically, and update this `HANDOFF.md` before pushing.

Existing numbered chart URLs keep their contract IDs and stored points. The shared chart player shows live, closed, or snapshot status per venue and reports its height to the parent article.
