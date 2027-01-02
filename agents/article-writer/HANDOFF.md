# Article Writer — Chat Handoff (`article-writer`)

- **Last Updated:** 2027-01-02 | **Status:** `completed` | **Role:** Journalist
- **Reports To:** Fact-Checker (`fact-checker`) | **Direct Reports:** None | **Configured Model:** `Gemini 4 Neon (Medium)`

## Token-Saving Context Rule
Read **only** `agents/article-writer/HANDOFF.md`, `agents/article-writer/agent.md`, `agents/article-writer/handler.js`, and `"article-writer"` in `agents.config.json` first. **Skip** `index.html`, `reports/` HTML chart embeds, and unrelated agent folders unless directly needed.

## What Is Already Built & Working
- Runs live every morning in `scripts/run-morning-newsroom.mjs`, defaulting to `gemini-4-neon` at `medium` thinking effort (with automatic fallback if unavailable on a free-tier key or temporarily busy), paired with `agents/article-writer/agent.md`.

## Editorial Playbook v2 — approved 2027-01-02
- Narrative-first, 400–700 words typically, flexible headings, two to four meaningful sourced market references.
- Public Chatter is retained when attributable; omit when evidence is unavailable. Market-implied probabilities are not opinion polls.
- Production prompts are synchronized in scripts/run-morning-newsroom.mjs and agents.config.json. Five daily slots and existing services unchanged.

## Cross-exchange integrity
- Secondary markets with different exact outcome wording are excluded from article prompts and charts. Same wording does not prove settlement equivalence.

## Next Steps
1. Review the next scheduled run and article quality; do not force unsupported commentary or numbers.
2. Keep agent.md, HANDOFF.md and agents.config.json in sync.
