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
