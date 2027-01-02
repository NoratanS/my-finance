# When data goes wrong

What protects the data, and why: [ADR 0025](adr/0025-production-data-safety.md).

## Set up, once

`bin/setup-backups` creates the private backups repo and the key. Put the key file and its passphrase in your password manager.
Then open one backup, to know that you can:

```sh
git clone git@github.com:<you>/my-finance-backups.git
bin/restore-backup my-finance-backups/nightly/<newest>.cms ~/.config/my-finance-backups/key.pem
```

## Something is wrong in production

1. **Stop changing things.** Ask the other user to stay out of the app.
2. **Only the code is bad** (errors, wrong figures, data intact): put the previous version back in Vercel → Deployments → Instant Rollback (Hobby goes back one version only). The database stays as it is; the previous version works with it. Fix the code and deploy as usual, then **promote that deployment in Vercel**: after a rollback, new deploys don't reach users until you do.
3. **Data is damaged, and it happened under 6 hours ago:** Neon → Backup & Restore → rewind the production branch to just before. Entries made since are lost, so note them first. Neon keeps the state from before the rewind as a branch named `…_old_<time>`.
4. **Older than 6 hours:** pick the last good copy: `deploys/` holds one from just before each deploy, `nightly/` one per night. Create an empty database in Neon, then:

   ```sh
   TARGET_URL='<its direct URL>' bin/restore-backup <file>.cms ~/.config/my-finance-backups/key.pem
   ```

   It refuses a database that isn't empty. Look at the result before pointing production at it: `DATABASE_URL` in Vercel, and `DATABASE_URL_UNPOOLED` in GitHub's `production` environment and in the backups repo. Then deploy again.
5. **Only one person's data is wrong:** their own backup from Settings restores into a new, empty account, and leaves the other person alone.

## A deploy stopped at "Rehearse the migrations"

Production wasn't touched. The message names the columns that would change. If that's intended, add `# Changes data: table.column` to the migration. To see a failure in full, rehearse on your own machine:

```sh
bin/restore-backup <newest>.cms ~/.config/my-finance-backups/key.pem
cd api && DATABASE_URL=postgres://postgres:scratch@127.0.0.1:5499/copy RAILS_ENV=production SECRET_KEY_BASE_DUMMY=1 bin/rails db:migrate
docker rm -f my-finance-scratch
```
