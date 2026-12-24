# Night 2 state (started 2026-12-25 00:10 CET, aim to wrap up by 07:30)

Owner's ask and rules: `BRIEF.md`. Owner is asleep: decide, log in `experiment/DECISIONS.md`, report in the morning. Codex does the heavy work (`experiment/bin/codex-run`, prompts in `prompts/`, results in `out/`); Claude decides, checks, merges with `experiment/bin/merge-slice` (which pushes ai-experiment only).

- feat/tag-shortcuts fast-forwarded into ai-experiment at 4b547175 (skill fixes included).
- Postgres is the `db` compose service (:5442); started 00:2x, it was down. Owner's dev stack is on :3000/:5173, leave it alone.
- Lanes: worktrees `.claude/worktrees/exp-{a..d}`. Codex doesn't run git writes; Claude commits.

## Now
- Phase 1: plan-invest, plan-data, review-api, review-web running (read-only).
## Next
- Decide on the plans → slices in `slices/` → build lanes → review → merge → walkthrough → morning report.
## Merged
