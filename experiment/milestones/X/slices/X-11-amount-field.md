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

## Design note
- **Approach.** `amountField(messages)` (`components/ui/amountField.ts`) is the zod string→minor transform; each form keeps its own messages map (Transaction's, Budget's "limit" copy, Subscription's minus→notPositive). `registerAmount(form, name)` (same file) is `register(name, { onBlur })` with the reformat-on-blur `setValue`; `<AmountInput registration currency suffixClassName …inputProps>` (`components/ui/AmountInput.tsx`) renders inputMode/autoComplete/placeholder and the currency suffix; ids, aria, readOnly and classes pass through, so each form renders the same DOM. Registration stays in the form's JSX (not inside AmountInput) because RHF focuses the first wrong field in register order — registering in the child moved Amount after Date (caught by the Transactions test). `useDropDeletedTags(read, write)` (`features/tags/`) reloads the tags, then writes back only the ids still listed.
- **Departure.** BudgetDialog does not use the hook: its "variant" isn't the same logic (one select blanked at once with an error and focus; the reload already runs in `useSaveBudget.onError`). Using the hook there would add a second refetch or make the blank async — a behaviour change. It does use `amountField` + `AmountInput`.
- **Rejected.** `useController` for AmountInput (changes dirty/touched/validation timing); amount variants/flags on AmountInput (classes pass through instead); a hook taking the whole form (RHF generics don't narrow to `tag_ids`).
- **Touches.** The three forms' amount schema line + input block + imports; Transaction's and Subscription's `dropDeletedTags`. Labels and FieldError stay in the forms.
- **Tests.** `AmountInput.test.tsx` (harness form: parsing incl. "1.234,50", messages, onBlur reformat, suffix) and `useDropDeletedTags.test.tsx` (real QueryClient + MSW tags). Form tests unchanged.
- **Risks.** Class drift at 390 (Transaction's centred 52px amount); wrapper becomes `relative w-full` everywhere (block child of a stretching flex column, so same width).

## Verify
Lane b (rails :3012, vite :5182, db *_exp_b), verify-member, Chromium.
- ✅ Forms keep their behaviour: existing tests unchanged (`git diff ai-experiment -- '*.test.*'` shows only the two new files); web suite 588/588 after the rebase. A first cut registered the amount inside AmountInput, which moved Amount after Date in RHF's focus-first-error order — the Transactions test caught it; registration went back into the forms' JSX.
- ✅ New shared tests: `components/ui/AmountInput.test.tsx` (1.234,50 → 123450, onBlur reformat "2 200,50", messages, suffix/keypad) and `features/tags/useDropDeletedTags.test.tsx`.
- ✅ grep `parseAmount(` outside tests: only `lib/money.ts` and `components/ui/amountField.ts`. grep `tags.some((tag) => tag.id` / tag reload-then-filter: only `useDropDeletedTags.ts` (PlanCard's `known` filter is a different rule, no reload). Budget keeps its single-select handling (design note departure).
- ✅ 1440: typed "1.234,50" in Add transaction, New budget, Add subscription; each showed "1 234,50" after blur and sent `123450` (transaction row "−1 234,50 PLN"; budget 201; subscription 201).
- ✅ 390: same three, same results; Transaction's centred 52px amount, Budget's and Subscription's PLN suffix look as before (screenshots).
- ✅ Web suite, lint, typecheck, format:check green. Console: no errors besides the pre-sign-in 401 on /api/session; no 5xx.

## Report
```
✅ One amountField + registerAmount + <AmountInput> in all three forms; useDropDeletedTags in Transaction and Subscription — branch X-11-amount-field
Verified: 4/4 criteria · web suite 588/588, lint, typecheck, format:check (rebased on ai-experiment)
Commit title: refactor(web): one amount field and one deleted-tags hook for every form
Follow-ups: none (BudgetDialog keeps its single-tag handling by design — DECISIONS.md)
```
