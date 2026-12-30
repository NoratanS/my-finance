# X-13 Subscriptions and phone rows read right and keep a draft

Status: ready · Blocked by: none (X-08, X-11 merged) · Boards: Subscriptions.dc.html, Transactions*.dc.html, TagDialogs · Source: walkthrough experiment/walkthroughs/W2-m5-m6.md (minors and polish on subscriptions, rows, tag pickers, merge copy).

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

## Design note
- **Approach:** (1) TagFilterPicker clears its query after a pick (click or Enter) and its foot says "No tag matches “…”" when nothing does. (2) The overdue reason becomes text: a note row under the table row and a line under the menu's Pause, each linked by `aria-describedby`; the `title` goes. (3) DiscardConfirm moves to `components/ui` with a `noun` ("Discard this subscription?"); SubscriptionForm takes `onDirtyEscape`, which SubscriptionDialog uses to open it. (4) Phone rows wrap: the name truncates on a fixed basis, and the price or amount drops under it when it can't fit beside it. (5) The toast names the charge date ("on 28 Nov", with the year when it isn't this year). (6) The page toasts "Saved Spotify." from the saved row; the header button reads "Close". (7) `mergeOutcome` takes the subscriptions carrying both (counted from the subscriptions list, fetched only when the tag has any), and `deleteLines` hides 0 rows.
- **Rejected:** a server count of subscriptions carrying both (out of scope); putting the hint inside the Service cell or the menuitem (that changes row and item names other tests read); a second DiscardConfirm (the third copy would follow).
- **Touches:** tags/TagFilterPicker, tagDependents, MergeTagDialogs; subscriptions/SubscriptionList, SubscriptionActions, SubscriptionForm, SubscriptionDialog, SubscriptionsPage; transactions/TransactionList, TransactionDialog; ui/DiscardConfirm.
- **Tests:** new SubscriptionPolish.test.tsx and TagFilterPicker.test.tsx; TagEdit.test.tsx merge and delete cases. Three Subscriptions.test.tsx assertions change wording only (toast date, Close).
- **Risks:** lane b edits Subscriptions.test.tsx and lane d edits MergeTagDialogs, so rebase conflicts are likely there. Jsdom can't see the layout in item 4, so that one rests on the browser check.
- **Departure:** the discard title reads "Discard this subscription?" and not "Discard changes?", to match the transaction form's wording.

## Verify
I checked lane a (Rails :3011, Vite :5181) as verify-member, with W2-like data added through the API: Music and Streaming on Tidal, a 999 999 999,99 PLN yearly "Ubezpieczenie domu i samochodu (pakiet rodzinny)", and a 999 999 999,99 PLN transaction. Screenshots are in /tmp/claude-1000/s/680743088559/scratchpad/lane-a/.
- ✅ 1 · At 1440, Transactions Filter by tag: "eat" then Enter picks Eating out (?tag=16) and empties the query. "zzz" reads "No tag matches “zzz”.". The Insights Tagged picker does the same ("qq") (06).
- ✅ 2 · At 1440, OVH domain (overdue) shows the reason as text in its Service cell. "Pause OVH domain" is described by that text and has no title (02). At 390, the menu's Pause has a line under it, linked by aria-describedby (09).
- ✅ 3 · At 1440, I edited Spotify's price and pressed Esc: "Discard this subscription?" opened (03). Keep editing put focus back in Price with 99,99 kept. Esc then Discard closed it, and the price stayed 23,99. At 390, clearing Service in the sheet and pressing Esc asks the same (10).
- ✅ 4 · At 390, the long name truncates with "…". The row button's name holds the full name. The price sits under it, scrollWidth is 390 (08). On Transactions the big row's amount drops under "Big one · 3 Dec", ⋯ stays inside the card on every row, and scrollWidth is 390 (12). At 834 both pages are 834 wide.
- ✅ 5 · Mark as paid on OVH domain said "Recorded 59,88 PLN for OVH domain on 28 Nov." with "Next charge 28 Nov 2027." under it (05). I then used Undo.
- ✅ 6 · The Edit dialog's header button reads "Close" and takes focus on open. Saving notes announced "Saved Spotify." (04).
- ✅ 7 · Merging Music into Streaming, where Tidal carries both and Music has no transactions, shows no count lines. Deleting Music lists only "1 subscription loses the tag" (07).
- Console clean; no 4xx/5xx from the app (the one 400 was my own seeding PATCH).

## Report
```
✅ Subscriptions and phone rows read right and keep a draft: pickers clear, Pause says why, Esc asks, rows wrap, toasts name the date and the save, merge counts only real moves — branch X-13-subscriptions-and-rows
Verified: 7/7 criteria (1440, 834, 390) · web suite 619/619, lint, typecheck, format
Commit title: feat(subscriptions): subscriptions and phone rows read right and keep a draft
Follow-ups: with a 12-digit subscription price, the Subscriptions table squeezes Service at 834–1440 and the Monthly equivalent overlaps Charged this month (pre-existing)
```
