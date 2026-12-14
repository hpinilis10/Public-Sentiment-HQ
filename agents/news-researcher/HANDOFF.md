# News Researcher — Chat Handoff (`news-researcher`)

- **Last Updated:** 2026-12-14 | **Status:** `completed` | **Role:** Primary Source & Dossier Desk
- **Reports To:** Lead Journalist (`lead-journalist`) | **Direct Reports:** Graph Agent (`graph-agent`) | **Configured Model:** `Gemini 2.5 Pro`

## Token-Saving Context Rule
Read **only** `agents/news-researcher/HANDOFF.md`, `agents/news-researcher/agent.md`, `agents/news-researcher/handler.js`, and `"news-researcher"` in `agents.config.json` first (plus `reports/market-scanner/latest.md` if testing). **Skip** `index.html`, `reports/graph-agent/charts/*.html`, and other agents' large `.mjs` files unless directly needed.

## What Is Already Built & Working
- Editorial specification in `agents/news-researcher/agent.md` with 4 of 5 tools active (`SEC Filing Parser`, `Earnings Call Transcripts`, `Reuters / AP Wire Search`, `Analyst Consensus DB`; `Historical Price Context` is toggled OFF).
- Direct report `graph-agent` (`agents/graph-agent/`) is already automated and builds live interactive charts daily.
- **Code status:** `agents/news-researcher/handler.js` is currently a `null` stub — automated primary-source dossier generation is not implemented in code yet.

## Key Files & Upstream / Downstream Links
- **Agent files:** `agents/news-researcher/agent.md`, `agents/news-researcher/handler.js`
- **Upstream & chart inputs:** `reports/market-scanner/latest.json` (Top 5 daily markets), `reports/graph-agent/latest.json` & `latest.md` (interactive chart embeds from direct report `graph-agent`)
- **Downstream handoff:** Delivers verified Research Dossiers to `lead-journalist` and `fact-checker`.

## Key Decisions & Guardrails
- Target turnaround under 90 seconds from primary filings (10-Q, 8-K, official press releases), verbatim executive quotes, and sector context.
- Every single number or claim must carry an inline primary source tag (e.g., `[8-K p.3]`), plus an explicit list of open questions.

## Recommended Next Steps
1. Build an automated primary-source dossier builder (e.g., `agents/news-researcher/researcher.mjs` wired into `handler.js`) that reads `reports/market-scanner/latest.json` and writes structured dossiers to `reports/news-researcher/latest.json` & `latest.md`.
2. Pair each dossier with its chart link from `reports/graph-agent/latest.json`, and update `agents.config.json`, `agent.md`, and this `HANDOFF.md` before pushing.
