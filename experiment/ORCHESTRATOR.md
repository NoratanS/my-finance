# Orchestrator protocol

The main session runs this. Re-read it and `STATE.md` after every context summary.

## Milestone start
1. A **planner** subagent reads the milestone's boards (`experiment/design/canvas/`), ADRs 0006/0007, `GLOSSARY.md` and the code, then grills itself. It writes `milestones/M<n>/grilling.md` (questions, each answered with its reason), `prd.md` and `slices/*.md`, which are tracer bullets that each fit one context window, with `Blocked by` edges and checkable criteria. Each call that changes visible behaviour gets a line in `DECISIONS.md`.
2. I read the PRD and the slice list, cut anything not on the canvas, and commit them to `ai-experiment`.

## Lanes
- Up to 4 lanes: worktrees `.claude/worktrees/exp-{a,b,c,d}`, one slice branch each, cut from `ai-experiment`.
- Slices that share files run one after another. **At most one slice that adds a migration is in flight.** `openapi.yaml` and `schema.d.ts` conflicts get regenerated at merge time, never hand-merged.
- A lane agent gets the runbook, the slice file path, its lane letter and its worktree.

## Review (one round, ≤ 2 fix rounds)
Small or read-only slices get one combined reviewer (standards + spec + bugs). Otherwise, when a lane hands back, run in parallel against `ai-experiment`: `bug-hunter`, and a general-purpose reviewer on the Standards (`docs/agents/standards.md`) and Spec (the slice file) axes. Send the hard violations, spec gaps and proven findings to the lane via SendMessage. A judgement call becomes a line in `FOLLOWUPS.md`.

## Merge
Run `experiment/bin/merge-slice <branch> "<title>"` in the main worktree, alone: no pipe, nothing chained after it (a pipe hides exit 2, and twice a chained `git switch -c` cut the next branch off a trunk missing the slice). It it squash-merges, regenerates the OpenAPI contract, runs the gate under the web-suite lock and pushes. Exit 2 means a real conflict to resolve by hand; exit 5 means the gate went red. Then update `STATE.md` and check `date`.

## Milestone end
An architecture pass (`codebase-design` lens, whole codebase) files its picked findings as slices. A fresh agent then does a seeded walkthrough of every milestone screen as a user, at 1440, 834 and 390 wide, and files the bugs it finds as slices.

## End of run (deadline − 40 min)
No new lanes. Run the full gate and push, write the summary at the top of `STATE.md`, and update memory.
