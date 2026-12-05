# X-07 Surfaces are opaque and layouts match their boards

Status: ready · Blocked by: X-06 (both touch the bulk toast and tag list styling) · Boards: as each item names · Source: walkthrough experiment/walkthroughs/W1-m2-m4.md (minors and polish on surfaces and layout).

## What
1. Popovers, toasts and the phone add sheet's tag list are see-through: make them opaque surfaces as TxnStates/StatesBulk draw.
2. The Undo toast leaves after ~8 s: keep it while hovered or focused, and give an action toast ≥ 12 s (WCAG 2.2.1).
3. Shell @ 834: brand "my-finance" at the left of the top bar (TagsTablet, TransactionsTablet).
4. Tags: group sections are the bordered group panel the Tags boards draw, at all three widths.
5. Budgets @ 1440: a lone budget card keeps half width (two-column grid).
6. Subscriptions @ 390: Upcoming renewals spans the column; Cadence segment gets room so pills don't touch labels.
7. Settings: time-zone Save and Change password are tinted secondaries until a change; the locked currency is an outlined read-only box; at 390 fields and buttons run full width (SettingsPhone).
8. Tag details: the current bar carries its value (board "486"); at 834 the heading's focus ring clears the colour dot.

## Acceptance criteria
- Each item compared with its board in the browser at the widths named, screenshots before/after in Verify.
- Toast timing has a test (stays while focused; ≥ 12 s otherwise).
- Web suite, lint, typecheck, format green.

## Out of scope
Copy changes beyond those named.

## Design note
- **Approach.** (1) `--color-popover` turns opaque (#29292f, the boards' 0.92 over the page), so every floating surface (pickers, menus, toolbar, toast, the phone tag list) hides what's under it. (2) `Toast` waits 12 s; focus that arrives after it's up holds it like hover and keys do (its own autoFocus at mount doesn't, or it would never leave). (3) TopBar shows the brand at 834; the user menu folds to its 44 px avatar there, as the tablet boards draw. (4) Grouped `TagSection`s get the boards' panel (white/3, divider edge, 28/24 radius, p-4/p-3); No group stays plain. (5) Budgets grid `auto-fit` → `auto-fill`. (6) Upcoming renewals `w-full`; Cadence tracks size to their labels (`repeat(4,auto)`), so each gets the spare width as padding. (7) Settings: `SubmitButton` gains a `tinted` look, used while the form is clean; locked currency gets the outlined read-only look; under md the rows stack and fields/buttons fill the card, cards pad p-5. (8) MonthChart labels the current month's taller bar in whole units; the sheet heading gets a padded accent ring.
- **Rejected.** Popover at the boards' 0.92 alpha plus blur: the boards draw it over nothing; over figures it's what W1 flagged. Holding on any focus: Undo is autoFocused, so a mouse user's toast would never leave.
- **Touches.** index.css, Toast, TopBar, UserMenu, TagSections, TagDetailPanel, BudgetsPage, SubscriptionsPage/UpcomingRenewals/SubscriptionForm (classes only), SubmitButton, LedgerSection, PasswordSection, DataSection, InviteForm.
- **Tests.** Toast timing (user focus holds it; untouched leaves at 12 s, not before); tag chart labels the current bar, not a zero month. Layout and the Settings tint are checked in the browser (a class test is ruled out).
- **Risks.** Merge with X-05 (tag dialogs) and M5-05 (subscription rows): only class strings change in their files.

## Verify
Lane b, verify-member, 1440 / 834 / 768 / 390. Screenshots in /tmp/claude-1000/s/680743088559/scratchpad/x07/ (before-*, after-*).
- ✅ 1 Opaque surfaces: Filter by tag over the totals card @1440 no longer shows the figure through (before-filter-1440 / after-filter-1440); phone add sheet "Recently used" @390 hides Date, Description and Save under it (before-addsheet-tags-390 / after-addsheet-tags-390); bulk picker and toast @1440 opaque over the rows (before-bulkpicker-1440 and w1/24-bulk-added-1440 / after-toast-1440).
- ✅ 2 Toast: up at ~9 s, gone by ~14 s in the browser; tests: leaves at 12 s not 11.9 s, holds 60 s when the user tabs back in, holds after a key, releases when focus leaves. ⚠️ Departure: the autoFocused Undo alone doesn't hold it (DECISIONS), or a mouse user's toast would never leave.
- ✅ 3 Brand @834 and @768: "my-finance" leads the bar, account button folds to its 44 px avatar, no overflow (scrollWidth 834) (before-txns-834 / after-txns-834, after-txns-768).
- ✅ 4 Tag groups on the bordered group panel at 1440/834/390, No group stays plain (before-tags-* / after-tags-*).
- ✅ 5 Lone budget @1440 keeps half the row; @834 one column (before-budgets-1440 / after-budgets-1440, after-budgets-834).
- ✅ 6 Upcoming renewals @390 measured 358 px, the column's width (below the fold in after-subs-390; before-subs-390); Cadence tracks keep their width pressed or not, neighbouring labels 8–9 px clear of the pill @1440 (was 3–4 px) and 16–20 px in the 390 sheet (before-subs-1440 / after-subs-1440, after-subsheet-390).
- ✅ 7 Settings (member, currency locked): time-zone Save tinted, primary after a change, tinted again after saving; Change password tinted, primary while typed in; locked currency outlined; @390 currency, time zone and Save full width, card padding 20 (before-settings-* / after-settings-*). Not seen: the unlocked currency Save and the admin invite card at 390 (same classes).
- ✅ 8 Tag details: current bar labelled ("127" @1440 and 834, "1 362" @390; a 13-char figure stays inside the card); @834 the sheet heading's accent ring clears the dot (before-tagsheet-834 / after-tagsheet-834).
- Console: no errors. Web suite 532/532, lint, typecheck, format green (after rebase on ai-experiment).

## Report
✅ Floating surfaces opaque, toast 12 s with user-focus hold, and six board drifts fixed — branch X-07-surfaces-and-board-drift
Verified: 8/8 items + 3/3 criteria (1440, 834, 768, 390) · web suite 532, lint, typecheck, format
Commit title: fix(web): opaque surfaces, a toast that waits, and layouts that match their boards
Follow-ups: move `wholeUnits` from insights to lib/money (tags now imports it)
Follow-up: an autoFocused Undo toast leaves at 12 s unless the user engages; owner may want focus alone to hold it

