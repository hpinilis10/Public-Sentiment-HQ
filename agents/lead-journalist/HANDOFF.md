# Lead Journalist — Chat Handoff (`lead-journalist`)

- **Last Updated:** 2026-12-14 | **Status:** `completed` | **Role:** Lead Financial Beat Writer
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

## Key Decisions & Guardrails
- Strict AP style: headline under 70 chars, 1-sentence dek, inverted-pyramid lede answering who/what/why/market impact in the first 40 words.
- Paragraphs limited to 2–3 sentences; never invent numbers, quotes, or attributions.

## Recommended Next Steps
1. Build an automated drafting engine (e.g., `agents/lead-journalist/writer.mjs` wired into `handler.js`) that merges daily `market-scanner`, `news-researcher`, and `graph-agent` outputs into 5 AP-style drafts for `fact-checker`.
2. Update `agents.config.json`, `agent.md`, and this `HANDOFF.md` before pushing changes.
