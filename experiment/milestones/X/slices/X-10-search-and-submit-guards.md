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
