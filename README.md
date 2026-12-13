# Public Sentiment HQ

An interactive **5-agent AI newsroom dashboard** structured as a sequential editorial org chart:

```
Market Watcher → News Researcher → Journalist → Fact-Checker → WordPress Publisher
```

## Features

- **Interactive Org Chart**: Inspect all 5 newsroom agents in **Overview** (all 5 visible at once) or **Linear 1→5** flow, with labeled data handoffs (`Signal Brief`, `Research Dossier`, `Draft Article`, `Verified Copy`).
- **Live Agent Cards**: Each card displays current status, active attached tools, model, and last output excerpt with timestamp and latency.
- **Slide-Over Agent Side Drawer** (click any card):
  - **System Prompt**: Edit instructions in plain English, quick-append rules, restore previous prompt revisions, and toggle or attach custom tools.
  - **Test Run**: Run a single agent in isolation against upstream output, sample triggers, or custom text with a live tool execution trace and previous-output comparison.
  - **AI Prompt Helper**: Chat with an assistant to rewrite an agent's plain-English instructions, review a diff preview, and apply changes (or apply & test-run) in one click.
- **Full Pipeline Runner**: Trigger an end-to-end story run across all 5 agents using preset market events or a custom breaking headline.
- **Config Export / Import**: Export your customized prompts and tools as `agents.config.json` (or import an updated config file) so changes stay version-controlled in Git.

## Quick Start

### Open Locally
No build step is required. Open `index.html` directly in any modern browser, or serve it locally:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

### Host on GitHub Pages
1. Open **Settings → Pages** in this GitHub repository.
2. Under **Build and deployment**, select **Deploy from a branch** → `main` → `/ (root)` and click **Save**.
3. Your dashboard will be live at `https://hpinilis10.github.io/Public-Sentiment-HQ/`.

## Repository Structure

- `index.html` — Self-contained interactive newsroom dashboard (HTML, CSS, Tailwind, JS).
- `agents.config.json` — Plain-English prompts, tool lists, and model defaults for all 5 agents.
