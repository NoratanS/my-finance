# M7-03 Delete my account

Status: ready · Blocked by: M7-02 (shares `SettingsPage.tsx`, `Settings.test.tsx`, `routes.rb`, `user.rb` and the contract files; its copy names budgets, subscriptions and insights, which arrive with M4–M6) · **Derived, no board**: ADR 0012 mandates it ("Deleting your own account arrives with export (M7)") and the orchestrator may still cut it. Boards: Settings.dc.html / SettingsMember.dc.html (section card), SettingsStates.dc.html ("That's not your current password."); the dialog follows the built `DeleteTransactionDialog.tsx` (centred at ≥ md, bottom action sheet at 390) and `PasswordField` · Migration: no
Touches: `api/config/routes.rb`, `api/app/controllers/accounts_controller.rb` (destroy), `api/app/models/user.rb` (`destroy_with_password!` or similar; `dependent:` gaps), `api/spec/requests/account_spec.rb`, `api/spec/models/user_deletion_spec.rb` (new), `api/swagger/v1/openapi.yaml`, `web/src/api/schema.d.ts`, `web/src/features/settings/{DeleteAccountSection.tsx, DeleteAccountDialog.tsx, SettingsPage.tsx, Settings.test.tsx}`, `web/src/features/auth/SignInPage.tsx` (deleted notice), `GLOSSARY.md` (Delete account)

## What
`DELETE /api/account {current_password}` returns 204, under `limit_attempts` as in `PasswordsController`. It:
- checks the password;
- refuses the admin with 422 `errors: {base: ["The admin account can't be deleted."]}`;
- deletes, in one DB transaction: the user, every row of theirs (transactions with their tag links, tags, groups, budgets, subscriptions with theirs, saved insights, sessions) and the accepted invite rows for their email;
- clears the session cookie.

A wrong password is a 422 on `current_password` with the board's copy. Binding decisions: `../grilling.md` 36–42.

Settings shows non-admins a last card:
- h2 "Delete account";
- the line "Deletes your account and everything in your ledger. It can't be undone, so download a backup first.";
- a danger pill "Delete account" (`dangerButtonClass`).

It opens a dialog titled "Delete your account?", with the body "Your transactions, tags, budgets, subscriptions and insights are deleted with it. This can't be undone." The dialog holds a Current password field (`PasswordField`), then Cancel and a danger "Delete account" (pending "Deleting…"). On 204 the SPA runs `leaveEndedSession`, and `/sign-in` shows `role="status"` "Your account and its data were deleted." The admin sees no card.

## Acceptance criteria
- [ ] Request spec:
  - the right password gives 204, the user and their session are gone, and the cookie is cleared;
  - a wrong password gives 422 on `current_password`, with nothing deleted;
  - the admin gets 422 `base`, with nothing deleted;
  - no session gives 401;
  - the 11th attempt in the window is rate-limited, as for passwords;
  - the deleted email can be invited again.
- [ ] Deletion guard spec:
  - a user with a transaction carrying tags, a tag group, a budget, a subscription with a paid charge, a saved insight, two sessions and an accepted invite is deleted;
  - then, for every table with a foreign key to `users` (`connection.foreign_keys`), no row references the deleted id, and no `invites` row holds their email;
  - a second user's identical data is untouched, row counts compared.
- [ ] The contract is regenerated with `bin/openapi-drift`.
- [ ] Web tests:
  - a wrong password lands on the field;
  - a 429 shows `RateLimitNotice`;
  - Escape closes the dialog and returns focus to "Delete account";
  - a 204 lands on `/sign-in` with the notice;
  - an admin session renders no Delete account card.
- [ ] 1440 (with a throwaway user invited in the lane's DB, never the verify user):
  - the card is last, below Your data;
  - the dialog is centred, and a wrong password shows "That's not your current password.";
  - the right one lands on Sign in with the notice;
  - signing in again with that email fails;
  - in `rails runner`, that user's id owns no rows in any table.
- [ ] 834: the dialog is centred and no wider than `DeleteTransactionDialog`'s.
- [ ] 390: the dialog is the bottom action sheet `DeleteTransactionDialog` uses, the password field and both buttons are visible above the keyboard area, and the card's button spans the card.
- [ ] Signed in as the admin: there is no Delete account card at any width.

## Out of scope
A grace period or undo, deleting another user (admin tools), deleting the admin, and email confirmation (ADR 0012: no email).

## Design note
- **Approach.** `User#delete_account!(current_password:)` is one `with_lock` transaction. It checks the challenge (`password_challenge = current_password.to_s`, so a nil can't skip the check), refuses the admin with a `base` error, deletes every `invites` row for the email, then runs `destroy!`, whose existing `dependent:`s and FK cascades take the rest. `AccountsController#destroy` (under `limit_attempts`) calls it, deletes the cookie and returns 204. Web: `DeleteAccountSection` and `DeleteAccountDialog`, built on `ConfirmDialog` (`sheet` layout) with a `PasswordField` child. `useDeleteAccount` runs `leaveEndedSession` in `onSuccess`, with router state that `SignInPage` reads for its `role="status"` notice.
- **ConfirmDialog.** It gets a third outcome: `onConfirm` resolving `false` means "refused, and the caller shows why", so the dialog stays open with no Try again. Its stack becomes a `<form>`, so Enter in the field confirms.
- **Rejected.** A dialog of its own: the brief names ConfirmDialog. `terminate_session`: the session row is already gone. Deleting only accepted invites: "no invites row holds their email" is the AC. A jsdom refocus stand-in: DECISIONS M3-04 rejected one.
- **Departures.**
  - The copy: `en.yml`'s "That isn’t your current password." becomes the board's "That’s not your current password.", for Change password too.
  - The Escape focus return is proven in the browser, not in jsdom (M3-04).
- **Touches.** The slice's list, plus `ConfirmDialog.tsx` and `config/locales/en.yml`. `UserOwnedTables` moves to `spec/support/` with `left_out:`.
- **Tests.**
  - Request specs for each AC response, plus a 400 on a missing password, a second device getting 401 afterwards, and the rate limit holding with the right password.
  - The guard spec checks that every FK closure table gained rows on seeding, that every user FK counts 0 afterwards, that no invite holds the email, and that the survivor's full rows are unchanged.
- **Risks.** DELETE with a JSON body through the Vercel rewrite is untested here. At 390 the software keyboard can't be shown by Playwright.

## Verify
Lane c DB, with throwaway users created by `rails runner` (accepted invite, tag in a group, tagged transaction). The verify users were not deleted.
- ✅ Request spec: 204 and gone (user, sessions, ledger, cookie `""`, sign-in 401); wrong password gives 422 `current_password`; the admin gets 422 `base`; 400 when missing; 401; the 11th attempt gives 429 (and the right password then still gives 429); the email can be invited again; the other device gets 401; another user is untouched.
- ✅ Deletion guard spec: the FK closure from `users` (sessions and invites included) gains rows on seeding. Afterwards no FK to `users` holds the id, no invite holds the email, and every other row equals the pre-seed snapshot. A mutation test (skip the invite delete) fails it.
- ✅ Contract regenerated (`bin/openapi-drift`).
- ✅ Web tests (`DeleteAccount.test.tsx`, 10 tests):
  - a wrong password lands on the field and is focused;
  - a 429 shows `RateLimitNotice`;
  - a 500 shows Try again;
  - an empty field gets no request;
  - Enter confirms;
  - Escape closes;
  - a 204 lands on `/sign-in` with the notice and an empty cache;
  - the admin has no card.

  Escape's focus return was checked in the browser, per DECISIONS.
- ✅ 1440:
  - the card is last, below Your data;
  - the dialog is centred (x 500, w 440 of 1440) with focus on Cancel;
  - Escape closes it and focus returns to "Delete account";
  - a wrong password (Enter) shows "That’s not your current password." on the focused field;
  - the right one lands on `/sign-in` with "Your account and its data were deleted.";
  - signing in again says "That email and password don’t match";
  - in `rails runner`, every FK to `users` counts 0 for the id, and no invites remain for the email.
- ✅ 834: centred (x 197, w 440 of 834), the same `dialogWidthClass` as DeleteTransactionDialog, since both are ConfirmDialog.
- ⚠️ 390:
  - It is the bottom action sheet: field, then Delete, then a separate Cancel card, all visible (sheet 520–840 of 844).
  - The card's button spans the card (318 = 358 − 2×20 padding).
  - The wrong-password error sits inside the sheet, and delete at 390 landed on the notice.
  - The keyboard was only simulated by a viewport of 390×504: the sheet sat at 180–500 and the field at 320–364. No real software keyboard was seen. The app sets no `interactive-widget` and doesn't use `visualViewport`, so the resize doesn't model iOS or Android Chrome.
  - A hairline seam shows where the question card meets the field block. ConfirmDialog's own failure row is built the same way.
- ✅ As the admin there is no Delete account card at 1440, 834 or 390. Re-inviting the deleted email from Admin gave a link.
- Console/network: clean apart from the intended 422 from the wrong-password attempt.

## Review
Fixed test-first; judgements 4–6 accepted as logged.
- **1 and 2.** A save in another tab, or a sign-in, while a delete held the user row gave an InvalidForeignKey 500.
  - `delete_account!` already locks the row FOR UPDATE first (`with_lock`), so such writes wait.
  - An FK failure to `users` is now answered 401 "Sign in to continue", with no 409 branch: only a gone user fails that FK.
  - Race specs are in `spec/requests/account_deletion_races_spec.rb`.
- **3.** The dialog's refusals go through `refusal.banner` and `refusal.waiting`. Delete is disabled for the Retry-After (`ConfirmDialog` gains `confirmDisabled`), the notice clears afterwards, and a 500 shows "Couldn’t reach my-finance. Try again." with Delete as the retry.

## Report
```
⚠️ Non-admins can delete their account and whole ledger from Settings, confirming with the current password (rate-limited, one locked transaction, schema-walked guard spec); the admin can't; review fixes 1–3 in — branch M7-03-delete-account
Verified: 8/8 criteria; 390 is ⚠️ because the keyboard was simulated, not seen · rspec 694, vitest 629, rubocop, brakeman, lint, typecheck, format, openapi-drift
Commit title: feat(settings): delete your account and everything in your ledger, confirmed with your password
Follow-ups: DELETE with a JSON body through the Vercel rewrite is unchecked in prod
Follow-ups: check the 390 sheet against a real iOS/Android keyboard (no interactive-widget is set)
```
Beyond the slice:
- ConfirmDialog is now a `<form>`, `onConfirm` resolving `false` keeps it open, and it gains `confirmDisabled`.
- The Change password copy changed too.
- `refresh.test.tsx` exempts `useDeleteAccount`.
- An FK failure to `users` is answered 401 app-wide.
- Escape's focus return is proven in the browser only.
