# FreelanceMate AI

Local-first dark navy + violet freelancing workspace with a zero-dependency **Python + SQLite** backend and modular SPA frontend across all 11 screens:

- **Dashboard** — greeting banner, 4 glowing KPI cards, interactive `7D/30D/3M/1Y` Earnings Overview area chart, My Projects, Upcoming Schedule, AI Robot Assistant, voice mic orb & Quick Actions.
- **AI Meeting Assistant** — manual transcript & optional browser speech input, `EN ⇄ HI` toggle, private Hindi explanation, editable English reply, mandatory approval before speaking (`Approve & Speak`), meeting notes & PDF export.
- **AI Chat** — conversation history, search, `General` / `Proposal` / `Technical` / `Meeting Notes` modes, copyable code blocks, quick prompts.
- **Proposals** — 3-pane workspace with AI draft generation, live styled preview, PDF export, and `Accept → Create Project`.
- **Clients / CRM** — Kanban pipeline (`New`, `Contacted`, `Meeting`, `Proposal`, `Won`, `Lost`) + list toggle + client detail drawer linking meetings, proposals, projects, and invoices.
- **Projects & Tasks** — progress bar, milestones (with `Create Invoice`), Board/List task views, priority & status updates.
- **Estimator** — requirements breakdown, editable task-hours table, contingency buffer, risk flags, and `Use in Proposal →`.
- **Invoices & Payments** — status filters, KPI strip, styled invoice preview, PDF export, payment recording with automatic balance calculation.
- **Technical Assistant** — Explain / Debug / Documentation / Refactor modes with read-only analysis (never auto-modifies local files) & saved technical notes.
- **Analytics** — live SQLite revenue trend, proposal conversion funnel, project status breakdown, pending payments, and CSV export.
- **Settings** — freelancer profile & rates, local Ollama URL/model + connection test, audio consent settings, full JSON backup, restore demo data, or clear workspace.

## Folder Structure

```text
freelancemate-ai/
├── backend/
│   ├── __init__.py
│   └── app/
│       ├── __init__.py
│       ├── api.py          # REST router & cross-module workflows
│       ├── ai_engine.py    # Ollama HTTP client + smart local fallback
│       ├── db.py           # SQLite schema & helpers
│       └── seed.py         # Clearly-labeled sample demo data
├── frontend/
│   ├── index.html
│   ├── assets/ai-robot.jpg
│   ├── css/                # theme.css, layout.css, modules.css
│   └── js/                 # app.js, api.js, state.js, icons.js, charts.js, views/*
├── data/
│   └── freelancemate.db    # Auto-created SQLite database
├── docs/
│   └── README.md
├── tests/
│   └── test_api.py
├── server.py
└── start.sh
```

## Quick Start

```bash
cd /Users/anushka/Desktop/freelancemate-ai
./start.sh
# or: python3 server.py
```

Open `http://127.0.0.1:8080`.

## Running Tests

```bash
python3 -m unittest discover -s tests -v
```

## Optional Ollama Integration

If you install [Ollama](https://ollama.com/), pull a local model:

```bash
ollama pull llama3.2
ollama serve
```

Then open **Settings → AI & Ollama** and click **Test Connection**. When Ollama is offline, FreelanceMate AI automatically falls back to its built-in local smart assistant and labels responses clearly.

## Honest Scope Notes

- Seeded records are flagged `is_demo = 1` and labeled `Demo Data` in the Dashboard; you can clear or restore them anytime in **Settings → Data & Backup**.
- Live Zoom / Google Meet bot audio streaming is **not** simulated. Use Manual Transcript mode or optional browser speech input with explicit consent.
