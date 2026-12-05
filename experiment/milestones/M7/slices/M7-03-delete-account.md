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
