# M5 Subscriptions: self-grilling

Planner's own questions, each answered with its reason. Sources: board `experiment/design/canvas/Subscriptions.dc.html` (desktop, 1440), `Foundations.dc.html`, `MoreSheetPhone.dc.html`, `Main.dc.html`; ADR 0002, 0004, 0006, 0007, 0011; `GLOSSARY.md`; `docs/agents/standards.md`; the code on `ai-experiment` (8c3527f). The board's "today" is 10 Oct 2026 (Netflix 14 Oct is "in 4 days").

**Missing boards.** The snapshot has no tablet or phone board for Subscriptions, and does not hold the TagsPhone, TransactionsPhone or TransactionsTablet boards either. At 834 and 390 the plan follows the built code instead (`TransactionList.tsx`, `TransactionsPage.tsx`, `TagsPage.tsx`, `TransactionDialog.tsx`), as the DECISIONS line "Where a tablet or phone board is missing, the lane follows the patterns already built on Transactions and Tags" allows. Two items have no board in the snapshot but are named on the canvas by PRD #48: "Hidden in M2: 'From a subscription', and the budget/subscription/saved-insight lines in delete and merge dialogs." M5 builds those two (slices 06, 07).

## Scope

1. **Does M5 add a dashboard card?** No. `Main.dc.html` shows no subscription content: its only mention is "Spotify Premium · Bills · 8 Oct" in Recent transactions, which M3 already covers.
2. **What is on the board?** Header "5 current" + Current/Cancelled switch. A summary card ("Monthly equivalent 101,97 PLN · Active only · weekly ×52⁄12, quarterly ÷3, yearly ÷12", "Charged this month 23,99 PLN"). A table (Service, Status, Next charge, Price, Per month, Actions). "Upcoming renewals". An "Add subscription" form (Service, Price, Cadence, Next charge, Tags, Notes). Each built item maps to one of these.
3. **Where is "Mark as paid"?** It is in the row's "More actions for …" menu. No button on the board says "Mark as paid". The row shows only Pause/Resume and "More actions for OVH domain", and ADR 0007 requires the action ("'Mark as paid' records the transaction and moves the next charge forward").
4. **What else is in that menu?** The board leaves the menu's items unspecified, so they are derived: Mark as paid (only when due), Edit, Cancel subscription, Delete; for a cancelled one: Restore, Delete. Edit and Delete follow `TransactionList.tsx`'s phone ⋯ menu ("Edit", "Delete"). Cancel is required by the board's "Cancelled" switch, and Restore is the only way back from a mis-click.

## Cadence arithmetic (user's time zone)

5. **What does "today" mean?** `Date.current` inside the request's `Time.use_zone(Current.user.time_zone)` (`authentication.rb`). This is the same today Transaction's "can't be after today" uses (GLOSSARY Time zone: "Decides what 'today' … mean[s]"). The web uses `todayIn(session.time_zone)` from `lib/dates.ts` for relative labels.
6. **How do we avoid drift from monthly on 31 Jan?** Store a `charge_day` (1–31), taken from the next charge's day whenever the user sets it. Each step goes to the next month and clamps to its last day: 31 Jan → 28 Feb → 31 Mar → 30 Apr. Storing only the next charge would drift, because Rails' `>>` from 28 Feb gives 28 Mar and the 31st never returns.
7. **Quarterly?** Three months per step, with the same clamp: 31 Jan → 30 Apr → 31 Jul → 31 Oct. One rule handles monthly, quarterly and yearly, as 1, 3 and 12 months.
8. **Yearly from 29 Feb?** `charge_day` 29 in February gives 29 Feb 2028 → 28 Feb 2029 → 28 Feb 2030 → 28 Feb 2031 → 29 Feb 2032. The clamp handles leap years for free; storing only the date would stay on the 28th.
9. **Weekly?** Plus 7 days. `charge_day` is kept but unused, since a week has no month edge.
10. **What happens to `charge_day` when the user edits the next charge?** It becomes the new date's day, but only when the sent `next_charge_on` differs from the stored one. The edit form sends every field, so a price-only edit on a row sitting at 28 Feb (anchor 31) must not reset the anchor to 28. Payment steps and roll-forward never touch `charge_day`. Changing only the cadence keeps both.
11. **Where does the arithmetic live?** In a `ChargeSchedule` value object (`app/models/charge_schedule.rb`: cadence + charge_day → `step(date)`, `first_on_or_after(date, today)`), with a model spec. Paying lives in `SubscriptionPayment` (`app/models/subscription_payment.rb`). Rubocop caps a class at 100 lines and a method at 10, so `Subscription` keeps only validations, tags and status. Standards: "plain Ruby objects in `app/models`"; specs "only where the logic branches", and stepping branches on cadence and month length.

## Overdue and Mark as paid

12. **When is a subscription Overdue?** When it is active and its next charge is before today. GLOSSARY: "next charge date passed without being marked paid". "Passed" means strictly before, so a charge due today reads "Today", not Overdue.
13. **Can a paused or cancelled one be overdue?** No. Pause means "not being charged". On the board, the paused Zdrofit row shows its date muted with no relative label.
14. **When may a charge be marked paid?** Only while it is active and due, meaning the next charge is today or earlier. The recorded transaction takes the charge's own date, and Transaction refuses dates "after today" (`transaction.rb`). A charge that hasn't happened can't be recorded truthfully.
15. **What does one press record?** One expense transaction with amount = price, date = the charge date, description = the service name and tags = the subscription's tags. It is linked through `transactions.subscription_id`. The next charge then moves forward one step. Main.dc.html's "Spotify Premium · Bills · 8 Oct −23,99 PLN" is that row, and ADR 0006 makes the expense positive with kind expense.
16. **Overdue by several periods?** Each press pays the oldest unpaid charge, dated on its own day, and moves one step. The row stays Overdue until it is caught up. A charge per press keeps each month's transaction in its own month, which Charged this month and Totals depend on.
17. **What stops a double press from paying two periods?** The request sends the `charge_on` it showed. Under a row lock the API refuses a mismatch with 422 `type: charge-already-paid`. Without this, a double-click on a two-periods-overdue row would pay both, and standards has no 409.
18. **Can a payment be undone?** There is no Undo; the board shows none. A wrong payment is fixed by deleting the transaction on Transactions and editing the next charge back. KISS, and the transaction stays an ordinary editable row.
19. **What does the user see after paying?** A toast (`Toast.tsx`) with `role="status"` saying "Recorded 59,88 PLN for OVH domain. Next charge 2 Oct 2027." The row's date and label update in place. The toast confirms the side effect on another page, Transactions.
20. **Lock order?** Tags key-share first, then the subscription row, then the transaction insert. This matches `Transaction#retag!` and `Tag#merge_into!` ("tags, then rows"), so a merge running at the same time cannot deadlock against a payment.

## Paused and cancelled

21. **What does pause do?** Status becomes paused. The row is muted, excluded from Monthly equivalent and Upcoming renewals, never overdue, and has no Mark as paid. It still counts in "5 current". The board's Zdrofit row is grey, and the board total of 101,97 is the four active rows only.
22. **Resume with a past next charge?** The date rolls forward by whole steps, keeping `charge_day`, to the first charge on or after today. No transactions are recorded for the gap: a paused subscription wasn't charged, so Overdue right after Resume would be false.
23. **What does cancel do?** Status becomes cancelled, and the row moves to the Cancelled list. Its past transactions stay, and so does its next charge, which Restore needs. The board's Current/Cancelled switch exists only if cancelled rows leave the current list.
24. **Restore?** It works like Resume: back to active, rolled forward. The menu is the only way to undo a mis-click on Cancel, so Cancel needs no confirmation dialog.
25. **Delete?** It needs a confirmation, which names the service and says its recorded charges stay in Transactions. `transactions.subscription_id` is `on_delete: nullify`. ARCHITECTURE: "Transaction (… optional subscription)", so a transaction outlives its subscription, as it outlives a tag ("Its transactions stay", `tags_controller.rb`).
26. **Order in the lists?** Current: active by next charge ascending, then paused by next charge. On the board, paused 1 Nov sits after active 8 Nov. Cancelled: name A–Z, since a cancelled row has no live date.
27. **Header count?** "5 current" counts active plus paused (4 active + 1 paused on the board). The Cancelled list shows "N cancelled".

## Monthly equivalent and Charged this month

28. **How is Monthly equivalent computed?** For each row: weekly price × 52 ⁄ 12, monthly × 1, quarterly ÷ 3, yearly ÷ 12, rounded half-up to whole minor units. The total is the sum of the active rows' rounded values. This reproduces the board: 4,99 + 60,00 + 12,99 + 23,99 = 101,97, with OVH 59,88 ÷ 12 = 4,99. Rounding each row first means the "Per month" column always adds up to the hero figure.
29. **Is it computed in SQL?** Yes, as one `CASE cadence` expression used for the per-row column and the `SUM`. Standards: "Totals and aggregates are computed by the database." Integer maths with `ROUND(numeric)` avoids floats (ADR 0006).
30. **Do paused rows show Per month?** Yes, muted, but they are excluded from the total. The board shows Zdrofit "129,00 PLN" in grey under the caption "Active only". Cancelled rows show "—".
31. **What is Charged this month?** The sum of expense transactions with a `subscription_id` in the current month (user's zone), whatever the subscription's status now. On the board, 23,99 is Spotify, paid on 8 Oct. Cancelled-after-paying still counts, because the money left this month.
32. **Price change?** It affects only future charges and Monthly equivalent. Past transactions keep their amounts, and a transaction is never rewritten by its subscription. If one charge differs (FX, a promo), the user edits that transaction on Transactions.
33. **Does a subscription lock the currency?** No. `currency_locked?` stays "has transactions": `TransactionsPage` and FirstRun read `currency_locked` as "has a transaction", and changing it would break their empty states. The first payment creates a transaction, which locks the currency then. A user with only unpaid subscriptions can still change currency; that's accepted, since the currency is set at signup.

## Fields and validation

34. **Service name?** Required, at most 60 characters, trimmed, with no NUL. It isn't unique: two "Netflix" plans are legitimate. As a payment's description it must fit Transaction's 200; 60 fits the table's Service column.
35. **Price?** Integer minor units, more than 0 and at most `Transaction::MAX_AMOUNT` (99 999 999 999), with a check constraint. Each payment must pass Transaction's own amount rule. The input reuses the transaction amount parser (comma or dot, "PLN" suffix, as on the board).
36. **Cadence?** One of weekly, monthly, quarterly or yearly, with a check constraint, defaulting to Monthly in the form. GLOSSARY Subscription; the board pre-selects Monthly.
37. **Next charge?** Required, a YYYY-MM-DD date, on or after 2000-01-01 and at most 2 years after today. Today and the past are allowed, and a past date is simply overdue at once. The floor matches Transaction's, so any charge can be recorded; the ceiling catches year typos (2062). The form defaults to today (the board's "2026-10-10").
38. **Notes?** Optional, at most 200, `null: false`, default "", trimmed, no NUL, like a transaction's description. On the board it shows after the tags: "Bills · shared with roommates". It isn't copied to payments, since a transaction's description is the service.
39. **Tags?** 0–5 of the user's own tags, using the same `TagField` and the same rules as a transaction: A–Z, only existing tags, unknown names refused. A gone tag is a 404 `tag-not-found`, and more than 5 is a 422. The board says "Every charge from this subscription gets these tags", and GLOSSARY Transaction allows "0–5 tags".
40. **Is the tag limit enforced like transactions?** Yes, with a `subscription_tags` join (FK cascade both ways, unique pair) and the same lock-and-recount as `Transaction#retag!`. The 5-limit race was proved for transactions in M2, and the same race exists here.
41. **Is the row's subtitle stored?** No, it's derived: tags A–Z joined by " · ", then the notes. On the board, "Bills · renews automatically" and "Bills" are tags then notes. Main.dc.html joins multiple tags the same way ("Alcohol · Lidl · Party").
42. **Do later tag edits on a subscription retag past payments?** No. A payment copies the tags at the time. Past transactions are history, and the board's hint says "Every charge … gets these tags", which describes future charges.

## Tags: merge and delete

43. **Merging a tag that subscriptions carry?** The subscriptions move to the target. A subscription that already has the target just loses the source, as transactions do. GLOSSARY Merge: "transactions, budgets, subscriptions and saved insights move to the target." The merge dialog gains the canvas line "1 subscription · moves to <target>" (PRD #48's hidden line), built with the existing `CountRow`.
44. **Can a merge push a subscription past 5 tags?** No. A merge swaps one tag for another and never adds a sixth, the same argument M2 made for transactions.
45. **Deleting a tag that subscriptions carry?** The FK cascade drops the links, and the delete dialog adds "N subscriptions lose it" next to the transaction line. The rule is the same as for transactions: only the label goes.
46. **What does the merge or delete dialog count from?** `GET /api/tags/:id` adds `subscription_count` beside `transaction_count`. The delete dialog already reads its count from tag detail (#48: "the total transaction count (also used by the delete dialog)").

## API shape

47. **Which routes?** `resources :subscriptions, only: %i[index create update destroy]`, with `resources :payments, only: :create, module: :subscriptions` nested (shallow). Standards: "mark as paid" → `Subscriptions::PaymentsController#create`, and `changed_specs_spec.rb` already expects `spec/requests/subscriptions/payments_spec.rb`.
48. **Does the index have a status filter or paging?** No to both: it returns every subscription, ordered status (active, paused, cancelled), then next charge, then id. The status order is explicit (`in_order_of(:status, …)`), since ordering by the string would put cancelled before paused. Meta carries `monthly_equivalent` and `charged_this_month`. One person's list is dozens at most. The client splits Current/Cancelled and derives Upcoming during render (standards: "Derived values are computed during render").
49. **Is there a `show`?** No. Nothing on the board opens one subscription on its own page. KISS.
50. **What does a Subscription look like on the wire?** `id, name, price, cadence, next_charge_on, status, notes, tags[{id,name,colour}] (A–Z), monthly_equivalent, overdue`. `overdue` is a GLOSSARY term computed server-side against the user's today. Day counts ("in 4 days") are presentation, so the web computes them.
51. **Is the update partial?** Yes, `PATCH` with only the fields sent, `status` included, like `tags_controller.rb#changes`. Sending nothing is a 400. Pause, Resume, Cancel and Restore are `PATCH {status}`: CRUD-only controllers, and status is a field, not a separate resource.
52. **What does the payment request look like?** `POST /api/subscriptions/:id/payments {charge_on}` → 201 with the updated Subscription. Errors: 422 `charge-already-paid` on a mismatch; 422 `errors: {charge_on: ["isn’t due yet"]}` when it isn't due; 422 `errors: {status: ["isn’t active"]}` when paused or cancelled. Another user's subscription is a 404. The client refetches subscriptions and transactions.
53. **What does a Transaction gain?** `subscription: {id, name} | null`, so a row can say "From a subscription" (PRD #48's hidden line). Rows stay one shape, with no extra request per row.

## States

54. **Loading?** A skeleton for the summary and the table, with no spinner, like `ListLoading` in `TransactionsPage.tsx`. "The board's skeleton keeps the layout; no spinner."
55. **Error?** `RetryAlert` "Couldn’t load subscriptions." The summary is hidden until the list loads, so its figures never disagree with the list (the same rule as the Transactions totals).
56. **Empty?** With no subscriptions, the table spot shows a card: "No subscriptions yet" and "Add one, then mark each charge paid when it lands. It records the transaction for you." The summary shows 0,00 PLN, and Upcoming shows "Nothing due in the next 30 days." Cancelled when empty shows "Nothing cancelled." The pattern is StatesEmpty's: title, one sentence, the next action.
57. **What does Upcoming renewals include?** Active rows due within the next 30 days, overdue ones included, by date ascending. The board lists all four active rows, and the furthest is "In 29 days". Paused rows are left out.
58. **Relative copy?** "Overdue" (warning icon and `--color-over`), "Today", "Tomorrow", "in N days". The Upcoming panel uses "Overdue · 2 Oct 2026" and "In 4 days · 14 Oct 2026", which is board copy. "In 1 days" would read wrong, so 1 is "Tomorrow".
59. **Is the Current/Cancelled choice kept in the address?** Yes, as `?list=cancelled`, with Current as the default and absent from the address. Filters and Tags' period already live in the URL, so a reload keeps the view.
60. **Mutation errors?** A failed pause, resume, cancel, restore or pay shows a toast "Couldn’t <verb> <service>." with the row unchanged. A 422 `charge-already-paid` refetches the list and says "Already marked paid." Saves stay pessimistic: the existing hooks (`useSaveTransaction`) wait for the server.

## Responsive layout

61. **What happens at 1440?** As on the board: a max 1200 content width with two columns (`flex: 999 1 600px` holding the summary and table, `flex: 1 1 340px` holding Upcoming and the Add form). The six-column table and the header with the switch on the right match the board.
62. **What happens at 834?** The board's own flex-wrap stacks the right column under the left at full width (770 < 600 + 24 + 340). The table keeps all six columns, since its `min-width: 680px` fits in the 738 px card. The Pause/Resume and ⋯ buttons stay, as on Transactions tablet, where rows keep their buttons.
63. **What happens at 390?** The table becomes a list of rows, as `TransactionList.tsx` does below md. Each row is a button opening the edit sheet: name with tags · notes, then the status / next-charge line, with the price on the right. The ⋯ menu holds everything, Pause/Resume included, because a 390 row has no room for two 44 px buttons and the price.
64. **Where is the Add form at 390?** It is a header "+" button (`aria-label` "Add subscription") opening the form as a bottom sheet. The inline card is hidden on phones. This matches Transactions and Tags on phones ("the phone Tags header's '+' is New tag", PRD #48). Otherwise the form would sit below a long list.
65. **What happens to the summary at 390?** The two figures stack, Monthly equivalent first. The divider between them becomes a top border. Hero size follows `TotalsCard.tsx`'s phone sizes. The board's flex-wrap already stacks them, and the left border would hang alone.
66. **And the Current/Cancelled switch at 390?** It sits full width under the title, as Tags' phone period switch does (`max-md:grid max-md:w-full`).
67. **Edit at each width?** At 1440 and 834 it opens a centred dialog with the same fields as Add; at 390 it opens a bottom sheet (`TransactionDialog.tsx`'s `max-md:` sheet classes and `useSheetDrag`). One form component serves the card, the dialog and the sheet.

## Performance

68. **Index cost?** The index runs one query for the rows with `monthly_equivalent` in the select, one preload for tags, and two `SUM`s. Indexes: `subscriptions(user_id, status, next_charge_on)`, `transactions(subscription_id)` for the nullify FK and Charged this month, and `subscription_tags(tag_id)` for merge/delete. No N+1, and each aggregate is in SQL (standards).
69. **Cold start?** Nothing changes: no job and no cron (ADR 0002 "no always-on worker"; ADR 0007 "No cron").

## Accessibility

70. **Is status shown by colour alone?** No. Active is a dot plus the word, Paused an icon plus the word, and Overdue a warning icon plus the word, as on the board and Foundations ("--color-over · with icon").
71. **Are the row actions labelled?** Yes: "Pause Netflix", "Resume Zdrofit gym", "More actions for Netflix", copied from the board's `aria-label`s. They are 44 px targets ("Buttons · 44 px targets", Foundations). The menu uses `components/ui/Menu.tsx`, which gives arrow keys and Escape.
72. **Is the cadence control accessible?** It is a labelled group of `aria-pressed` buttons, as on the board (`role="group" aria-labelledby="sub-cadence-label"`), with the same `segmentButtonClass` as Tags' period switch.
73. **Where does focus go when a row leaves the list (cancel, delete, restore)?** To the page title, as `useFocusAfterDelete` does on Transactions, with a `role="status"` announcement. The focused control would otherwise vanish.
74. **Is the table a real table?** Yes: a real `<table>` with `th scope="col"` and a visually hidden "Actions" header, as on the board. On phones, `<ul aria-label="Subscriptions">`.

## Schema (one migration, slice 01)

75. **What does the migration add?** `subscriptions` (user FK; name; price bigint check 1..99 999 999 999; cadence check; next_charge_on date check ≥ 2000-01-01; charge_day smallint check 1..31; status check active/paused/cancelled, default active; notes not null default "" with check ≤ 200; name check 1..60; timestamps). `subscription_tags` (subscription FK cascade, tag FK cascade, created_at, unique pair, index on tag_id). `transactions.subscription_id` (nullable FK `on_delete: :nullify`, indexed). Standards: "Every validation that guards integrity has a matching database constraint". Putting it all in one migration means only slice 01 holds the migration slot.
