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

## Design note
- **Approach.** API: `Subscription#save_with_tags!` + `retag!`, a copy of Transaction's lock-and-recount over `subscription_tags` (second occurrence, so no concern yet), reusing `Transaction::TagNotFound`/`MAX_TAGS`; it returns `user.subscriptions.with_monthly_equivalent.find(id)` as `Budget#save_with_tag!` does. `SubscriptionsController#create` reads name/cadence as "a string, maybe blank" (a blank name is a 422, not `expect_string`'s 400), notes like a description, price `expect_integer`, next charge `expect_date`, tag_ids as Transactions do. New `SubscriptionInput` schema.
- **Web.** `SubscriptionForm` (rhf + zod, fields in board order, `useFormRefusal`, tag-not-found reload) serves `AddSubscriptionCard` (≥ md, right column) and `SubscriptionDialog` (phone sheet: `useSheetDrag`, a key per opening). `useSaveSubscription` invalidates subscriptions. The page becomes the board's two flex columns; the right column is a flex column holding only the card (M5-03 puts Upcoming above it). Header "+" is `md:hidden`; the empty state's action focuses Service when the card is visible (`checkVisibility`), else opens the sheet.
- **Rejected.** A shared `Taggable` concern (rule of three); `SubmitButton` (primary, the board's is tinted); remounting the card after a save (drops focus to body) — it resets to fresh defaults instead.
- **Departures.** A "-5" price says "Enter an amount above 0." (the transaction's notPositive message): its minus copy names a Type field this form lacks. `amountMessages` moves to `lib/money.ts`. Submit and "+" pin 44px (`min-h-11` is 41.25 at the 15px root).
- **Touches.** As the slice lists, plus `lib/money.ts`, `TransactionDialog.tsx` (import only), `test/subscriptionHandlers.ts`, `PhoneNav.test.tsx` if it needs a tags handler.
- **Tests.** rswag create (201/422/400/401/404) + per-field 422s, 400s, six tags, other user's tag (count stays 0); model race spec (6th tag refused after the other write commits). Web: add on the card, price parsing and messages, TagField unknown/limit, MSW 422 lands on its field with focus, sheet open/save/Escape, empty-state action, labels and `aria-pressed`.
- **Risks.** Same-named "Add subscription" controls coexist in jsdom (scope with `within`). The phone empty-state branch is only provable in the browser.

## Verify
Lane b (rails :3012, vite :5182), seeded verify-member (board's five) and verify-admin (none). Today is 5 Dec 2026, Europe/Warsaw.
- ✅ Create request spec: 201 matches the schema; 422 per field (blank/61-char name, price 0 and 100 000 000 000, "daily", 1999-12-31 and today + 2 years + 1 day with time frozen, 201-char notes, NUL in name and notes); missing fields and wrong types are 400s; six tags 422; another user's tag 404 `tag-not-found` with nothing saved; 401 without a session.
- ✅ Race: a 6th tag is refused once the other write commits (model spec; fails with `lock!` removed).
- ✅ Contract regenerated; `bin/openapi-drift` clean.
- ✅ 1440: the card sits in the right column (340px) as on the board: "Add subscription", Service, Price with "PLN" inside, Cadence one row of four with Monthly pressed (13px), Next charge 2026-12-05, the Tags hint under the field, "Notes · optional", tinted submit on the left, 44px tall. Adding Disney+ · 37,99 · Monthly · 2026-12-08 · Bills put it second, "in 3 days", after OVH; the Monthly equivalent went from 101,97 to 139,96 PLN; the form emptied.
- ✅ 834: the card is full width (789px) under the table; the four cadence buttons share one row; page 834/834.
- ✅ 390: the card is `display: none`; the 44×44 "+" opens the sheet with the same fields; Escape closes it and focus is back on "+"; a drag down by the header closes it; a save (Max, 1 200,00, Quarterly) closed the sheet and listed "Max · Today · 5 Dec 2026". Page 390/390.
- ✅ Price: "37,99", "37.99" and "1 200" read; "-5" and "0" say "Enter an amount above 0."; unknown tag and the 5-tag limit show TagField's messages (web test, browser for the price).
- ✅ A server 422 lands on Next charge and Notes, and focus moves to Next charge, the first refused in board order (web test, MSW).
- ✅ Every field has a visible label; Cadence is a group named "Cadence" with `aria-pressed` buttons; submit 44px.
- ✅ Empty state: at 390 its "Add subscription" opens the sheet; at 1440 it focuses the card's Service field (browser, verify-admin).
- Console: 0 errors. Network: no 4xx or 5xx.

## Review
- Fixed: refused tags and notes now focus Tags first, in board order (web test with an MSW 422 on both).

## Report
```
✅ I can add a subscription from the inline card, or from a sheet on a phone — branch M5-02-add-subscription
Verified: 9/9 criteria · api rspec 465/465, web vitest 399/399, rubocop, lint/typecheck/format, openapi-drift (after rebase)
Commit title: feat(subscriptions): add a subscription from the card or a phone sheet
Follow-ups: on a phone TagField's box is transparent (its built-in max-md row style) while the other sheet fields are filled · the card shows TagField's keyboard hint above the board's tags hint
```
