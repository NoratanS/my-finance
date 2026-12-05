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
