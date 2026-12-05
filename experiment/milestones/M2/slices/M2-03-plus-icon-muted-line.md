# M2-03 Extract the plus icon and the muted 13px header line

Status: ready · Blocked by: M2-02 · Boards: none (follows existing screens) · Source: GitHub #103 (read with `gh issue view 103 --comments`; read-only)

## What
GitHub #103 holds the full description and its grilled decisions. Those decisions are binding.

## Acceptance criteria
- One plus-icon component replaces the three SVG copies.
- The muted header line is one shared text style used by every page header that repeats it.
- The pages look the same as before at 1440 and 390.

## Out of scope
Anything beyond #103's own text.

## Design note
- **Approach:** a `PlusIcon` in `components/ui/PlusIcon.tsx`, shaped like `CloseIcon` (`size`, `className`), drawing the 14-box glyph (`M7 2v10M2 7h10`, stroke 2). It replaces the three copies #103 names: TagsPage (14), TagFilterPicker (12), TransactionsPage's phone Add button (18). The muted line becomes `pageHeaderLineClass` in `textStyles.ts`, next to `sectionTitleClass`. The four page headers (Dashboard, Transactions, Tags, Settings) use it and keep their own layout classes.
- **Departure:** TransactionsPage drew its plus on a 16 box (`M8 2.5v11…`). One glyph means its 18px phone icon gets about 0.3px more stroke and 0.5px longer arms. #103 calls it a copy, so there is no second path or variant flag.
- **Rejected:** a `PageHeader` prop or wrapper for the line (each page places it differently in its grid); swapping the other three exact plus copies in TransactionList, FirstRun and BulkTagging (beyond #103's text, so they become a follow-up).
- **Touches:** `PlusIcon.tsx` (new), `textStyles.ts`, `TagsPage.tsx`, `TagFilterPicker.tsx`, `TransactionsPage.tsx`, `DashboardPage.tsx`, `SettingsPage.tsx`.
- **Tests:** a pure markup refactor, so no new tests. The existing screen suites stay green, and full-page before/after screenshots at 1440 and 390 are compared (the admin's pages, plus the member's empty Tags for the empty-state button).
- **Risks:** the phone Add glyph above, which is checked by eye with an element screenshot.

## Verify
- ✅ One `PlusIcon` replaces the three SVG copies #103 names (TagsPage, both of its buttons; TagFilterPicker; TransactionsPage's phone Add).
- ✅ `pageHeaderLineClass` is the muted line in all four page headers that repeated it (Dashboard, Transactions, Tags, Settings).
- ✅ The pages look the same at 1440 and 390. Full-page before/after shots of Dashboard, Transactions, Tags and Settings (admin), plus the member's empty Tags and Transactions, are byte-identical except the 390 Transactions pages. There the only change is the phone Add glyph, which moved from the 16 box to the shared 14 box: an element shot compared by eye shows no visible difference.
- Suites: web lint, typecheck, format:check, vitest src/features (283 passed).

## Report
✅ One PlusIcon and one muted header-line style, pages unchanged — branch M2-03-plus-icon-muted-line
Verified: 3/3 criteria · web lint, typecheck, format, vitest features
Commit title: refactor(web): share the plus icon and the muted page header line (#103)
Follow-ups: three more exact plus SVGs (TransactionList "Add tags", FirstRun, BulkTagging) could use PlusIcon
