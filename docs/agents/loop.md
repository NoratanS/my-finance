# The loop

The runbook for building this repo. The why lives in [ADR 0010](../adr/0010-agent-loop.md). The **main session** is the one the owner talks to; it spawns subagents and owns the issue tracker. Matt Pocock's planning skills are owner-typed (an agent can't start them): `/mattpocock-skills:grill-with-docs`, `to-spec`, `to-tickets`, `improve-codebase-architecture`. Issue commands: [issue-tracker.md](issue-tracker.md).

## 1. Milestone start

The owner types `/milestone plan` to walk this section.

1. Pick the next milestone in ADR 0007's order. List the open `needs-triage` issues; the owner decides which ones join it.
2. The milestone's boards on the canvas are approved (ADR 0004).
3. The owner types `/grill-with-docs` on the milestone, then `/to-spec`: one PRD issue (form: PRD), in a GitHub Milestone `M<n> <name>`.
4. The owner types `/to-tickets`: slice issues (form: Slice), each a sub-issue of the PRD with `Blocked by` edges. Each slice is a tracer bullet that fits one context window.
5. The owner approves the slice list; the main session labels the slices `ready-for-agent`.
6. Open and pin `Retro: M<n>`, and unpin the previous one.
7. Check that the weekly learning-digest routine is enabled at claude.ai/code/routines (ADR 0009). If it isn't, tell the owner.

Done when every slice is labelled and the retro issue is pinned.

## 2. Per slice

One lane: the owner starts a fresh session with `/slice <issue>`; that session is the main session for the slice. Parallel lanes: one main session orchestrates every lane, and each lane's slice runs in its own subagent that follows `.claude/skills/slice/SKILL.md` and this section.

**Pick.** The first open `ready-for-agent` slice in PRD order with no open blocker. Up to three lanes run at once ([ADR 0015](../adr/0015-parallel-lanes.md)):
- The main session creates each lane as a git worktree off `origin/dev`, runs every lane and posts each design note.
- Slices in parallel lanes touch disjoint files. A slice that shares a file with a running one queues in that lane and starts after its PR is merged.
- A slice that changes `api/` (migrations, API specs) runs alone.
- Lanes share Postgres and the API on :3000. Each lane runs its own Vite port and its own named `playwright-cli` session. A full web suite run holds `flock` on a lock file in the main session's scratch dir.
- A flagged note pauses only its own lane. Flags from several lanes reach the owner in one question round.

**Research → design note.** A subagent reads the slice, `GLOSSARY.md`, the ADRs touching its area, and the code it will change, through the `codebase-design` lens: does the area need deepening first, and where does the seam go? It returns a design note of ≤ 10 lines. The main session posts it on the issue as a markdown list, not a code block:

- **Approach:** …
- **Rejected:** … (why) · … (why)
- **Touches:** <modules>
- **Tests:** <specs planned>
- **Risks:** …

Then it goes on to **Implement**, unless the note flags something: an open question for the owner, or a departure from the issue, an ADR or a board. A flagged note stops and asks the owner, and code starts only after approval (ADR 0014).

**Implement.** A subagent gets the slice, the design note and this file.
- Branch `<issue>-<slug>` off `origin/dev`.
- `/tdd`: red → green → refactor. Commit per green step, Conventional Commits (`.gitmessage`).
- Done when the touched suites and lint are green.

**Verify.** If `web/` changed, run the `verify` skill. Every acceptance criterion gets a pass or fail line.

**Review.** In parallel, against `origin/dev`: `/mattpocock-skills:code-review` (Standards + Spec) and the `bug-hunter` agent. The implementer fixes every hard violation, spec gap and proven finding. A proven finding becomes a failing spec first. A judgement call is fixed or answered in one line in the PR. A critical finding re-runs `bug-hunter` on the fix; nothing else re-runs. After two fix rounds, stop and report.

**PR.**
- Push the slice branch, then `gh pr create --base dev`.
- Title: Conventional Commits, it becomes the squash commit.
- Body: the template's five headings, plus `Closes #<issue>`.
- A judgement call that leaves work for later becomes a `needs-triage` issue, linked from the PR.

**Report** to the owner (shape below). The owner reviews; comments go back to the implementer. The owner merges.

**Friction.** If something slowed the slice down, add one line to `Retro: M<n>`: `#<issue>: <what slowed it> → <suspected fix>`.

## 3. Milestone end

The owner types `/milestone close` to walk this section.

1. The owner types `/improve-codebase-architecture` on the whole codebase and picks the findings worth fixing.
2. The main session files each picked finding as a Slice issue in this milestone, as a sub-issue of its PRD, with `Blocked by` edges ([issue-tracker.md](issue-tracker.md)). The owner approves the list; the main session labels them `ready-for-agent`. They run through **2. Per slice** before the release.
3. The owner triages the open `needs-triage` issues: a slice in this milestone, carry over to the next, or close.
4. The `retro` skill.
5. A PR `dev` → `main`, merged by the owner as a merge commit.

## Retro

Weekly, and at every milestone end: the `retro` skill.

## Reports

Every report to the owner:

```
✅|⚠️|❌ <outcome in one line> → <PR or issue link>
Verified: <n>/<m> criteria · <suites run>
Needs you: <one action, or "nothing">
```

Two more lines at most. A subagent returns a brief, never raw tool output.

## Guardrails

Agents push only their own slice branches. Merging, closing issues, editing repo settings and writing to `dev` or `main` belong to the owner. GitHub rulesets and `.claude/settings.json` enforce this. Stop and ask when a step needs one of them.
