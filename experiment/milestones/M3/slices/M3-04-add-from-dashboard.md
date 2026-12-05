# M3-04 Add a transaction from the dashboard

Status: ready · Blocked by: M3-03 (shared header; needs only M3-01 in substance) · Boards: Main.dc.html (Add transaction, drawn in the nav; built in the page header as on Transactions), MoreSheetPhone.dc.html (44px accent "+" in the phone Dashboard bar), Foundations.dc.html (one filled primary per screen) · Migration: no
Touches: `web/src/features/dashboard/DashboardPage.tsx`, `web/src/features/dashboard/FirstRun.tsx` and their tests, `web/src/features/transactions/TransactionDialog.tsx` (make `onDelete` optional, or the lane's equivalent). Web only.

## What
The dashboard gets the same Add transaction as Transactions: a header action on tablet and desktop, and the "+" in the phone bar. Both open `TransactionDialog` in add mode (the phone sheet below md, as on Transactions). The first-run card's dead "Add transaction" button opens the same dialog. In first run the header action and the "+" are hidden, so the screen keeps one primary (grilling 3, 14, 48–49).

## Acceptance criteria
- 1440 and 834: "Add transaction" is in the dashboard header, to the right of the untagged nudge, and opens the add dialog.
- 390: the bar shows a 44px accent "+" named "Add transaction" that opens the add sheet.
- A user with no transactions sees exactly one "Add transaction" button: the first-run card's. It opens the add dialog (`FirstRun.test.tsx` extended).
- Saving the first transaction replaces first run with the dashboard's cards without a reload. Saving another one updates the net, the counts and Recent (web tests).
- Closing the dialog without saving returns focus to the button that opened it.
- Transactions' own Add, edit and delete behave as before (its suite stays green).

## Out of scope
An Add button in the TopBar on every page; editing from the dashboard.

## Design note
- **Approach:** `DashboardPage` owns one `TransactionDialog` (add mode) opened through `useModal`, rendered outside the first-run/cards branch so it survives first run turning into the cards. Openers: a `PageHeader` `actions` button, a copy of Transactions' (label at md+, 44px accent "+" with an sr-only name below md), hidden while `!currency_locked`; and `FirstRun`'s button via a new `onAdd` prop. `useSaveTransaction` already invalidates `transactionQueries.all()` (the dashboard key sits under it) and the session, so the cards and the switch out of first run need no new code.
- **Header layout:** grid columns `1fr auto auto` from md; the nudge in column 2, Add in column 3. Add is two buttons, one shown per width: a phone "+" in `actions` (the bar) and the md+ button in `controls` after the nudge, so the Tab order follows the visual order at every width (Subscriptions' pattern). After a first-run save, focus goes to whichever header Add is shown, as soon as it mounts. (Revised after the coordinator's a11y note; the first version had one button that Tab reached before the nudge.)
- **Rejected:** one button in `actions` (Tab reaches it before the nudge drawn to its left); extracting Transactions' add button now (second use; rule of three).
- **Touches:** `DashboardPage.tsx`, `FirstRun.tsx`, `TransactionDialog.tsx` (only `onDelete` optional; the dashboard passes its own `tagsRef` and a no-op `onSaved`), dashboard tests.
- **Tests:** FirstRun: its button opens the dialog; saving swaps first run for the cards. Dashboard: header Add opens the dialog, saving refreshes net, count and Recent; Add works in the retry state. Focus return is the native `<dialog>`'s and jsdom's stand-in doesn't model it, so it is checked in the browser (Cancel, Escape, sheet close) rather than faked in `test/setup.ts`. Transactions suite unchanged and green.
- **Risks:** saving from first run removes its opener, so focus may fall to the body there (a save, not a close-without-saving); compared with Transactions' empty state in verify. No FirstRun*.dc.html exists (nor a first-run frame in StatesEmpty); first run keeps the built FirstRun card.

## Verify
Verified 6/6 criteria (1440, 834, 390), lane a, fresh user `verify-new-a@example.com`.
- ✅ 1440 and 834: "Add transaction" is in the header, right of the nudge, bottom-aligned with it (1440: nudge 835–1121, Add 1136–1290; 834: nudge 357–643, Add 658–812). At 834, simulated by editing the DOM: Add stays right-aligned with the nudge hidden, and clears a "999 untagged 12 345 678,90 PLN" nudge. No horizontal scroll. It opens the Add transaction dialog.
- ✅ 390: the bar holds a 44×44 accent "+" named "Add transaction" (it measured 41.25 with `size-11` on the 15px root, so it is now pinned in px, as M4-03 did). It opens the bottom sheet (Cancel / Add transaction / Save).
- ✅ First run (1440 and 390): exactly one "Add transaction" button, the card's, and no "+" in the bar. It opens the add dialog at 1440 and the bottom sheet at 390.
- ✅ Saving the first transaction (84,20) replaced first run with This month, the nudge and Recent, with no reload. Saving another (+100,00 income) updated the net to +15,80, the count to 2 transactions, the nudge to 2 untagged, and added a row to Recent.
- ✅ Closing without saving returns focus to the opener: first-run button at 1440 (Escape, Cancel) and 390 (sheet Cancel); header Add at 1440 and 834 (Escape, Cancel); "+" at 390 (sheet Cancel, Escape, backdrop tap). Focus is checked with `document.activeElement` each time.
- ✅ Transactions: its Add still opens its dialog. The full web suite is green (27 files, 392 tests).
- ✅ (a11y fix) Tab order follows the drawing. At 1440: Add tags → Add transaction → View all. At 834: Add tags → Add transaction. At 390 there is one reachable Add, the 44×44 "+" in the bar.
- ✅ (a11y fix) After the first save from first run, focus is on the header's Add: the "Add transaction" button at 1440, the "+" at 390. Escape from either still returns focus to it.
Console/network: clean (only the expected 401 on `/api/session` before sign-in).
Note: Transactions' empty-state button still drops focus to `<body>` after a save. That is logged in FOLLOWUPS.md.
Tests: both `DashboardAdd` tests were green on arrival (the behaviour landed with the FirstRun step). Moving the dashboard key out from under `transactionQueries.all()` turns the header test red.

## Report
```
✅ Add transaction opens the add dialog/sheet from the dashboard header, the phone "+" and first run; saving refreshes the cards — branch M3-04-add-from-dashboard
Verified: 6/6 criteria (1440, 834, 390) · web: lint, typecheck, format, full vitest 29 files / 423 tests (after rebase)
Commit title: feat(dashboard): add a transaction from the dashboard
Follow-ups:
- Transactions' empty state still drops focus to <body> after the first save (in FOLLOWUPS.md).
- `min-h-11`/`size-11` give 41.25px on the 15px root: Transactions' "+" and the md+ Add buttons on both pages are 41px, awaiting the app-wide fix.
Note: no FirstRun*.dc.html board exists, so first run keeps the built FirstRun card.
```
