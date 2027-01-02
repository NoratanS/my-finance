# M5-05 Pause, resume, cancel and restore; the Current / Cancelled switch

Status: ready · Blocked by: M5-04 · Boards: Subscriptions.dc.html (Pause/Resume row buttons, paused row, "Current / Cancelled" switch, "5 current"); the 390 switch follows `TagsPage.tsx`'s phone period switch · Migration: no
Touches: `api/app/models/subscription.rb` (status changes), `api/app/models/charge_schedule.rb` (roll-forward), `api/spec/models/charge_schedule_spec.rb`, `api/app/controllers/subscriptions_controller.rb` (status in update), `api/spec/requests/subscriptions_spec.rb`, `api/spec/models/subscription_spec.rb`, `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/subscriptions/*` (SubscriptionActions, SubscriptionList, SubscriptionsPage, subscriptionsAddress, useChangeStatus, Subscriptions.test.tsx), `GLOSSARY.md`

## What
`PATCH /api/subscriptions/:id {status}` accepts active, paused or cancelled (grilling 21–24, 26–27, 59, 73). Going to active from paused or cancelled rolls a past next charge forward by whole steps (same `charge_day`) to the first charge on or after today, and records nothing.

**Row actions.**
- ≥ md: each active or paused row gets the board's first row button, "Pause <name>" (pause icon) or "Resume <name>" (play icon).
- The ⋯ menu gains "Cancel subscription" on active and paused rows.
- 390: Pause/Resume go in the ⋯ menu, since there is no room for a second button.

**Switch.** The header gets the board's "Current / Cancelled" segmented switch, kept as `?list=cancelled`.
- The Cancelled list holds cancelled rows A–Z, with Status "Cancelled", Next charge "—" and Per month "—". Its ⋯ offers "Restore" and "Delete". The header reads "N cancelled".
- The summary and right column stay as they are, since they describe current subscriptions.
- An empty Cancelled list reads "Nothing cancelled."
- After cancel or restore moves a row out of the shown list, focus goes to the page title with an announcement. Toasts confirm each change, or "Couldn’t <verb> <name>." on failure.

**Glossary.** Add "Paused" and "Cancelled" to `GLOSSARY.md` (wording in the PRD).

## Acceptance criteria
- [ ] Request and model spec (time frozen):
  - pausing drops a row from the meta Monthly equivalent and makes `overdue` false;
  - resuming a monthly subscription paused since its charge on 31 Aug, on 15 Oct, sets the next charge to 31 Oct and records no transaction;
  - restoring a yearly 29 Feb 2028 one on 1 Mar 2029 gives 28 Feb 2030;
  - an unknown status is a 422, and another user's subscription is a 404.
- [ ] The contract is regenerated with `bin/openapi-drift`.
- [ ] 1440:
  - Rows show the board's Pause button. Pausing Netflix greys the row and shows "Paused" with its icon, moves the row below the active ones, drops 60,00 from the Monthly equivalent, removes Netflix from Upcoming, and keeps "5 current".
  - "Resume Zdrofit gym" makes it Active, with a next charge on or after today.
  - ⋯ → "Cancel subscription" removes the row and makes the header "4 current".
  - "Cancelled" shows it, with "1 cancelled" and the address `?list=cancelled`. Reload keeps the view, and Back returns to Current.
  - ⋯ → "Restore" brings it back.
- [ ] 834: the switch sits right of the title as at 1440. Pause/Resume and ⋯ stay 44px targets in the table.
- [ ] 390:
  - The switch is full width under the title.
  - ⋯ offers Pause or Resume, Mark as paid (when due), Edit, Cancel subscription and Delete on current rows, and Restore and Delete on cancelled ones.
  - A cancelled row reads "Cancelled" in place of the next charge.
- [ ] The switch is a labelled group ("List") of `aria-pressed` buttons. Focus lands on the "Subscriptions" heading after a row leaves the shown list. Every status change announces its result (web tests).

## Out of scope
Tag merge/delete (M5-06).

## Orchestrator notes
- A user whose subscriptions are all cancelled currently sees "No subscriptions yet" (SubscriptionsPage.tsx:43). Fix that here.

## Orchestrator notes (from the M5-03 hunt)
- Any lock over several tag rows takes them in id order (`.order(:id).lock(...)`), as Tag#merge_into! does. Unordered locks deadlocked a payment against a merge.

## Design note
- **Approach.** `status` joins PATCH only (`SubscriptionUpdate`; create keeps active), through `Subscription#edit!`: row lock, `refuse_if_moved`, assign. Read under the lock, a real paused/cancelled → active change rolls a past next charge forward with `ChargeSchedule#first_on_or_after(date, today)` (whole steps on `charge_day`, clock-free) and keeps `charge_day`; active → active never rolls, so an overdue charge isn't skipped. A status-only change takes the row lock alone (no tags, no charges), so it can't invert the tags → row → charges order; a payment then sees "isn't active", a pause after a payment sees the stepped date.
- **Web.** `useChangeStatus` (PATCH `{status}`, plus `seen_next_charge_on` on Resume/Restore, the only ones that move the date; 409 reloads, 404 drops the row). Pause/Resume row button (≥ md) and ⋯ items; `ListSwitch` group "List" pushes `?list=cancelled` (Current drops it, so Back returns). Cancelled list A–Z via `aToZ`, "—" for next charge and per month, ⋯ Restore + Delete, phone row not a button (nothing to edit). Cancel has no confirmation (grilling 24: Restore is the undo). Focus to the title + aria-live line when a row leaves the shown list; toasts per change.
- **Rejected.** A `Subscriptions::StatusesController` (status is a field of the resource; the slice names `update`); a confirmation for Cancel (grilling 24); sending `seen_next_charge_on` on pause/cancel (they don't move the date, so a stale tab would get a needless 409).
- **Touches.** subscription.rb, charge_schedule.rb, subscriptions_controller.rb, their specs, openapi + schema.d.ts, `features/subscriptions/*`, GLOSSARY.md.
- **Tests.** Request: pause drops the meta total and overdue; resume 31 Aug → 31 Oct on 15 Oct, no transaction, anchor kept; restore 29 Feb 2028 → 28 Feb 2030 then 29 Feb 2032 next; unknown status 422; other user 404; stale resume 409; edit opened before a resume 409. Model races: pause vs payment both ways, resume vs edit in flight. Web: switch round trip, menus, toasts, focus.
- **Risks.** X-05 rewrites the delete dialogs: keep delete wiring untouched for a small rebase. All-cancelled user gets "No current subscriptions" with the switch still shown, not "No subscriptions yet".

## Verify
Lane a (rails :3011, vite :5181), seeded verify-member, today 5 Dec 2026.
- ✅ Specs (time frozen): pause drops the row from meta Monthly equivalent and `overdue` is false; resume on 15 Oct of a monthly paused since 31 Aug → 31 Oct, no transaction, `charge_day` 31; restore of yearly 29 Feb 2028 on 1 Mar 2029 → 28 Feb 2030, `charge_day` 29; unknown status 422; another user's 404. Also: stale resume 409, edit opened before a resume 409, a date sent with a resume still validated; races (pause vs payment both ways, resume vs edit) in `subscription_spec.rb`.
- ✅ Contract: `bin/openapi-drift` regenerated (`SubscriptionUpdate.status`) and clean after the rebase.
- ✅ 1440: Pause buttons on each current row. Pause Netflix → "Paused" with icon, row greyed below the active ones (OVH|iCloud+|Spotify|Zdrofit|Netflix), Monthly equivalent 101,97 → 41,97, Netflix gone from Upcoming, "5 current", focus kept on "Resume Netflix" (it fell to the body before 7eff98b's fix). Resume Zdrofit gym → Active, 1 Jan 2027 (from 1 Nov, first on or after today), and it joins Upcoming ("In 27 days · 1 Jan 2027"). ⋯ → Cancel subscription → "4 current", focus on the h1, "Netflix cancelled." announced. Cancelled → `?list=cancelled`, "1 cancelled", row "Cancelled — 60,00 PLN / mo —". Reload keeps it, and Back returns to `/subscriptions` with Current pressed. ⋯ → Restore brings it back ("Nothing cancelled.", "0 cancelled"). The last rows' menus used to scroll inside the table's overflow wrapper, so the wrapper was removed (the 680px table fits from 768 up).
- ✅ 834: the switch sits right of the title on the same row (h1 x24–595, switch x611 w199); Pause and ⋯ are 44×44 in the table.
- ✅ 390: the switch is full width under the title (358 wide). ⋯ offers Pause, Mark as paid, Edit, Cancel subscription, Delete (OVH, due); Resume, Edit, Cancel subscription, Delete (paused); Restore, Delete (cancelled). A cancelled row reads "Cancelled" in place of the date and isn't a button. A keyboard ⋯ → Pause keeps focus on the moved row's ⋯.
- ✅ a11y (web tests): the switch is a group "List" of `aria-pressed` buttons; focus lands on the "Subscriptions" heading after cancel or restore; a toast for every change, "Couldn’t pause Netflix." on failure, and a refused Resume (409) reloads the moved date.
- ✅ Review fixes (coordinator's calls). Status moves follow the rules: cancelled → paused is a 422. A `seen_status` mismatch is 409. Pausing an overdue row is a 422 with the hint; on the web, Pause there is `aria-disabled` and pressing it shows the hint (seen live). Mark as paid refused as not active reloads the list (web test).
- ✅ No table overflow from 768 to 1440. The left column's basis is now the table card's minimum (basis-178 = 712px), so the columns wrap below 1140. Table right edge ≤ card right edge at every width:
  - 768: table 40–728, card 24–744, stacked.
  - 1030: table 48–982, card 32–998, stacked.
  - 1100: table 48–1052, card 32–1068, stacked.
  - 1124: table 48–1076, card 32–1092, stacked.
  - 1139: table to 1091, card to 1107, stacked.
  - 1140: table to 728, card to 744, Upcoming at x768, two columns.
  - 1280: table 88–828, card 72–844, Upcoming at x868.
  - 1440: table 168–908, card 152–924, Upcoming at x948.
  - Page scroll width equals the viewport at every width.
- Console/network: clean (only the signed-out session probe on /sign-in).

## Report
```
✅ Pause, resume, cancel and restore through PATCH status (status moves, seen_status and seen_next_charge_on 409s, an overdue row can't be paused, race specs), the Current / Cancelled switch, and columns that wrap before the table overflows — branch M5-05-pause-cancel
Verified: 6/6 criteria (768–1440, 834, 390) · rspec subscriptions/payments/models/tags/tag_merges/transactions 301 ex, rubocop, brakeman, openapi-drift clean · web lint/typecheck/format, vitest 546
Commit title: feat(subscriptions): pause, resume, cancel and restore, with the Current / Cancelled switch
Follow-ups: Upcoming renewals is 314 of 358 px wide at 390 (predates this slice)
```
