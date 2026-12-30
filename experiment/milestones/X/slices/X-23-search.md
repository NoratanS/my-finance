# X-23 Search waits for the typing, keeps Back, and stays fast over all time

Status: ready · Blocked by: none · Boards: Transactions · Source: FOLLOWUPS (no debounce; M2-08 Back undone by typing; X-17 all-time search).

## What
1. **Debounce**: each keystroke in Transactions search replaces the address and refetches. Wait ~250 ms after the last key; the field shows what's typed at once.
2. **Back**: a letter typed while a Back is landing undoes the Back (useFilterAddress.ts replaces the entry Back landed on). Fix it with the debounce in mind; a test pins it.
3. **All-time search index**: the leading-% unaccent ILIKE takes ~40 ms at 5 years (X-17 heavy seed). Add a pg_trgm GIN index on an immutable unaccent wrapper and make the query use it; EXPLAIN before/after in Verify. This is the only migration in flight.

## Acceptance criteria
- Tests for 1 and 2 (fake timers); a request spec still proves accent-insensitive search.
- Browser at 1440 and 390: typing "netf" sends one list request; Back after a search lands on the previous filter.
- EXPLAIN shows the index at the heavy seed; timing before/after.
- api and web suites, rubocop, brakeman, lint, typecheck, format green; openapi-drift clean.

## Out of scope
Search across other pages.

## Design note
- **Approach.** Items 1 and 2 shipped in X-10 (`useSearchWrite`: 250 ms after the last letter; a write that meets a Back in flight waits, then drops), pinned by SearchAddress.test ("five quick letters write the address once and ask for the list once", "a letter typed while Back lands…"); this slice re-checks them in the browser and marks their FOLLOWUPS lines. Item 3: enable `pg_trgm` and add a GIN `gin_trgm_ops` index on `translate(description, <accented>, <plain>)`; `Transaction.matching` folds both sides with that same expression and uses ILIKE. The letter lists live once in `DescriptionFold` (app/models), built from Latin-1 and Latin Extended-A letters that decompose to an ASCII letter, plus ł ø đ ħ ı.
- **Departure.** The slice asks for an immutable unaccent wrapper. A custom SQL function can't be dumped to schema.rb (CI's `db:prepare` loads it), and structure.sql needs pg_dump, which is 16 locally against an 18 server. `translate` is an immutable built-in, so the index lives in schema.rb. The cost: folding covers the listed Latin letters, not unaccent's full rules (ligatures, fullwidth forms). The existing spec on fullwidth ％ ＿ stays true, since they now match only themselves.
- **Amended while measuring.** `translate` over 170 letters costs more per row than unaccent (totals for a 1–2 letter search went 8 → 75 ms), and trigrams can't serve fewer than three letters in a row. So `matching` uses the indexed fold only when the search has three alphanumerics in a row, and unaccent otherwise, as before.
- **Rejected.** structure.sql (pg_dump mismatch, CI churn). A Ruby-maintained folded column (bulk inserts bypass it, and the data is duplicated). The `fx` gem (new dependency).
- **Touches.** a migration, schema.rb, transaction.rb, models/description_fold.rb, the transaction request spec (folding cases).
- **Tests.** Request specs: accents both ways (zabka → Żabka, Żabka → zabka), case, % and _ stay literal. EXPLAIN at the heavy seed, before and after.
- **Risks.** Changing the letter lists needs a reindex migration (said in its comment). Searches under 3 letters can't use trigrams, so they fall back to the user index, as today.

## Verify
Lane b, the heavy seed (`heavy@example.com`, 20 000 transactions over five years), wall-clock means of 10 runs, uncached.
- ✅ 1 debounce. SearchAddress.test (X-10) says five quick letters write the address once and ask for the list once. In the browser at 1440 and 390, typing "netf" sent one list request (`?period=all&kind=income&q=netf`).
- ✅ 2 Back. SearchAddress.test (X-10) covers a letter, and Enter, typed while a Back lands. In the browser at 1440 and 390: Income, type "netf", then Expense; Back lands on `kind=income&q=netf` with "netf" in the box, and a second Back lands on `period=all` with the box empty. A search replaces its own entry by design ("Back skips half-typed words").
- ✅ 3 index. EXPLAIN for "netf" at the heavy seed: before, an index scan on user_id with 20 000 rows removed by the filter (24.1 ms list, 17.8 ms count). After, a Bitmap Index Scan on `index_transactions_on_folded_description` (0.12 ms under EXPLAIN). Wall clock before → after, as list of 50 / count / sum in ms: "netf" 12.4/10.6/9.5 → 0.9/1.0/0.9; "service 24" 9.6/9.6/9.7 → 1.3/1.9/0.9; "ser" 1.2/8.9/8.8 → 3.7/3.3/4.3; "s" and "se" keep the unaccent path (~1/9/9, unchanged). Request specs still prove accent-insensitive search (zabka/lodz/ŻAB) and literal % _ ％ ＿ ＼. A model spec pins that the index can answer `matching`, Western letters fold, and short searches fold without it.
- ✅ Gates: rspec 719, rubocop, brakeman 0 warnings, openapi-drift clean, web 660 tests, lint, typecheck, format. Console clean.

## Report
✅ All-time search uses a pg_trgm index over translate()-folded descriptions; debounce and Back (built in X-10) re-checked in the browser — branch X-23-search
Verified: 4/4 criteria · rspec 719, web 660, rubocop, brakeman, openapi-drift, lint, typecheck, format
Commit title: perf(api): all-time search uses a trigram index over folded descriptions
Follow-ups: none
