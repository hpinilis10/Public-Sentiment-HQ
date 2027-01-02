# Lead Journalist — Chat Handoff (`lead-journalist`)

- **Last Updated:** 2027-01-02 | **Status:** `completed` | **Role:** Lead Financial Beat Writer
- **Reports To:** Top-Level (`null`) | **Direct Reports:** `market-scanner`, `news-researcher`, `fact-checker`, `wordpress-publisher`
- **Configured Model:** `Gemini 2.5 Pro`

## Token-Saving Context Rule
Read **only** `agents/lead-journalist/HANDOFF.md`, `agents/lead-journalist/agent.md`, `agents/lead-journalist/handler.js`, and the `"lead-journalist"` entry in `agents.config.json` first. **Skip** `index.html`, `reports/graph-agent/charts/*.html`, and other agents' large `.mjs` files unless directly needed.

## What Is Already Built & Working
- Newsroom org-chart hierarchy and editorial specification in `agents/lead-journalist/agent.md` (with 4 active dashboard tools: AP Stylebook Checker, Headline CTR Analyzer, Chart Spec Generator, Newsroom Archive Search).
- **Code status:** `agents/lead-journalist/handler.js` is currently a `null` stub — this agent runs from plain-English instructions and does not yet have an automated drafting script.

## Key Files & Upstream / Downstream Links
- **Agent files:** `agents/lead-journalist/agent.md`, `agents/lead-journalist/handler.js`
- **Upstream daily inputs already live in repo:** `reports/market-scanner/latest.json` & `latest.md` (5 morning stories), `reports/graph-agent/latest.json` & `latest.md` (interactive iframe chart links/embeds).
- **Downstream handoff:** `agents/fact-checker/` audits drafted copy; `agents/wordpress-publisher/` formats `APPROVED` drafts.

## Editorial Playbook v2 — approved 2027-01-02
- Lead newsroom editorial direction; do not duplicate the automated production script.
- Public Chatter is retained when attributable; omit when evidence is unavailable. Market-implied probabilities are not opinion polls.
- Production prompts are synchronized in scripts/run-morning-newsroom.mjs and agents.config.json. Five daily slots and existing services unchanged.

## Next Steps
1. Review the next scheduled run and article quality; do not force unsupported commentary or numbers.
2. Keep agent.md, HANDOFF.md and agents.config.json in sync.
