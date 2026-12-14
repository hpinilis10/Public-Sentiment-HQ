# Public Sentiment Agents

An interactive **drag-and-drop AI Newsroom Org Chart** paired with dedicated per-agent folders on GitHub so you can organize your hierarchy visually and edit/test each agent in its own Antigravity chat while keeping everything automatically synced.

## Live Dashboard
Open the interactive org chart in any browser:
**https://hpinilis10.github.io/Public-Sentiment-Agents/**

## Features
- **3-Zone Drag-and-Drop Org Chart**:
  - Drag onto the **left or right side** of another agent to place it on the **same level** (or reorder siblings).
  - Drag onto the **center** of another agent to make it **report underneath** that manager.
  - Drag onto the top **Public Sentiment Agents** banner to make it **Top-Level**.
- **Dedicated Folder for Every Agent** (`agents/<agent-id>/`):
  - `agent.md` — Plain-English instructions, status, model, attached tools, who it reports to, and who reports to it.
  - `handler.js` — Optional custom JavaScript code/abilities for that agent.
- **One-Click Multi-File Save to GitHub**: Clicking **Save to GitHub** in the dashboard creates a single clean commit updating `agents.config.json` **and** every agent's own `agents/<agent-id>/agent.md` and `handler.js` files automatically.
- **Per-Agent Antigravity Chats**: Every agent card has a **Copy Chat Kickoff** button inside its side drawer. Open a **New Chat** in your **Public Sentiment Agents** project, paste it, and `AGENTS.md` automatically tells Antigravity to load and sync that exact agent's files and reporting line.

## Repository Structure
- `index.html` — Live interactive org chart dashboard.
- `agents.config.json` — Master org chart index (loaded automatically when you open the live dashboard).
- `AGENTS.md` — Automatic project rules loaded by Antigravity in every chat inside this project.
- `agents/<agent-id>/agent.md` & `handler.js` — Individual files for each agent.
