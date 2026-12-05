# X-13 Subscriptions and phone rows read right and keep a draft

Status: ready · Blocked by: X-08, X-11 (same subscription files) · Boards: Subscriptions.dc.html, Transactions*.dc.html, TagDialogs · Source: walkthrough experiment/walkthroughs/W2-m5-m6.md (minors and polish on subscriptions, rows, tag pickers, merge copy).

## What
1. Tag filter pickers (Insights Tagged, Transactions Filter by tag) clear their query after a tag is added, and say "No tag matches" when the list is empty, as TagField does.
2. Overdue Pause: the reason is visible text under the row or in the menu (aria-describedby), not only a title tooltip.
3. Subscription form (dialog and sheet): Esc on a changed form asks "Discard changes?" (Keep editing / Discard), using X-06's DiscardConfirm or ConfirmDialog.
4. Phone rows: a long subscription name truncates with an ellipsis (full name in the accessible name) and a wide price drops below it; on Transactions a 999 999 999,99 row keeps its ⋯ and date inside the card. No sideways scroll at 390.
5. Mark as paid status names the booked date ("Recorded 60,00 PLN for Netflix on 28 Nov.").
6. Saving an edit announces "Saved Spotify."; the dialog's header button reads "Close", not "Cancel".
7. Merge/delete copy: a subscription carrying both tags isn't counted as moving (as transactions already aren't), and lines at 0 are hidden.

## Acceptance criteria
- A test per item; 4 also in the browser at 390 with the W2 data (screenshots in Verify).
- Web suite, lint, typecheck, format green.

## Out of scope
Server changes.
