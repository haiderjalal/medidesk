# Runbooks

What to do when something breaks, and how to prove that recovery works. Facts about Supabase backups were read from its documentation on 2026-12-29; check them again before relying on them.

## 1. Know when the site is down

`/api/health` answers `200` when the site and its database work, and `503` when they do not. It gives no reason, because anyone can open it. The reason is in the logs.

Set up once, with any uptime service (many have a free plan):

1. Create an HTTP check on `https://YOUR-SITE/api/health`, every 5 minutes, expecting status `200`, with a timeout of at least 10 seconds.
2. Send alerts to a phone, not only to email.
3. Test the alert: point the check at a wrong address for a moment, and confirm that you are told.

Migration `20261229002500_health.sql` must be applied first. Without it the page always answers `503`.

## 2. Find out what is wrong

In Vercel, open the project, then **Logs**, and search for these names:

| Log line | Meaning |
|---|---|
| `health_check_failed` | The database did not answer in 5 seconds, or `check_health` is missing |
| `supabase_unreachable` | A call to Supabase failed or took too long |
| `request_failed` | A page failed. Shows the route, and the digest that identifies the error |
| `action_failed` | A button or form failed for an unexpected reason |
| `export_failed`, `export_interrupted` | A clinic export did not finish |
| `reminder_job_failed`, `email_dispatch_failed`, `email_not_sent` | Patient emails |
| `request_timed` | Every request, with `durationMs`. Use it to see when slowness began |

Logs never hold patient details. How long Vercel keeps them depends on the plan, so copy what you need early.

Then check, in order: the Vercel and Supabase status pages; whether the trouble began with a deployment; the Supabase dashboard for a paused project, a full disk or high load.

## 3. Common failures

| What you see | Do this |
|---|---|
| Trouble began right after a deployment | In Vercel, open Deployments, choose the last good one and use **Instant Rollback**. This does not undo migrations. They only add things, so older code normally keeps working |
| Pages fail after a deployment that needed a migration | Apply the missing migration, in order ([SETUP.md](SETUP.md)) |
| Supabase is down | Wait. MediDesk shows an error and saves nothing. Clinics continue on paper and enter it later |
| Emails are not arriving | Check the Resend dashboard and `RESEND_API_KEY`. Appointments are not affected |
| One person cannot sign in | Too many attempts lock for a while. A lost authenticator: [SETUP.md](SETUP.md), section 5 |

## 4. Suspected leak or stolen account

Speed matters more than certainty. Write down the time of each step.

1. **One account.** In Supabase, under Authentication, ban the user. Then end their open sessions in the SQL editor: `delete from auth.sessions where user_id = 'THEIR-ID';`. Access to clinic data stops at once, because the database checks for a live session.
2. **A leaked server key.** Create a new secret key in Supabase, set it in Vercel, redeploy, check that the site works, then delete the old key. The same order applies to `RESEND_API_KEY` and `CRON_SECRET`.
3. **A fault in the site that shows one clinic's data to another.** Roll back, or pause the project in Vercel. Being offline is better than leaking.
4. **Keep the evidence.** Do not delete rows or logs. `audit_logs` holds changes, `data_access_logs` who opened records, `security_events` refused access, and `clinic_exports` who took a full copy.
5. **Find the extent.** Which clinics, which patients, from when until when. Known gap: allergies, medical history and current medicines can be read through the Data API without a log line.
6. **Tell people.** Who must be told, and how quickly, needs a lawyer's answer (risk R3). Ask before launch, not during an incident.
7. **Afterwards**, write down what happened, why, and which test would have caught it. Then add that test.

## 5. Backups: what exists

| Supabase plan | Daily database backups |
|---|---|
| Free | **None** |
| Pro | Kept 7 days |
| Team | Kept 14 days |
| Enterprise | Kept 30 days |

- A daily backup can lose up to a day of work. Point-in-time recovery is a paid addition that brings this down to minutes.
- **Uploaded files are not in these backups.** A restored database lists patient documents, but a deleted file does not come back. They need a separate copy, which does not exist yet.
- A clinic's own export is a readable copy, not a backup. It cannot be loaded back.

**Do not store real patient data on the Free plan.**

## 6. Restore

Always restore into a **new project** first. Restoring in place overwrites everything written since the backup.

1. Stop new work if the data is damaged: pause the project in Vercel, and note the time.
2. In Supabase, open Database, Backups, **Restore to a new project**, and choose the last backup before the damage. This needs a paid plan and costs extra for the second project.
3. **Stop anything that acts by itself** in the new project, such as scheduled jobs. Do not connect it to the live site, or patients may get emails twice.
4. Run `supabase/checks/restore_check.sql` in the SQL editor of the new project, then the live one, and compare. Rows marked "must be 0" must be 0. Counts may be a little lower in the copy.
5. Set by hand what a restore does not copy: authentication settings, API keys, email settings, and the files in `patient-documents`.
6. Point a **test** deployment at the new project. Sign in, open a patient, a signed note, a prescription and an invoice.
7. Decide: copy the lost rows back with a reviewed migration, or move the live site by changing its Supabase variables in Vercel.
8. Write down how long it took and how much was lost.

**Rehearse this before launch, and then every three months.** It has not been done yet.

| Date | Backup time | Minutes taken | restore_check result | By |
|---|---|---|---|---|
| | | | | |

## 7. Checks that need a separate test project

These cannot be done on your own computer, and must never run against the live project.

1. Create a new Supabase project, for example `medidesk-test`. Apply every migration ([SETUP.md](SETUP.md), section 1). Never copy real patients into it.
2. Create `.env.test-project` in the project folder. Git ignores it.

   ```
   TEST_SUPABASE_URL=
   TEST_SUPABASE_PUBLISHABLE_KEY=
   TEST_SUPABASE_SECRET_KEY=
   ```

3. Many people at the same instant, booking one time, paying one invoice and taking the last staff place:

   ```
   node --env-file=.env.test-project scripts/check-test-project.mjs
   ```

   Every line must say OK. The script refuses the project named in your other `.env` files.

4. Many people using the site. Deploy a copy that uses the test project, then set `LOAD_URL`, `LOAD_EMAIL` and `LOAD_PASSWORD` and run:

   ```
   npm run test:load:website
   ```

   It refuses the live address. Check your Vercel plan's rules on load testing first.

5. By hand: upload a document, confirm an email link, set up two-step sign-in, send one appointment email to yourself.
