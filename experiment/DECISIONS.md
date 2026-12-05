# Decisions

Calls the run made on the owner's behalf. One line each: `<date> · <where> · <decision> — <why>`. Revert any by reverting its slice commit.

- 2026-12-05 · infra · Lanes get their own databases (`DB_SUFFIX` in database.yml) and ports (`VITE_PORT`/`API_PORT` in vite.config.ts), so slices that touch `api/` can run in parallel; only one migration-adding slice runs at a time — ADR 0015's "api slices run alone" would serialize M3–M6.
- 2026-12-05 · design · The canvas counts as approved (ADR 0004 gate waived by the owner for this run). Where a tablet or phone board is missing, the lane follows the patterns already built on Transactions and Tags at those widths.
- 2026-12-05 · M3 dashboard · One `GET /api/dashboard?month=` read feeds M3's cards, so they share one skeleton and one "Couldn’t load your dashboard." retry; M4 and M6 bring their own data — reusing `/api/transactions` would take three requests and throw away 50+ rows, and still lack the untagged amount.
- 2026-12-05 · M3 dashboard · The browser sends the header's month (the user's zone, via `todayIn`), so the header and the figures always name the same month — the header renders before the request, and the API alone would differ at the boundary or where the browser lacks the zone.
- 2026-12-05 · M3 dashboard · The untagged nudge counts all time and shows the sum of every untagged amount, either kind, unsigned; it's hidden at 0 and links to Transactions with Untagged and All time — M2's "Review N untagged" is all-time, and the linked list's count matches the pill's.
- 2026-12-05 · M3 dashboard · Recent transactions shows the 8 newest over all time; each row links to its month's Transactions list, "View all" to All time; a blank description reads "No description", and dates outside this year carry the year — on the 1st a month-scoped card would be empty exactly when it's needed.
- 2026-12-05 · M3 dashboard · With transactions but none this month, the cards show zeros ("0 transactions this month"); first run shows only when the user has no transactions at all — a new month isn't a new account.
- 2026-12-05 · M3 dashboard · No Budgets or Pinned insights placeholders; Recent takes the full row until M4 puts Budgets beside it — a card belongs to the milestone that builds its data.
- 2026-12-05 · M3 dashboard · Phone keeps Spent and Income under the Net (TotalsCard's phone pattern), though the MoreSheetPhone backdrop draws Net only, and the caption drops "this month" as that board does — a blurred backdrop isn't a spec for dropping data.
- 2026-12-05 · M3 dashboard · Large net, spent and income values wrap before the currency code rather than overflow, at every width — a 40px "+12 345 678,90 PLN" can't fit a 390 card on one line.
- 2026-12-05 · M3 dashboard · Add transaction sits in the dashboard header (with "+" in the phone bar), not in the TopBar as Main draws it, and is hidden in first run, where the first-run button opens the dialog — that matches Transactions, and the screen keeps one primary.
- 2026-12-05 · M2-06 · Also switched Signup's and Transactions' `vi.waitFor` calls, beyond #94's two files — the slice AC asks for none left in `web/src`, and it is the same one-line change.
- 2026-12-05 · M2-06 · Also switched Signup's and Transactions' `vi.waitFor` calls, beyond #94's two files — the slice AC asks for none left in `web/src`, and it is the same one-line change.
- 2026-12-05 · M2-07 · `scroll-padding-top` takes two TopBar heights (57.25px md, 64.75px lg), not one — the TopBar's padding changes at lg, and #102 asks for the bar's height.
