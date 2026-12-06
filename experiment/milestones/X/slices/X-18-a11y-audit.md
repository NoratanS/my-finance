# X-18 Every screen passes an automated accessibility audit

Status: ready · Blocked by: none · Boards: all · Source: run goal (verify as a user would, incl. keyboard and screen reader); no automated a11y pass has run yet.

## What
Add axe-core to the browser checks (dev dependency; `@axe-core/playwright` or injecting axe via playwright-cli) and run it on every screen and every main state at 1440 and 390: sign in, sign up, Dashboard (first run, filled), Transactions (list, filters open, add/edit dialog, delete confirm, bulk bar), Tags (list, detail, merge, delete), Budgets (list, dialog), Subscriptions (current, cancelled, form, menus), Insights (plan, result, table, saved list), Settings (all sections, delete-account dialog).
Fix every serious and critical violation at its cause (labels, roles, contrast against the Graphite tokens, focus order, landmark structure, duplicate ids). Moderate ones: fix when cheap, else list them in FOLLOWUPS.
Also do a keyboard-only pass of one full task per screen (add a transaction, merge a tag, create a budget, mark a subscription paid, run and save an insight) and note any trap or lost focus.

## Acceptance criteria
- Verify has the before/after violation table per screen and width.
- No serious or critical violations remain (or each remaining one is justified in DECISIONS).
- The keyboard pass completes every task without a mouse.
- Web suite, lint, typecheck, format green.

## Out of scope
Insights page code (lane d is changing it, and X-12 follows); audit it and list its findings in FOLLOWUPS for X-12. Colour token changes that would change the boards' look: list them, don't change them.

## Design note
Approach: `axe-core` (dev dep) injected by `.claude/skills/verify/axe.js` through `playwright-cli run-code`; the verify skill now runs it on every screen it touches. A throwaway walk drives every listed state at 1440 and 390 and records violations; each serious/critical one is fixed in the component at fault, test-first.
Rejected: `@axe-core/playwright` in `web/e2e` — e2e is the prod smoke (ADR 0005) and a second Playwright suite is infra the slice doesn't need; a jsdom axe pass in vitest — no layout, so contrast (the likeliest finding) can't be checked.
Touches: `web/package.json`, `.claude/skills/verify/` (axe.js, SKILL.md), components at fault (so far `shell/UserMenu.tsx`).
Tests: one vitest per fix, through the screen (e.g. the account trigger's visible text is in its name).
Risks: axe sees only rendered states, so a state the walk misses goes unaudited; insights (lane d) is audited only, findings to FOLLOWUPS under X-12.

## Verify
axe-core 4.14 (all default rules) on lane c's app; walk at 1440×900 and 390×844 (tablet 834 for the menu and admin Settings). Before = `fb01693`, after = this branch. Cells: serious/critical count.

| Screen · state | 1440 before | 1440 after | 390 before | 390 after |
|---|---|---|---|---|
| Sign in · Sign up | 0 | 0 | 0 | 0 |
| Dashboard · first run, filled | 1 (label-content-name-mismatch, account menu) | 0 | 0 | 0 |
| Transactions · list, filters open | 1 (same) | 0 | 0 | 0 |
| Transactions · add, edit, delete dialogs | 0 | 0 | 0 | 0 |
| Transactions · bulk bar (1440) / row menu (390) | 1 (same) | 0 | 0 | 0 |
| Tags · list, detail, menu | 1 (same) | 0 | 0 | 0 |
| Tags · merge, delete, new dialogs | 0 | 0 | 0 | 0 |
| Budgets · list | 1 (same) | 0 | 0 | 0 |
| Budgets · new dialog, delete confirm | 0 | 0 | 0 | 0 |
| Subscriptions · current, menu, form, cancelled | 1 (same) | 0 | 0 | 0 |
| Insights · plan, result, table, saved list | 1 (same) | 0 | 0 | 0 |
| Settings · member, admin (also at 834) | 1 (same) | 0 | 0 | 0 |
| Settings · delete-account dialog | 0 | 0 | 0 | 0 |
| Account menu open (1440, 834) · More sheet (390) | – | 0 | – | 0 |

At 390 the account trigger sits in the More sheet, so the mismatch never showed there. Dialog states pass because the modal makes the page behind it inert. No moderate or minor violations at any state.
- ✅ Before/after table per screen and width: above.
- ✅ No serious or critical violations remain. Colour contrast: axe left 68 nodes `incomplete`, all `bgOverlap`/`elmPartiallyObscured` (sticky bars, open popovers), none undecidable colours. Every Graphite text token checked by hand against bg, surface, surface-2, popover, dialog, menu and the tints: ≥ 4.94:1. The one low pair, muted on `segment` (3.55), is never drawn: the pressed segment uses `text` (7.99).
- ✅ The avatar initial (now CSS `content: attr(data-initial)`) still draws at 1440 and at 834, where it's the trigger's only content (screenshots).
- ✅ Keyboard-only pass at 1440 (Tab, arrows, Enter, Escape, typing only):
  - Add a transaction: Add → Amount → Tags combobox (typed "Groc", Enter) → Save. The row appears; focus returns to Add transaction.
  - Merge a tag: Bills → More actions → Merge into… → Tag to keep → Continue. Confirm opens on Cancel → Merge tags. Focus lands on the kept tag.
  - Create a budget: New budget → Tag → Limit → Create budget. The card appears; focus returns to New budget. For a duplicate, focus goes to Tag (aria-invalid) with the message in its description.
  - Mark a subscription paid: More actions (OVH domain) → Mark as paid. The toast reports it; focus returns to the trigger.
  - Run and save an insight: passes, but focus falls to `<body>` twice (see FOLLOWUPS X-12).
  - Native modal dialogs: Tab past the last control leaves to the document and comes back to the first field (Chrome `showModal`). That isn't a trap, and Escape always returns focus to the opener.
- ✅ Web suite, lint, typecheck, format: see Report.

## Report
```
✅ axe audit of every screen/state at 1440 and 390: 1 serious (account menu label-in-name, 15 states) fixed; 0 serious/critical left — branch X-18-a11y-audit
Verified: 4/4 criteria · web vitest (642), lint, typecheck, format; axe walk + keyboard-only pass of 5 tasks
Commit title: fix(a11y): audit every screen with axe-core and put the account menu's visible text in its name
Follow-ups: X-12 Insights drops focus to <body> after a starter and after Run; optional CI axe job
```
