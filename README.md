# Public Sentiment HQ

An interactive **drag-and-drop AI Newsroom Org Chart** where you can organize agents into a hierarchy, edit instructions in plain English (or write optional custom code), test-run individual agents, add new agents directly inside the dashboard, and save your setup straight to GitHub.

## Features

- **Drag-and-Drop Org Chart Hierarchy**: Drag any agent card onto another agent to make it report to them, or drop it onto the **Public Sentiment HQ** banner at the top to make it a Top-Level leader. You can also collapse/expand teams and zoom in or out.
- **+ Add Agent (Plain English + Optional Code)**: Click **Add Agent** (or **+ Report** on any card) to create a new agent right inside the dashboard, assign its manager, attach tools, write plain-English instructions, and optionally add custom JavaScript logic.
- **Side Drawer Editor**: Click any agent card to:
  - Edit its plain-English instructions and optional custom code (with revision history & one-click undo).
  - Change who it reports to or toggle/attach tools.
  - **Test-Run** just that single agent with a live execution trace and previous-output comparison.
  - Chat with the **AI Prompt Helper** to rewrite instructions with a diff preview and one-click apply.
- **Save to GitHub / Load from GitHub**: Click **Save to GitHub** in the top bar to push your updated hierarchy, custom agents, and prompts straight to `agents.config.json` in this repository.

## Opening the Dashboard

- **On GitHub Pages (recommended):** In GitHub, open **Settings → Pages** → **Deploy from a branch** → choose `main` / `/ (root)` → **Save**. Your live site will appear at `https://hpinilis10.github.io/Public-Sentiment-HQ/`.
- **On your computer:** Download or clone this repository and double-click `index.html` to open it in Chrome, Safari, or Edge.

## Files

- `index.html` — The complete interactive org chart dashboard.
- `agents.config.json` — Saved hierarchy, prompts, custom code, tools, and models for every agent in your org chart.
