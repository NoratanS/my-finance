# Follow-ups

Ideas and judgement calls left for later. One line each: `<slice id>: <what> → <suggested fix>`.
- M2-03: three more identical plus SVGs (TransactionList "Add tags", FirstRun, BulkTagging) → use PlusIcon
- M2-05: Transactions.test.tsx still hand-builds { data, meta: pageMeta() } at ~7 sites → use transactionPage()
- M2-04: FiltersChange vs FiltersUpdate are two updater shapes → one full-updater changeFilters
- M7-02: `GET /api/backup` size/time on prod is unchecked (Vercel 4.5 MB non-streamed limit; unknown whether measured before compression) → after deploy, time a throwaway 20k-transaction account (never the smoke user) and add Rack::Deflater or streaming if near the limit; also confirm `DELETE /api/account` keeps its JSON body through the rewrite (M7-03)
- M7-01: Blob download inside an installed iOS PWA (standalone) can't be verified by Playwright → check by hand on an iPhone before launch (M8)
- M2-04: the search box remounts when any other filter change commits (searchKey falls back to location.key), so keystrokes typed in that instant are lost → give the box a key only Clear and Back/Forward change
- M3-01 review: TagsPage.tsx:144 swaps cached data for the error alert when a background refetch fails (TanStack v5 isError with data) → show the error only when there is no data; consider one shared pattern in the architecture pass
- M3-01 review: the dashboard month is computed per render; a tab left open across midnight on a month change keeps the old month → refresh on focus or at midnight
- M7-01: Settings cards are max-w-[760px]; the tablet board shows ~786 at 834 → widen at md
- M7-02 (seam): pull Backup item schemas out as named components (BackupTransaction, BackupTag…); reword the 'kind gives the sign' note in backup.rb
- M7-01: CSV guard misses a leading U+00A0 or full-width ＝ (unproven in a real spreadsheet) → strip Unicode spaces before the guard check
- M4-02: root font is 15px, so min-h-11 (44px) targets render 41.25px and 2rem margins 30px app-wide → fix at the rem scale (touch targets in px or root 16px), not per page
- M3-02: the dashboard failed-refetch test uses recent: [] → add a row and assert the Recent region stays
- arch: 'isError swaps cached data' recurred in TagsPage, DashboardPage (fixed) and InsightsPage (fixed) → one shared rule or helper for 'error only when no data', applied app-wide
- M5-01: a list page left open past midnight shows no label on a row due yesterday (overdue computed server-side) → refetch on focus, or derive overdue client-side from today
- M5-01: a user whose subscriptions are all cancelled sees 'No subscriptions yet' → M5-05 must handle it
- M5-02: on a phone the sheet's Tags box has no fill, unlike the other fields (TagField's max-md row style); the card shows TagField's keyboard hint above the board's tags hint → a TagField variant for forms
- M4-03: editing a budget deleted elsewhere leaves focus undefined after Cancel (its opener is gone) and Save stays enabled → on budget-gone, close the dialog and focus the New budget button
- M5-02 / app-wide: 'if (saving) return' guards miss two clicks in one tick (act(click;click) sends 2 POSTs); real double-clicks are caught → a ref-based in-flight guard in one shared hook
- M2-08 review (pre-existing): a letter typed while a Back is landing undoes the Back (useFilterAddress.ts:33-38 replaces the entry Back landed on) → its own slice
- Transactions search has no debounce: each keystroke replaces the address and refetches → debounce ~250ms if load matters
- M3-04: Transactions' empty state loses focus to <body> after the first save (its opener is removed) → focus the header Add button
- arch (high): the 15px root font shrinks every rem-based 44px target (min-h-11/size-11 = 41.25px) and 2rem margins app-wide; lanes are pinning px one-off → decide once (root 16px, or a touch-target utility in px) and sweep
- M3-04: saving from Transactions' empty-state Add unmounts its opener, so focus falls to <body> → focus the header's Add after the first save, as the dashboard now does
- M4-04: spec helper ConcurrentWrite never rolls back its holder transaction when the write doesn't wait, so a failing race spec hangs instead of failing → rollback in ensure, plus a timeout
- M4-04: the warning-triangle icon is copied in 3 files (BudgetCard, SubscriptionList, MergeTagDialogs) → components/ui/WarningIcon
- M4-04: the Transaction#retag! race spec failed once in a full run (seed unknown) → watch for flakiness
