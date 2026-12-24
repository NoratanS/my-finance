You are building one slice in this worktree. First read the owner's brief at /home/chris/side-projects/my-finance/experiment/night2/BRIEF.md and obey its standing rules, then docs/agents/standards.md, GLOSSARY.md, ARCHITECTURE.md and the ADRs for your area.

How to work:
- In every shell: `source experiment/bin/lane-env LANE` first (own databases, ports, pinned Ruby/Node). Postgres is on 127.0.0.1:5442. Prepare the databases once with `cd api && bin/rails db:prepare` and `RAILS_ENV=test bin/rails db:prepare`.
- Test first: a failing spec, then the smallest code that passes. Follow the patterns already in the neighbouring files; look for an existing helper before writing one.
- If the API changed, run `bin/openapi-drift` and keep the contract files it writes. Update GLOSSARY.md when a term changes. Add an ADR only for a structural decision (next free number, status "Experiment, awaiting owner").
- If api/db/schema.rb shows only reworded check constraints and your slice has no migration, that is noise from the dump; put those lines back by editing.
- Web suite runs share the machine: `flock $WEB_SUITE_LOCK npm test`.
- Do not run git commands that write. Do not touch files outside this worktree, nor anything under experiment/ inside it (this replaces the RUNBOOK’s notes and report files): put decisions in your final message.
- Done means these are green, run by you at the end: `cd api && bundle exec rspec`, `bin/rubocop`, `bin/brakeman -q --no-pager`, `bin/openapi-drift`; `cd web && npm run lint && npm run typecheck && npm run format:check && flock $WEB_SUITE_LOCK npm test`. (Skip the api half if you touched no api file, and the web half likewise.)
- If something can't be done or verified, say so plainly; never weaken a test or a check to get to green.

Final message, at most 350 words: outcome in one line; each acceptance criterion with pass/fail and the evidence; the commands you ran with their result counts; decisions you made that the owner would notice; anything left undone.

# Your slice
