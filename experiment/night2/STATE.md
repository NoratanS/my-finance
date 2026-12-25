# Night 2 state (started 2026-12-25 00:10 CET, aim to wrap up by 07:30)

## Result
Everything in `BRIEF.md` is built, reviewed and on `ai-experiment`: backup and restore, the report PDF, Investments & savings with AI import, and the whole-app review with its findings fixed. Slices N-01 to N-23. Decisions: `experiment/DECISIONS.md`. What needs the owner and what is left: `experiment/FOLLOWUPS.md` (lines marked night2).
Not tried: a real OpenAI call, real Vercel, a real phone. The rest of this file is the log of the night.

Owner's ask and rules: `BRIEF.md`. Owner is asleep: decide, log in `experiment/DECISIONS.md`, report in the morning. Codex does the heavy work (`experiment/bin/codex-run`, prompts in `prompts/`, results in `out/`); Claude decides, checks, merges with `experiment/bin/merge-slice` (which pushes ai-experiment only).

- feat/tag-shortcuts fast-forwarded into ai-experiment at 4b547175 (skill fixes included).
- Postgres is the `db` compose service (:5442); started 00:2x, it was down. Owner's dev stack is on :3000/:5173, leave it alone.
- Lanes: worktrees `.claude/worktrees/exp-{a..d}`. Codex doesn't run git writes; Claude commits.

## Now
- Phase 1: plan-invest, plan-data, review-api, review-web running (read-only).
## Next
- Decide on the plans → slices in `slices/` → build lanes → review → merge → walkthrough → morning report.
## Merged

## Plan (00:25)
Running: a N-01 backup v2 + restore API · b N-02 write integrity · c N-03 report PDF · d N-04 safety rails · e N-05 investments API.
Queue, start when its blocker is merged and a lane is free: N-06 session/nav · N-07 transactions · N-10 tags · N-09 subscriptions (after N-02) · N-08 insights (after N-03) · N-11 restore UI (after N-01) · N-12 investments UI (after N-05, N-06) · N-13 AI import API (after N-05) · N-14 import UI (after N-12, N-13).
Prompts for N-06 on hold the placeholder LANE: `sed 's/lane-env LANE/lane-env <x>/'` when starting. After N-01 and N-05 meet: investment tables join backup, restore and the coverage registry (own slice, N-15).
Each lane result: Claude reads the diff, a fresh Codex reviews it, fixes, commit, merge-slice.
- 00:23 N-02 merged (deb9e19c) · 00:25 N-04 merged (4938e32f). Running: a N-01, b N-06, c N-03, d N-07, e N-05, f N-10. Start slices with `experiment/bin/start-slice <lane> <N-xx> <suffix>`.
- N-13 must add value, paid_in, symbol, isin and file fields to the log filter (N-04 covers only today's ledger fields); check N-05 did for its own.
- 00:34 N-03 (ab. bbf66574), N-07 (ea096681) merged. 00:36 merging N-06, N-10. N-01 is committed in lane a and merges together with N-11 (restore UI, running there). N-05 works but was over-built; N-05b simplifies it in lane e.
- Then: N-12 (UI) and N-13 (AI API) both branch from the finished N-05b commit; N-15 puts investments into backup after N-11 merges; N-05b+N-15 merge to trunk first, then N-12/N-13 with `git rebase --onto ai-experiment <N-05b commit>`.
- 00:38 N-06 (bad7f566) and N-10 (3a1a6cac) merged. N-16 (Insights leftovers) starts after N-08.
- For the morning report: preview database is a branch of production with real data (bin/setup-hosting, deliberate, behind Vercel sign-in) — owner to decide; Neon role statement_timeout (X-25) and pg_trgm check still need the owner.
- 00:42 N-05b done; base for N-12 (lane b) and N-13 (lane f): d8ebf6dc on N-05-investments-api. N-12 owns the holding_changes endpoint, N-13 only drafts. N-15 (lane e) waits for N-11.
- 00:49 N-09, N-01+N-11 (dc4c8a54) merged. N-15 running in lane e on N-05-investments-api; merge that branch as one.
- Walkthrough: check the Saved insights row at 390 and 1440 (Rename + Pin + Delete may squeeze long names).
- 00:5x N-16 merged (7d161968). Running: N-12 b, N-13 f, N-15 e, review-night-1 d. Lanes a, c free.
- review-night-1 was stopped by OpenAI's safety filter (it asked for security probing). Split: Codex does correctness (review-night-1b), Claude's bug-hunter does security. After lanes finish, make codex-run return Codex's exit code (it returns 0 on failure).
- N-13 committed in lane f; N-13b makes XTB rows ready to save (paid_in without a date allowed, currency defaults to the account's) and drops a Puma patch. When it meets N-15: Backup validator must allow paid_in without paid_in_since. N-12's form too.
- N-12 committed in lane b; N-12b (10 screen fixes I found by using it) running there. N-15 done, committed in lane e; merging N-05-investments-api now. Then rebase b and f: git rebase --onto ai-experiment d8ebf6dc.
- Security review: 4 medium findings -> N-17 in lane a (from 23d86dd5). Clean: restore isolation, CSRF, expiry, CSP.
- Investments API + backup merged (23d86dd5). Next: N-13b f, N-12b b, rebase both --onto ai-experiment d8ebf6dc.
- Correctness review (out/review-night-1b.md): 12 proven findings. 1,2,3,4,6,7,9 -> N-18 lane d; 5,8,10,11,12 -> N-19 lane c. Merge order: N-17, N-19, N-18.
- The owner's api_development has run 20261224150000 but not the investments migrations: at wrap-up make sure bin/dev migrates or tell the owner.
- N-13 rebased (own migration 011400 for paid_in), 1109 specs green, merging. Then start N-14 when N-12 is merged.
- N-13 merged 1e6ddadf. Waiting: N-12b b, N-17 a, N-18 d, N-19 c. N-14 goes to lane f after N-12 merges.
- N-12b done, rebased in lane b. N-17 merging first, then N-12 (needs X-Account-Id: regenerate contract), then start N-14.
- N-17 merged cc39b03c. N-12 merging. N-19 done in lane c, to review. N-14 starts in lane b from N-12's tip.
- N-12 merged 6587e80d. N-14 running in lane b. N-19 rebased, green, merging; then N-18 (lane d, reviewed ok).
- N-19 merged. N-18 rebased, 1171/816 green, merging. After: N-14, then review of investments+import, walkthrough, wrap-up.
- N-18 merged. Running: N-14 b, review-night-2 c, N-20 (walkthrough + small fixes) d.
- review-night-2 (investments): 12 findings. 2-6,8,10-12 + account coverage -> N-21 lane c. 7 (seen currency for holdings) and 9 (version of a holding on confirm, keep user's names) -> after N-14 merges, as N-22.
- N-14 done, tried in the browser with the fake, merging. N-21 c, N-20 d running. Then N-22 (findings 7, 9).
- N-14 merged locally 96fd0679, gate rerunning (wording test). N-22 (findings 7, 9) lane b from it.
- N-20 walkthrough done (all 8 walks, 48 paired screens equal after restore, 42 PDF pages); 3 fixes merging. Left: creating an investment account drops focus to body -> give to N-22 or do last.
- N-20 merged. N-21 rebased by hand, merging. N-22 (lane b) running, will conflict a little.
- N-21 merged f716a452. Running: N-22 (lane b), security review of investments + import (Claude agent). FOLLOWUPS written. Owner's dev stack on :3000 answers 500 (pending migrations) until bin/dev is restarted: say so in the report, don't restart it.
- Left: fix codex-run's exit code when N-22 is done; final gate; night summary at the top of this file; memory; report.
