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

All commands run on the server, in the folder with the code (`/srv/welltalk/app`). Nobody types a password.

```bash
scripts/ops/new-server.sh app.example.org      # once: writes .env.production with random passwords
# now put backup-public.pem into /srv/welltalk/backups, see "Backups" below
scripts/ops/deploy.sh                          # first start: build, migrate, start, check from outside
alias wt='docker compose -f compose.production.yaml --env-file .env.production'
wt run --rm tools npm run director:create -- --name "Full name" --email name@example.org --institute "Institute name"
```

`.env.production` stays on the server and is never committed. Keep one copy in a password manager: a restore needs the same `AUTH_SECRET`, and a new one signs everyone out and breaks two-factor.

The first start needs the web address to point to the server, because the HTTPS certificate is made then.

**Updating:** `git pull`, then `scripts/ops/deploy.sh`. It makes a backup, builds, migrates, starts and checks, and stops at the first thing that fails. Without `backup-public.pem` it refuses to update.

**When an update goes wrong**, the last line says at which step it stopped.

- **backup or build:** nothing was changed, and the old version still runs.
- **migrate:** the old version still runs. Each run of migrations is kept completely or not at all. Ask before trying again.
- **start or check:** look at `wt logs --tail 50 app`. If this update had no new file in `drizzle/`, go back with `git checkout <older commit>` and `scripts/ops/deploy.sh`. If it had one, the older code may not fit the database: restore the backup that was made at the start of this update.

`npm run container:prove` does all of this with the same scripts on a developer's machine: first start, refused update, update, copy, a lost server and its return. CI runs it on every pull request. `npm run phone:up` starts it for a phone on the same Wi-Fi: see `docs/PHONE-TEST.md`.

## Backups

1. On **your own computer**, once: `scripts/ops/backup-key.sh <folder>`. It makes two files. `backup-public.pem` can only lock backups; copy it into the backup folder on the server. `backup-private.pem` opens them: **keep it and its passphrase away from the server, in two safe places. Without them no backup can be opened, by anyone.**
2. On the server, every night (`crontab -e`):

   ```bash
   30 2 * * * cd /srv/welltalk/app && docker compose -f compose.production.yaml --env-file .env.production exec -T db bash /ops/backup.sh welltalk /backups /backups/backup-public.pem
   ```

   Backups older than 30 days are deleted. `KEEP_DAYS` changes it; it must fit the retention rule in `docs/GO-LIVE.md`.
3. **Copy the backups to another place every day.** A backup on the same server is lost with the server. On an office computer, or another server:

   ```bash
   scripts/ops/fetch-backups.sh user@server:/srv/welltalk/backups ~/welltalk-backups
   ```

   It ends with a warning and an error code when the newest backup is older than 26 hours. Nobody is told by itself: someone has to look, or the computer's own scheduler has to send a message. Sign in as the user who ran `new-server.sh`: the folder is closed to others.
4. **Restore** on a new server, or on your own computer as a rehearsal, with the code and the `.env.production` of the old one:

   ```bash
   scripts/ops/restore-server.sh <file.backup> <backup-private.pem>
   scripts/ops/deploy.sh
   ```

   It refuses a database that is not empty, a wrong key and a damaged file, so it can never replace a running WellTalk. Remove the private key from that machine afterwards. `scripts/ops/restore.sh` does the same for any PostgreSQL 16.

`npm run backup:prove` does all of this with sample data and compares every row, rule and right. CI runs it on every pull request. A restore of a **real** backup still has to be done once before go-live, and then every three months.
