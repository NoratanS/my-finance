# X-20 Each page loads its own code

Status: ready · Blocked by: none · Boards: none (loading states follow the existing skeletons) · Source: X-17 (one 742 kB JS chunk).

## What
The SPA ships as one 742 kB chunk. Split it per route with React.lazy (or the router's `lazy`), so sign-in and the dashboard don't download Insights' charting or Settings. Keep the shell (TopBar, tab bar, auth) in the main chunk. While a route chunk loads, show that page's existing skeleton or a neutral one that matches the shell, with no layout jump. A failed chunk load (deploy in between) shows a retry ("This page didn't load. Reload") rather than a blank page.

## Acceptance criteria
- `npm run build` before/after chunk table in Verify: main chunk at least 40% smaller; each route a chunk.
- Browser at 1440 and 390 (built bundle via `vite preview` against the lane API): every page opens; network shows the route chunk on first visit only; no layout jump (screenshots).
- A test for the failed-chunk retry (mock the import to reject).
- Web suite, lint, typecheck, format green.

## Out of scope
Prefetching strategies beyond the router's default; server changes.

## Design note
- **Approach:** in `appRouter.tsx`, every page (shell's 7 + sign-in, signup, reset) becomes `React.lazy` through one `lazyPage(import, name)` adapter in `features/shell/`, whose `.catch` throws a `PageLoadFailed`; each route element gets its own `<Suspense>`, keyed by page (a reused boundary would hold the last page inside the router's transition). Signed-in pages fall back to a neutral `PageLoading` (title bar + card in the boards' skeleton tokens); public pages to nothing (their centred card has no stable frame to draw, the chunk is a few kB, and a status there would read before the page's own). Pathless routes with `errorElement: <PageLoadError />` sit inside the shell and around the public routes: it shows "This page didn’t load." + Reload (full `location.reload()`, since lazy caches the rejection and the old hash is gone after a deploy) and rethrows anything else to `AppError` as today.
- **Rejected:** the router's `lazy` (holds the old page during navigation, so no loading state ever shows; its parallel fetch with the session loader is the one thing lost); importing each page's own skeleton (they live in page modules, which would pull the page back into main); detecting chunk errors by message (browser-specific).
- **Touches:** `web/src/appRouter.tsx`, `web/src/features/shell/{lazyPage.ts,PageLoading.tsx,PageLoadError.tsx}`, a new router test. Page files untouched (lanes c, d edit them).
- **Tests:** `pageLoading.test.tsx`: a deferred Tags import shows the skeleton in place of the last page; a test file whose hoisted `vi.mock` factory throws for one page: the alert and Reload show inside the shell, Reload reloads; the existing suite covers every lazy page rendering.
- **Risks:** `renderApp` tests now cross an async import (any `getBy*` straight after render breaks); Vercel's catch-all rewrite answers a missing old chunk with `index.html` (200, text/html), which must still reject the import — checked in Verify by deleting a chunk from `dist`. No caching headers in the repo; `vercel.json` stays untouched.

## Verify
Built bundle via `vite preview` (:5181) against lane-a Rails (:3011), member seed, Chromium at 1440×900 and 390×844. Screenshots in the lane scratchpad `x20/`.

| chunk | before | after |
|---|---|---|
| main `index-*.js` | 749.92 kB (gzip 218.55) | 276.03 kB (gzip 86.64), −63% |
| pages | (in main) | SignIn 3.4 · ResetPassword 3.1 · Signup 5.7 · Dashboard 12.4 · Budgets 14.8 · Settings 21.8 · Subscriptions 29.6 · Transactions 34.6 · Insights 34.7 · Tags 44.1 kB |
| shared | — | two vendor-ish chunks (106 kB forms/zod, 129 kB) loaded with sign-in; smaller helpers by the pages that share them |

- ✅ Main chunk at least 40% smaller (−63%); each of the 10 routes is its own chunk.
- ✅ Every page opens at 1440 and 390 (sign-in, then all 7 signed-in pages by client navigation); each route chunk downloads on the first visit only (second pass: no JS requests); no console errors, no failed requests.
- ✅ No layout jump: while a chunk is held back, the shell stays put and a neutral skeleton (title bar + card) takes the page's place, then the page replaces it (`fallback-tags-*`, `loaded-tags-*`). At 1440 the bar sits ~20px above the real title, and at 390 the phone header bar comes with the page, so the content swaps without moving the shell.
- ✅ Failed chunk: answering the Insights chunk the way Vercel's catch-all rewrite would (200 `text/html` index.html) shows "This page didn’t load." + Reload inside the shell; Reload brings Insights back. Test: `pageLoading.test.tsx` (mocked import rejects; Reload calls `location.reload`).
- ✅ Web suite 649/649, lint, typecheck, format green (after rebase on ai-experiment).
- axe on the skeleton and failure states: no serious or critical (moderate `page-has-heading-one`, transient states). `vercel.json` unchanged; the repo sets no caching headers.

## Report
```
✅ Each page loads its own chunk (main 750 → 276 kB, −63%), with a shell skeleton while it loads and a Reload when it fails — branch X-20-split-per-route
Verified: 5/5 criteria (1440, 390) · web suite 649, lint, typecheck, format, vite build
Commit title: perf(web): each page loads its own code, with a skeleton while it loads and a reload when it fails
Follow-ups: sign-in pulls two shared chunks (106 + 129 kB, forms/vendor), splitting them is a separate call; no Cache-Control for /assets in vercel.json (hashed chunks could be immutable)
```
