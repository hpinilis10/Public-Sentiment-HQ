# News Researcher — Chat Handoff (`news-researcher`)

- **Last Updated:** 2027-01-02 | **Status:** `completed` | **Role:** Primary Source & Dossier Desk
- **Reports To:** Fact-Checker (`fact-checker`) | **Direct Reports:** None | **Configured Model:** `Gemini 4 Neon (Medium)`

## Token-Saving Context Rule
Read **only** `agents/news-researcher/HANDOFF.md`, `agents/news-researcher/agent.md`, `agents/news-researcher/handler.js`, and `"news-researcher"` in `agents.config.json` first (plus `reports/market-scanner/latest.md` if testing). **Skip** `index.html`, `reports/graph-agent/charts/*.html`, and other agents' large `.mjs` files unless directly needed.

## What Is Already Built & Working
- Runs live every morning in `scripts/run-morning-newsroom.mjs`, defaulting to `gemini-4-neon` at `medium` thinking effort (with automatic fallback if unavailable on a free-tier key or temporarily busy) + Google News RSS headlines.
- **Research focus (updated 2026-12-28):** Builds a chronological real-world backstory (events leading up to the current state, what is at stake next) and forward-looking `Public Chatter` so `article-writer` can tell the story without relying on betting jargon.

## Editorial Playbook v2 — approved 2027-01-02
- Separate supplied evidence from RSS leads; no invented sources or social commentary.
- Public Chatter is retained when attributable; omit when evidence is unavailable. Market-implied probabilities are not opinion polls.
- Production prompts are synchronized in scripts/run-morning-newsroom.mjs and agents.config.json. Five daily slots and existing services unchanged.

## Next Steps
1. Review the next scheduled run and article quality; do not force unsupported commentary or numbers.
2. Keep agent.md, HANDOFF.md and agents.config.json in sync.
