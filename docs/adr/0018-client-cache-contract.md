# 0018 — The client cache contract

Date: 2026-12-06 · Status: Experiment (ai-experiment run, awaiting owner)

**Context.** Every page reads through TanStack Query. Without a shared rule, each save picked its own invalidations, a delete briefly showed the deleted row, a failed background refetch replaced good data with an error, and a tab left open overnight kept yesterday's "due" and "this month".

**Decision.**
- **Refresh by kind of change.** `staleAfter` in `web/src/api/refresh.ts` maps each kind of change (transaction, tag, payment, …) to the queries it can move. `useRefresh(kind)` is how a save refreshes. `refresh.test.tsx` fails on an `invalidateQueries` anywhere else, apart from a short listed set of exemptions (session, signup, reset, `useToday`).
- **A delete drops before it refreshes.** `useRefresh(kind).without(id)` removes the record from cached lists at once. The refresh then corrects totals and counts, and a failed reload can't bring the record back.
- **Cached data beats a failed reload.** Pages branch on `isLoadingError`, so an error shows only when there is nothing cached to show.
- **A new day re-reads everything.** `useToday` (`web/src/lib/useToday.ts`) invalidates every query when the user's date turns, checked on focus, on visibility, and once a minute.

**Consequences.** A new query joins the `staleAfter` table. A new mutation names its kind instead of choosing invalidations. DECISIONS: X-02, X-03, X-14, X-19.
