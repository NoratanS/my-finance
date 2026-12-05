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
