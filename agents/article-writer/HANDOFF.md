# Article Writer — Chat Handoff (`article-writer`)

- **Last Updated:** 2026-12-15 | **Status:** `idle` | **Role:** Journalist
- **Reports To:** Fact-Checker (`fact-checker`) | **Direct Reports:** None | **Configured Model:** `Gemini 2.5 Flash`

## Token-Saving Context Rule
Read **only** `agents/article-writer/HANDOFF.md`, `agents/article-writer/agent.md`, `agents/article-writer/handler.js`, and `"article-writer"` in `agents.config.json` first. **Skip** `index.html`, `reports/` HTML chart embeds, and unrelated agent folders unless directly needed.

## What Is Already Built & Working
- Created via Public Sentiment HQ dashboard with tools: None.
- **Code status:** `agents/article-writer/handler.js` is currently a starter stub (runs from plain-English instructions in `agent.md`).

## Plain-English Goal Summary
Once you receive the selected markets and news research from the News Researcher Agent, write an article that summarizes the key events that led to the changes in the markets or the interest in the markets. Include the respective live charts for the article. Keep the article at a medium length as to not lose readers, but give enough information that someone with no outside knowledge of the topic can be caught up to speed. Some good news sources to reference for style are the WSJ and Morning Brew. If applicable, include a "Public Chatter" section for more speculative outlooks from unverified searches that the News Researcher agent finds. Also have a short ending paragraph that references the prediction market without being too intense in pointing people to gambling. Once you have written the 5 articles for the day, send them to the fact-checker agent for review.

## Next Steps
1. Implement and test live capabilities in `agents/article-writer/handler.js` (or supporting `.mjs` modules).
2. Keep `agents.config.json`, `agents/article-writer/agent.md`, and this `HANDOFF.md` updated (under ~35 lines) before pushing to GitHub.
