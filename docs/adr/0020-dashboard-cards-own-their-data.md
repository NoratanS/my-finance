# 0020 — Each dashboard card owns its data and its failure

Date: 2026-12-06 · Status: Experiment (ai-experiment run, awaiting owner)

**Context.** The dashboard grew over M3, M4 and M6: totals and recent transactions, budgets, then pinned insights. One combined read would make the slowest or failing part blank the whole page, and it would tie each milestone's API to the others.

**Decision.**
- Each milestone's card set has its own read. M3's cards share `GET /api/dashboard` (`DashboardPage`). The budgets card reads `budgetQueries` (`BudgetsCard`). Each pinned tile runs its own insight (`PinnedInsights`, `PinnedInsightTile`).
- Each card has its own skeleton and its own retry, so a failure stays inside that card while the rest of the page shows.

**Consequences.** Up to 8 requests on a cold dashboard against 3 Puma threads, a cost the architecture review notes. A new card brings its own query and failure state rather than widening `/api/dashboard`. DECISIONS: M3 dashboard (2026-12-05), M4-05, M6-09.
