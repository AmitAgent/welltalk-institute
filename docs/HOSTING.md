# Hosting

Nothing is deployed. This page compares three simple choices for one small institute in India and says what each needs from WellTalk. The product owner chooses; then `docs/GO-LIVE.md` is worked through.

Prices were read on the providers' own pages on **29 December 2026**, in US dollars a month, before tax. They change, so look again before paying.

## The choices

| | 1. One server, DigitalOcean Bangalore | 2. One server, AWS Lightsail Mumbai | 3. Managed service, Render Singapore |
| --- | --- | --- | --- |
| Where the data is | India | India | Outside India. Render's list of regions has none in India |
| What runs it | Our container setup, `compose.production.yaml` | The same | Render builds our container; its own PostgreSQL |
| Server, 2 GB memory | $12.00 | $12, with half of the listed data transfer in Mumbai | From $7 for 512 MB, plus PostgreSQL from $6 for 256 MB. Probably too small; not tested |
| Provider's own copies | 20% of the server's price for weekly, 30% for daily | Snapshots $0.05 for each GB | Point-in-time recovery, 3 days on the free workspace plan, 7 days on the $25 plan |
| Who updates the server | You, or someone you pay | You, or someone you pay | Render |
| Tried with this code | The container setup runs on a developer's machine, not yet on a real server | The same | No. Making our two database roles there has not been tried |
| Effort for you | Medium | Medium | Low each month, more at the start |

Sources: [DigitalOcean servers](https://www.digitalocean.com/pricing/droplets), [DigitalOcean regions](https://docs.digitalocean.com/platform/regional-availability/), [Lightsail](https://aws.amazon.com/lightsail/pricing/), [Render prices](https://render.com/pricing), [Render regions](https://render.com/docs/regions). The Lightsail price page names Mumbai for data transfer but does not list where servers can be made: check this in the AWS console.

**Suggestion: choice 1**, with 2 GB of memory. The data stays in India, there is one bill, and it is the setup that was tested. Choice 2 is as good if WellTalk already has an AWS account. Choice 3 suits someone who never wants to look after a server and accepts data outside India; ask the legal adviser first.

## What each needs from you

**All three:** a web address (domain) and access to its DNS settings; a person who receives the provider's emails and bills; a payment card; two people who know where the passwords and the backup key are; a decision on who installs updates.

- **1 and 2:** an account with two-factor on, a server with Ubuntu LTS and Docker, a firewall that lets in only ports 80, 443 and SSH, SSH by key only, and automatic security updates. About an hour each month for updates.
- **3:** an account with two-factor on, a yes to data outside India, and work by us: the two database roles, the header with the visitor's address, and a place to run the encrypted backup.

## Choices 1 and 2, step by step

`.env.production` stays on the server and is never committed. Make each password with `openssl rand -hex 24`.

```bash
SITE_ADDRESS=              # for example app.example.org, without https://
POSTGRES_ADMIN_PASSWORD=
DB_OWNER_PASSWORD=
DB_APP_PASSWORD=
AUTH_SECRET=               # changing it later signs everyone out and breaks two-factor
INSTITUTE_ID=              # uuidgen, once, and never change it
BACKUP_FOLDER=/srv/welltalk/backups
```

```bash
alias wt='docker compose -f compose.production.yaml --env-file .env.production'
wt up -d --build --wait                                  # start, or update after a git pull
wt run --rm tools npm run db:migrate                     # one command: migrate
wt run --rm tools npm run director:create -- --name "Full name" --email name@example.org --institute "Institute name"
```

The first start needs the web address to point to the server, because the HTTPS certificate is made then. `https://<address>/api/health` must say `ok`.

**Updating:** make a backup, `git pull`, `wt build`, migrate, then `wt up -d --wait`. If an update goes wrong, start the older version again. When the database itself was changed, restore the backup into a new database: migrations are rolled back on local databases only, never on real data.

`npm run container:prove` starts all of this on a developer's machine with throwaway passwords, checks it from outside and removes it.

## Backups

1. On **your own computer**, once: `scripts/ops/backup-key.sh <folder>`. It makes two files. `backup-public.pem` can only lock backups; copy it into the backup folder on the server. `backup-private.pem` opens them: **keep it and its passphrase away from the server, in two safe places. Without them no backup can be opened, by anyone.**
2. On the server, every night (`crontab -e`):

   ```bash
   30 2 * * * cd /srv/welltalk/app && docker compose -f compose.production.yaml --env-file .env.production exec -T db bash /ops/backup.sh welltalk /backups /backups/backup-public.pem /files
   ```

   It writes two files: the database, and `-files.backup` with the uploaded PDFs. Keep both.
   Backups older than 30 days are deleted. `KEEP_DAYS` changes it; it must fit the retention rule in `docs/GO-LIVE.md`.
3. **Copy the backups to another place every day**, for example the provider's object storage or an office computer that fetches them. A backup on the same server is lost with the server. This copying is not built, because it depends on the choice above.
4. Restore into a **new, empty** database, never over the old one:

   ```bash
   scripts/ops/restore.sh <file.backup> <backup-private.pem> <empty database>
   scripts/ops/restore-files.sh <name-files.backup> <backup-private.pem> <empty folder>
   ```

   It needs `pg_restore` 16, `openssl` 3 and the two roles from `docker/production/init.sh`. It refuses a database that is not empty, a wrong key and a damaged file.

`npm run backup:prove` does all of this with sample data and compares every row, rule and right. CI runs it on every pull request. A restore of a **real** backup still has to be done once before go-live, and then every three months.
