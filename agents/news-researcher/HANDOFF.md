# News Researcher — Chat Handoff (`news-researcher`)

- **Last Updated:** 2026-12-29 | **Status:** `completed` | **Role:** Primary Source & Dossier Desk
- **Reports To:** Fact-Checker (`fact-checker`) | **Direct Reports:** None | **Configured Model:** `Gemini 4 Neon (Medium)`

## Token-Saving Context Rule
Read **only** `agents/news-researcher/HANDOFF.md`, `agents/news-researcher/agent.md`, `agents/news-researcher/handler.js`, and `"news-researcher"` in `agents.config.json` first (plus `reports/market-scanner/latest.md` if testing). **Skip** `index.html`, `reports/graph-agent/charts/*.html`, and other agents' large `.mjs` files unless directly needed.

## What Is Already Built & Working
- Runs live every morning in `scripts/run-morning-newsroom.mjs`, defaulting to `gemini-4-neon` at `medium` thinking effort (with automatic fallback if unavailable on a free-tier key or temporarily busy) + Google News RSS headlines.
- **Research focus (updated 2026-12-28):** Builds a chronological real-world backstory (events leading up to the current state, what is at stake next) and forward-looking `Public Chatter` so `article-writer` can tell the story without relying on betting jargon.

## Key Decisions & Guardrails
- Every factual claim must be verified and linked to identifiable primary/news sources; unverified social theories belong strictly in `Public Chatter`.

## Next Steps
1. Monitor the next 6:00 AM ET run of `scripts/run-morning-newsroom.mjs` to confirm dossiers supply rich timeline context.
2. Keep `agents.config.json`, `agents/news-researcher/agent.md`, and this `HANDOFF.md` updated (under ~35 lines) before pushing.
