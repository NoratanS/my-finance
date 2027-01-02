# X-10 Search waits for the typing, Back wins, and every save fires once

Status: ready · Blocked by: none · Boards: none · Source: FOLLOWUPS (M2-08 review, M5-02, Transactions search, X-07).

## What
1. **Back while typing.** A letter typed while a Back is landing undoes the Back: `useFilterAddress.ts` (~:33-38) replaces the history entry Back just landed on. Back must win: a pending search write that started before the popstate is dropped.
2. **Search debounce.** Each keystroke replaces the address and refetches. Debounce the address write (~250 ms); the input itself stays instant, and Enter or blur writes at once.
3. **One in-flight guard.** `if (saving) return` guards miss two clicks in one tick (act(click; click) sends 2 POSTs). Add one shared ref-based hook (for example `useOnce`/`useInFlight`) and use it in every form submit: transaction, budget, tag, group, subscription, and settings forms. ConfirmDialog already has one; reuse its approach, or move it into the hook and have ConfirmDialog use the hook.
4. **wholeUnits** moves from features/insights to lib/money; insights and tags import it from there.

## Acceptance criteria
- A test where typing during Back leaves the URL at the Back target (red first).
- A test where 5 fast keystrokes give 1 address write and 1 request; Enter writes at once.
- A test per form where act(click; click) sends 1 request (red first on at least two of them).
- No `if (saving) return` / `if (pending) return` submit guards left (grep in Verify).
- Browser check at 1440: type a search, press Back mid-typing; the list and URL match the Back target.
- Web suite, lint, typecheck and format green.

## Out of scope
Server-side idempotency.

## Design note
- **Approach.** (1+2) `useSearchWrite` holds the typed q for 250 ms, then writes it through `showFilters` (replace, keepSearchBox); Enter and blur write at once. Every write goes through one gate that reads the router's own state (`UNSAFE_DataRouterContext`), which knows of a Back before React renders it: while a navigation is loading the write waits; it is dropped unless the address is still where the letters were typed or was moved by the page's own keepSearchBox changes (so Back, Forward, Clear and links win). Leaving the page drops it. (3) `components/ui/useOneAtATime(run)` claims a ref in the call itself and releases when run's promise settles. Forms pass `mutation.mutateAsync` and call the result where they called `mutate` (same per-call callbacks); ConfirmDialog and the Merge dialog wrap their async confirm. (4) `wholeUnits` moves to `lib/money` with its test.
- **Rejected.** Pop detection from render (`useNavigationType`): a write fired while Back is loading would still cut it short. Releasing on `onSettled` or on a render with `isPending` false: the first is skipped once the observer detaches, the second never sees a mutation that settles before React renders it pending. A `start`/`end` pair per form: three edits per form where lanes a and d are editing.
- **Touches.** transactions (TransactionsPage, TransactionFilterBar, new useSearchWrite), 14 submit sites (transaction, budget, subscription, new/rename/colour tag, group, ledger ×2, password, invite, sign in, signup, reset password), ConfirmDialog, MergeTagDialogs, lib/money, insightWords, ColumnChart, TagDetailPanel.
- **Tests.** SearchAddress.test (a letter and Enter while Back loads, 5 letters → 1 write + 1 request, Enter/blur at once, Clear wins); useOneAtATime.test (each form, act(click; click) → 1 request; all 14 fail with the guard disabled); wholeUnits in money.test.
- **Risks.** `UNSAFE_DataRouterContext` is a React Router export marked unsafe; it is read-only here, and a router upgrade that drops it fails typecheck. Old tests that typed and went Back at once now press Enter first.

## Verify
Verified 6/6 criteria (desktop 1440; no layout change)
- ✅ Typing during Back: SearchAddress.test "a letter typed while Back lands…" was red on the old code (`?kind=income&q=z`), green now; Enter while Back loads also lands on the Back target.
- ✅ 5 fast keystrokes → 1 address write, 1 request; Enter and blur write at once (SearchAddress.test). Browser: "zabka" typed at 40 ms/letter sent one `transactions?q=zabka`.
- ✅ act(click; click) → 1 request for all 14 submit sites (useOneAtATime.test); red on transaction and tag first, and all 14 fail with the guard disabled.
- ✅ `grep -rnE "if \((saving|pending|creating|signingIn)\) return" web/src` → none.
- ✅ Browser 1440: on `?kind=expense`, typed "za", Back, "b" while Back landed → URL `/transactions`, box empty, Expense not pressed, totals "December 2026 · all types".
- ✅ Web suite 554/554, lint, typecheck, format green.
Console/network: clean (0 errors, no 4xx/5xx beyond the signed-out session check).

## Report
```
✅ Search waits 250 ms (Enter/blur at once) and Back wins over a pending search; one useOneAtATime guard sends every submit once; wholeUnits in lib/money — branch X-10-search-and-submit-guards
Verified: 6/6 criteria · web suite 566/566, lint, typecheck, format (after rebase)
Commit title: fix(web): search waits for the typing, Back wins, and every save fires once
Follow-ups: useSearchWrite reads React Router's UNSAFE_DataRouterContext (only it knows of a Back before render); recheck on router upgrades
```
