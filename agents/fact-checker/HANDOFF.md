# Fact-Checker — Chat Handoff (`fact-checker`)

- **Last Updated:** 2027-01-02 | **Status:** `completed` | **Role:** Standards & Verification Editor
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

## Editorial Playbook v2 — approved 2027-01-02
- Audit sourced figures, market framing, commentary and chart placeholder; keep approval gate.
- Public Chatter is retained when attributable; omit when evidence is unavailable. Market-implied probabilities are not opinion polls.
- Production prompts are synchronized in scripts/run-morning-newsroom.mjs and agents.config.json. Five daily slots and existing services unchanged.

## Next Steps
1. Review the next scheduled run and article quality; do not force unsupported commentary or numbers.
2. Keep agent.md, HANDOFF.md and agents.config.json in sync.
