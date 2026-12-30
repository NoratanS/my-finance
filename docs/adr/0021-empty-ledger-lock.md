# 0021 — Serialize restore and currency changes on the user

Date: 2026-12-25 · Status: Experiment, awaiting owner

**Context.** ADR 0016 orders locks across existing ledger rows. An empty ledger has no such rows. A currency change can otherwise pass its check while the first transaction is saving, or a transaction can wait for a restore and then silently join the restored ledger.

**Decision.** Restore validates the file before locking the signed-in user for update. Under that lock it rechecks every collection and only writes to an empty ledger. The user lock is a narrow exception to ADR 0016 because restore takes no locks on existing ledger rows. A change of currency takes the same lock before checking for transactions.

Transaction creation takes the user foreign key’s key-share lock before insert, at the same point in the ledger lock order. This allows other transaction creates to proceed together. A restore always advances the user's modification timestamp, even if both settings match. A request that saw an earlier user revision or currency and waited for the lock gets a 409 and must reload.

Restore itself ends the deferral in ADR 0003. It never merges or overwrites, because overwriting real data can’t be undone.

**Consequences.** The creates and currency changes each cost a locking read. Other concurrent account edits can also prompt a retry. Payment and tagged writers retain their existing lock order. The account deletion exception and the lock timeout in ADR 0016 still apply.
