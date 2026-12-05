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
