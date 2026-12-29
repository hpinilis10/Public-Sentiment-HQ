# Fact-Checker — Chat Handoff (`fact-checker`)

- **Last Updated:** 2026-12-29 | **Status:** `completed` | **Role:** Standards & Verification Editor
- **Reports To:** Lead Journalist (`lead-journalist`) | **Direct Reports:** News Researcher (`news-researcher`), Article Writer (`article-writer`) | **Configured Model:** `Gemini 4 Neon (Medium)`

## Token-Saving Context Rule
Read **only** `agents/fact-checker/HANDOFF.md`, `agents/fact-checker/agent.md`, `agents/fact-checker/handler.js`, and `"fact-checker"` in `agents.config.json` first. **Skip** `index.html`, `reports/graph-agent/charts/*.html`, and other agents' large `.mjs` files unless directly needed.

## What Is Already Built & Working
- Runs live every morning in `scripts/run-morning-newsroom.mjs`, defaulting to `gemini-4-neon` at `medium` thinking effort (with automatic fallback if unavailable on a free-tier key or temporarily busy), paired with `agents/fact-checker/agent.md`.
- Verification rubric in `agents/fact-checker/agent.md` with all 4 tools active (`Primary Source Cross-Ref`, `Math & Delta Calculator`, `Quote Exact-Match Diff`, `Compliance & Legal Guard`).
- **Code status:** `agents/fact-checker/handler.js` is currently a `null` stub; live automated verification runs inside `scripts/run-morning-newsroom.mjs`.

## Key Files & Upstream / Downstream Links
- **Agent files:** `agents/fact-checker/agent.md`, `agents/fact-checker/handler.js`
- **Upstream data to cross-check:** `reports/market-scanner/latest.json`, `reports/graph-agent/latest.json`, and drafted articles/dossiers from `lead-journalist` / `news-researcher`.
- **Downstream gate:** `wordpress-publisher` will only publish items carrying an `APPROVED` verdict from this agent.

## Key Decisions & Guardrails
- Must audit every number, percentage, date, ticker, and verbatim quote against primary filings or official market payloads.
- Output a Verification Scorecard listing **Passed Checks**, **Minor Corrections**, and **Blocking Issues**; flag `NEEDS REVIEW` whenever any figure lacks primary attribution.

## Recommended Next Steps
1. Build an automated verification script (e.g., `agents/fact-checker/checker.mjs` wired into `handler.js`) that cross-checks drafted copy against `reports/market-scanner/latest.json` and `News Researcher` source tags, outputting `APPROVED` or `NEEDS_REVIEW` verdicts to `reports/fact-checker/latest.json` & `latest.md`.
2. Update `agents.config.json`, `agent.md`, and this `HANDOFF.md` (plus status when ready) before pushing.
