# Night 2 brief (2026-12-25)

Branch `ai-experiment`, no owner present until morning. Claude orchestrates and decides; Codex (gpt-6.3-astra, high) plans, builds and reviews. Read `ARCHITECTURE.md`, `GLOSSARY.md`, `docs/agents/standards.md`, the ADRs for your area and `experiment/RUNBOOK.md` first.

## What the owner asked for
1. **Backup and restore.** One file down; a new account can load it and get everything back as it was: tags, groups, transactions, budgets, subscriptions, insights. Export exists (`api/app/models/backup.rb`), import doesn't.
2. **Report PDF.** Click "download a report", select which insights to include, get a clean PDF in the app's style.
3. **Investments and savings tab.** Accounts of these types: savings account, OKI, IKE, IKZE, broker (e.g. XTB). Each has a currency; amounts convert to the user's currency with rates updated daily. Simple enough to fill in by hand; relies on user input, never scraping. An AI tool takes a file (image, PDF, spreadsheet) and works out the investments, e.g. a screenshot of XTB instead of typing in each ETF. Overview on top: total value, approximate yearly return, split of assets making up the total. The point is one place to see all assets, maintained by the user, not automatic accuracy. The owner supplies an OpenAI API key tomorrow; tonight it must work against a fake and be testable the minute the key is set.
4. **Whole-app review** of code quality, performance, UX, system design, maintainability and security, with each aspect acted on.

## Standing rules
- Local only: never push, never touch GitHub, never deploy, never read `.env*` or credential files, never call a paid API.
- The owner's own dev stack runs on :3000 and :5173 with the plain development database. Leave both alone. Use your lane's ports and databases (`source experiment/bin/lane-env <lane>`).
- Stop only processes you started.
- Do not run git commands that write (commit, checkout, reset, stash, rebase). Leave your work in the tree; the orchestrator commits it.
- Real money data: every query scoped through `current_user`, amounts in integer minor units (ADR 0006).
- KISS. Add a dependency only when it clearly beats a few lines, and say why.

## Claude's opening positions, to be challenged
- `Account` in the glossary already means the user's sign-in, so the new record is an `InvestmentAccount` (UI word: "account").
- An account holds holdings (name, asset class, value, optional quantity/symbol/cost/interest rate). Totals are derived. Value history comes from dated snapshots, so return can be real rather than guessed.
- Exchange rates: NBP's public API (official, keyless), fetched lazily at most once a day, stored in a table shared by all users, last known rate used when NBP is down. No worker, no cron (ADR 0002).
- AI import: file → OpenAI Responses API with a strict schema → a draft the user reviews and edits → only then saved. The file is never stored. Without `OPENAI_API_KEY` the button explains itself instead of failing. The model never writes to the ledger.
- Restore only into an empty ledger, in one transaction, all or nothing. The body is compressed in the browser because Vercel caps requests at 4.5 MB.
- PDF: undecided between the browser (lazy-loaded library, reuses what the SPA fetched) and Rails (Prawn). It must render Polish letters and vector charts.
