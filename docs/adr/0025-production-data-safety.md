# 0025 — Copies before deploys and every night, on free plans

Date: 2026-12-25 · Status: Free plans decided by the owner; the rest awaits review · Amends [0013](0013-deploys-through-ci.md)

**Context.** Two people's real ledgers will live in production. Neon Free rewinds 6 hours, holds one manual snapshot and schedules none. CI only ever migrates an empty database. The repo is public, so its Actions logs are too.

**Decision.**
- **Before each deploy** (`deploy.yml`): copy the database, restore the copy into a throwaway Postgres on the runner, store it encrypted, and run the pending migrations on it (`db:rehearse`). A failure stops the deploy before production is touched. Previews do the same without storing.
- **The rehearsal** (`api/lib/migration_rehearsal.rb`) hashes every existing column. If a migration changes or removes data that was there, the deploy stops, unless the migration states it: `# Changes data: table.column`.
- **Every night** a workflow in a separate private repo makes the same tested, encrypted copy. Private keeps its logs private, and GitHub's 60-day pause on schedules is documented for public repos.
- Copies are encrypted to a certificate. The owner alone holds the private key; CI can't read what it stored. Copies are never deleted.
- Nothing on the way prints a name, an amount or a count.

**Consequences.** At worst a day of entries is lost, or none if it is noticed within Neon's 6 hours. Production can't deploy until `bin/setup-backups` has run. Whoever loses the key loses the copies. A column still leaves one release after the code stops using it (0013), so the previous version can always be put back. Moving to Neon Launch would add a 7-day rewind on top; nothing here would change.
