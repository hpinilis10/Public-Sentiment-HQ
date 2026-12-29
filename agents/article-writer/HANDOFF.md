# Article Writer — Chat Handoff (`article-writer`)

- **Last Updated:** 2026-12-29 | **Status:** `completed` | **Role:** Journalist
- **Reports To:** Fact-Checker (`fact-checker`) | **Direct Reports:** None | **Configured Model:** `Gemini 4 Neon (Medium)`

## Token-Saving Context Rule
Read **only** `agents/article-writer/HANDOFF.md`, `agents/article-writer/agent.md`, `agents/article-writer/handler.js`, and `"article-writer"` in `agents.config.json` first. **Skip** `index.html`, `reports/` HTML chart embeds, and unrelated agent folders unless directly needed.

## What Is Already Built & Working
- Runs live every morning in `scripts/run-morning-newsroom.mjs`, defaulting to `gemini-4-neon` at `medium` thinking effort (with automatic fallback if unavailable on a free-tier key or temporarily busy), paired with `agents/article-writer/agent.md`.
- **Editorial style (updated 2026-12-28):** Narrative-first WSJ/Morning Brew style using prediction markets as a lens for "reading the future" (at least one market reference per article + `[CHART]` embed), prioritizing the real-world timeline and context leading up to the current state and flowing into `## Public Chatter`.

## Key Decisions & Guardrails
- Do not lead headlines or opening paragraphs with contract tickers, betting volume, or raw percentage-point swings.
- Keep `[CHART]` right after the opening paragraph and close responsibly without pushing gambling.

## Next Steps
1. Monitor the next 6:00 AM ET run of `scripts/run-morning-newsroom.mjs` to review the new narrative-first articles.
2. Keep `agents.config.json`, `agents/article-writer/agent.md`, and this `HANDOFF.md` updated (under ~35 lines) before pushing to GitHub.
