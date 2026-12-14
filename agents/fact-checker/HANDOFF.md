# Fact-Checker — Chat Handoff (`fact-checker`)

- **Last Updated:** 2026-12-14 | **Status:** `needs_review` | **Role:** Standards & Verification Editor
- **Reports To:** Lead Journalist (`lead-journalist`) | **Direct Reports:** None | **Configured Model:** `Gemini 2.5 Pro`

## Token-Saving Context Rule
Read **only** `agents/fact-checker/HANDOFF.md`, `agents/fact-checker/agent.md`, `agents/fact-checker/handler.js`, and `"fact-checker"` in `agents.config.json` first. **Skip** `index.html`, `reports/graph-agent/charts/*.html`, and other agents' large `.mjs` files unless directly needed.

## What Is Already Built & Working
- Verification rubric in `agents/fact-checker/agent.md` with all 4 tools active (`Primary Source Cross-Ref`, `Math & Delta Calculator`, `Quote Exact-Match Diff`, `Compliance & Legal Guard`).
- **Code status:** `agents/fact-checker/handler.js` is currently a `null` stub — automated verification logic is not built yet. Current status is `needs_review` from initial dashboard state.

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
