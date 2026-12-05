# X-11 One amount field and one deleted-tags hook for every form

Status: ready · Blocked by: none · Boards: Transactions*, Budgets, Subscriptions (the amount inputs) · Source: architecture pass (FOLLOWUPS arch lines on the amount field and dropDeletedTags).

## What
The amount field is built three times (TransactionDialog, BudgetDialog, SubscriptionForm): a zod transform over parseAmount with its messages, the onBlur reformat, and the input with its currency suffix. `dropDeletedTags` (reload tags, then filter tag_ids) is copied in TransactionDialog and SubscriptionForm, with a variant in BudgetDialog.
1. One amount-field schema helper (zod) plus an `<AmountInput>` component, used by all three forms. X-06's rules come along: dot or space grouping is accepted, and "Use at most 2 decimals." is shown.
2. One `useDropDeletedTags` hook used by the three forms.

## Acceptance criteria
- The three forms keep their behaviour: the existing tests pass unchanged except for imports. Add one shared test file for AmountInput (parsing, messages, onBlur reformat, suffix) and one for the hook.
- grep in Verify shows parseAmount called only from lib and the shared field, and no copy of the drop-deleted-tags logic left.
- Browser check at 1440 and 390: type "1.234,50" in each of the three forms and save.
- Web suite, lint, typecheck and format are green.

## Out of scope
New amount behaviour. Lane a is changing the Subscriptions page toast (X-08), so in SubscriptionForm touch only the amount field and the hook.
