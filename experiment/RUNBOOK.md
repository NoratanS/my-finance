# Experiment runbook: one slice, start to hand-back

Branch `ai-experiment` runs the loop with no owner. The orchestrator (the main session) plays the owner: it writes the specs, approves its own design notes, reviews and squash-merges. This file replaces `docs/agents/loop.md` §2 wherever they differ, and the differences are all about the **tracker**: GitHub is read-only here. Slices, notes and reports are markdown in `experiment/`, and nothing gets pushed except by the orchestrator.

Everything else stays as loop.md and `docs/agents/standards.md` say: `/tdd`, Conventional Commits, ADRs, `GLOSSARY.md`, the canvas boards.

## Your lane

The orchestrator gives you a lane letter, a worktree path and a slice file `experiment/milestones/M<n>/slices/<id>-<slug>.md`. In every shell, first:

```bash
cd <worktree> && source experiment/bin/lane-env <lane>
```

That sets your own databases (`DB_SUFFIX`), Rails port `API_PORT`, Vite port `VITE_PORT` and `PW_SESSION`. Other lanes run beside you, so use only your own ports and databases. Run Rails with `bin/rails server -p $API_PORT`, Vite with `npm run dev` (it reads both ports) and the browser with `playwright-cli -s=$PW_SESSION`. Stop only the processes you started, by the PID you saved when starting them (`pkill` by name reaches other lanes). Wrap every `npm test` run: `flock $WEB_SUITE_LOCK npm test ...`.

## Steps

1. **Design note.** Read the slice, `GLOSSARY.md`, the ADRs for its area, the boards it names (`experiment/design/`) and the code it changes, through the `codebase-design` lens. Write the note under `## Design note` in the slice file: Approach · Rejected (why) · Touches · Tests · Risks, at most 10 lines. If it departs from the slice, an ADR or a board, state the departure and decide it yourself. Add one line to `experiment/DECISIONS.md` (format at its top). *Done when the note is in the file.*
2. **Implement.** You start on branch `<id>-<slug>`, already cut from `ai-experiment`. Work in `/tdd` red → green → refactor, with one Conventional Commit per green step (no attribution trailers). If the API changed, regenerate the contract with `bin/openapi-drift` and commit the files it writes. *Done when the touched suites, `bin/rubocop`, `bin/brakeman -q --no-pager` and `npm run lint && npm run typecheck && npm run format:check` (in `web/`) are green.*
3. **Verify.** If `web/` changed, use the `verify` skill with your lane's ports and databases (`bin/rails db:prepare db:seed` first). Walk every acceptance criterion at 1440 wide, and also at 834 and 390 when the slice touches layout. Write the pass/fail lines under `## Verify`. *Done when every criterion has a line backed by something you saw.*
4. **Hand back.** First `git rebase ai-experiment` (other lanes merge while you work). Resolve conflicts yourself, keeping both sides' additions, and regenerate the contract with `bin/openapi-drift` rather than hand-merging it. Re-run the touched suites. Then fill in `## Report` in the slice file (shape below), commit it, and return the same report as your final message. Leave pushing and merging to the orchestrator. It runs the review and may send you findings to fix. Fix each proven finding test-first, then send the report again.

## Report

```
✅|⚠️|❌ <outcome in one line> — branch <branch>
Verified: <n>/<m> criteria · <suites run>
Commit title: <Conventional Commit title for the squash>
Follow-ups: <one line each, or "none">
```

## Slice file shape (orchestrator-written)

`Status` · `Blocked by` · `Boards` · `## What` · `## Acceptance criteria` (checkable bullets) · `## Out of scope`. The lane adds `## Design note`, `## Verify`, `## Review`, `## Report`.
