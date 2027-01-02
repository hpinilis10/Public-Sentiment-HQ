# Market Scanner — Chat Handoff (`market-scanner`)

- **Last Updated:** 2027-01-02 | **Status:** `completed` | **Role:** Prediction Market & Real-Time Signal Desk
- **Reports To:** Lead Journalist (`lead-journalist`) | **Direct Reports:** None | **Configured Model:** `Gemini 2.5 Flash`

## Token-Saving Context Rule
Read **only** `agents/market-scanner/HANDOFF.md`, `agents/market-scanner/agent.md`, `agents/market-scanner/categories.json`, `agents/market-scanner/handler.js`, and `"market-scanner"` in `agents.config.json` first. **Note:** `scanner.mjs` is ~51 KB — search it with line ranges or grep instead of reading the whole file; **skip** `index.html`, `reports/graph-agent/charts/*.html`, and unrelated agent `.mjs` files.

## What Is Already Built & Working
- **Full automated Node 22 scanner** in `agents/market-scanner/scanner.mjs` (exported through `handler.js` and runnable directly via `node agents/market-scanner/scanner.mjs`).
- Scans public Polymarket (`gamma-api.polymarket.com`) and Kalshi (`external-api.kalshi.com` / `api.elections.kalshi.com`) feeds with **no API keys required**.
- **Scheduled daily GitHub Action:** `.github/workflows/market-scanner-daily.yml` runs daily at 6:00 AM ET (`10:00`/`11:00 UTC` with `America/New_York` hour check), commits `reports/market-scanner/`, and chains `node agents/graph-agent/grapher.mjs`.
- **Dashboard tools:** 5 of 6 active (`Social Sentiment Pulse` is toggled OFF).

## Key Files & Upstream / Downstream Links
- **Code & config:** `agents/market-scanner/scanner.mjs`, `agents/market-scanner/categories.json`, `agents/market-scanner/handler.js`, `.github/workflows/market-scanner-daily.yml`
- **Outputs (overwritten daily):** `reports/market-scanner/latest.json`, `reports/market-scanner/latest.md`, and rolling 30-day archive `reports/market-scanner/history/YYYY-MM-DD.md`
- **Downstream readers:** `graph-agent`, `news-researcher`, `lead-journalist`, `fact-checker`, `wordpress-publisher`

## Key Decisions & Guardrails
- Picks **Top 5 distinct moving markets** across Politics, Culture, Finance, Tech, and Sports (`categories.json`: max 2/category, min 2/platform), flagging unusual 24h volume or 7+ pt odds swings while skipping live in-progress sports games.
- Calls out the Top Mover option plus **all active options**, and attaches a side-by-side Polymarket ↔ Kalshi comparison only when normalized question/outcome and known UTC end-day match, with valid prices. Fuzzy similarity alone cannot establish equivalence. Matches are explicitly provisional until settlement terms are verified.

## Recommended Next Steps
1. Review the next scheduled run; inspect withheld and accepted candidates before relaxing the conservative gate. Test threshold operators, deadlines, differing subjects and invalid quotes.
2. Optionally implement `Social Sentiment Pulse` (currently OFF) if social signal weighting is desired; update `agents.config.json`, `agent.md`, and this `HANDOFF.md` before pushing.
