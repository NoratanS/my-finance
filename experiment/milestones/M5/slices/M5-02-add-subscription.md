# M5-02 Add a subscription from the form, or from a sheet on a phone

Status: ready · Blocked by: M5-01 · Boards: Subscriptions.dc.html ("Add subscription" form), Foundations.dc.html (fields, segmented control, tinted button); the 390 sheet follows `TransactionDialog.tsx` (`max-md:` sheet + `useSheetDrag`), the 390 header "+" follows `TransactionsPage.tsx` · Migration: no
Touches: `api/app/models/subscription.rb` (`retag!`, create), `api/app/controllers/subscriptions_controller.rb` (create), `api/config/routes.rb`, `api/spec/requests/subscriptions_spec.rb`, `api/spec/models/subscription_spec.rb` (new, tag race), `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/subscriptions/*` (SubscriptionForm, AddSubscriptionCard, SubscriptionDialog, useSaveSubscription, SubscriptionsPage, Subscriptions.test.tsx)

## What
`POST /api/subscriptions` with `{name, price, cadence, next_charge_on, notes?, tag_ids?}` creates a subscription and returns it with 201 (grilling 34–40, 47, 51). `charge_day` is set from `next_charge_on`. Tags follow `Transaction`'s rules: own tags only (`tag-not-found` 404), at most 5 (422), and the same lock-and-recount.

One `SubscriptionForm` (react-hook-form + zod) has Service, Price (the transaction amount parser, currency suffix), Cadence (four `aria-pressed` buttons in a labelled group, Monthly preselected), Next charge (date, defaulting to `todayIn(session.time_zone)`), Tags (`TagField`, hint "Every charge from this subscription gets these tags.") and Notes · optional. Server field errors are mapped from `problem+json`.

At ≥ md the form is the inline "Add subscription" card in the right column. At 390 the card is hidden, and a header "+" button (`aria-label` "Add subscription") opens the same form in a bottom sheet. The empty state gains an "Add subscription" action, which on a phone opens the sheet and on larger screens focuses the card's Service field. After a save the list and the summary refetch, the form resets, and the new row appears.

## Acceptance criteria
- [ ] The create request spec proves:
  - the happy path (201, body matches the schema);
  - each field's 422: blank or over-60 name, price 0 and 100 000 000 000, unknown cadence, a next charge before 2000-01-01 or more than 2 years after today (time frozen), notes over 200, NUL in name or notes;
  - a missing field or wrong type is a 400;
  - six tags is a 422;
  - another user's tag is a 404 `tag-not-found`;
  - no session is a 401.
- [ ] Two concurrent writes can't leave a subscription with 6 tags (model spec, after the M2 transaction race spec).
- [ ] The contract is regenerated with `bin/openapi-drift`.
- [ ] 1440: the card matches the board, with heading "Add subscription", the fields in board order, the "PLN" suffix inside Price, the four-way Cadence with Monthly on, Next charge prefilled with today, the Tags hint under the field, "Notes · optional", and a tinted "Add subscription" button aligned left. Adding "Disney+ · 37,99 · Monthly · in 3 days · Bills" puts it in the table in next-charge order, and the Monthly equivalent rises by 37,99.
- [ ] 834: the card sits full width under the table (the right column wrapped), and the Cadence group stays in one row of four.
- [ ] 390: the inline card is hidden. The header "+" opens a bottom sheet with the same fields that drags down to close, Escape closes it, and focus returns to "+". A save closes the sheet, and the row appears in the list.
- [ ] Price accepts "37,99", "37.99" and "1 200"; "-5" or "0" shows the transaction amount's field message. An unknown tag shows TagField's "No tag named …" message, and a sixth tag shows its limit message (web test).
- [ ] A server 422 lands on its field, and focus moves to the first refused field (web test with an MSW 422).
- [ ] Every field has a visible label. The Cadence group is named "Cadence", and each button has `aria-pressed`. The submit is a 44px target.

## Out of scope
Editing (M5-04: reuses this form), Mark as paid (M5-03).

## Orchestrator notes (from the M5-01 bug-hunt)
- Nothing in the models stops a subscription_tag linking to another user's tag, or a transaction taking another user's subscription_id (proven in a runner). Every write here loads tags and subscriptions through `Current.user`, and a request spec proves another user's tag or subscription id gets a 404.
- After M5-01: render every mutated subscription through `Current.user.subscriptions.with_monthly_equivalent.find(id)`, so `monthly_equivalent` is never null.
