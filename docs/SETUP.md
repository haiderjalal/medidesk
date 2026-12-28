# Setup

## 1. Supabase project

Create a **new** project used only by MediDesk. Do not use the one in `D:\Projects\.mcp.json`: it belongs to something else. Use separate projects for development and production.

Apply the files in `supabase/migrations` in name order, using **one** of these methods.

**SQL Editor.** Open the new project, check its name at the top, then paste and run each file completely, in this order:

1. `20261227000100_tenancy_tables.sql`
2. `20261227000200_access_control.sql`
3. `20261227000300_tenancy_functions.sql`
4. `20261227000400_clinic_setup.sql`
5. `20261227000500_two_step_sign_in.sql`
6. `20261227000600_active_sessions.sql`
7. `20261227000700_patients.sql`
8. `20261227000800_patient_documents.sql`
9. `20261227000900_services_and_hours.sql`
10. `20261227001000_appointments.sql`
11. `20261228001100_faster_patient_search.sql` (speed only: the app also works without it)
12. `20261228001200_consultations.sql`
13. `20261228001300_prescriptions.sql`
14. `20261228001400_faster_access_rules.sql` (speed only: the app also works without it)
15. `20261228001500_billing.sql`

Apply migrations **before** deploying the code that uses them. Migration 8 also creates the private storage bucket `patient-documents` and its access rules. Check under Storage that the bucket exists and is not public.

Stop if one fails, and do not run the next. Each file runs once only. Supabase does not record files run this way, so before using the CLI on this project later, mark them as applied with `npx supabase migration repair --status applied 20261227000100` (and the same for the others).

**Supabase CLI.**

```
npx supabase init
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --dry-run
npx supabase db push
```

`db push` changes the linked project. Check the project reference first.

## 2. Authentication settings

In the Supabase dashboard:

1. Require email confirmation. Invitations depend on it: they trust only confirmed addresses.
2. Set the Site URL, and add `<SITE_URL>/auth/confirm` with any query string to the redirect allow list.
3. Set the minimum password length to 10, to match the app.
4. Configure an SMTP provider before inviting real users. The built-in sender is meant for testing only.
5. Under Multi-Factor, allow authenticator app (TOTP) enrolment and verification. Platform administrators cannot work without it.
6. Recommended: change the email templates so links also work when opened on another device.
   - Confirm signup: `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup`
   - Reset password: `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery`

`RedirectTo` already ends in `?next=...`, which returns invited people to their invitation after they confirm.

## 3. Environment

Copy `.env.example` to `.env.local` and fill it in. All values are server-side. `SUPABASE_SECRET_KEY` bypasses Row Level Security and must never reach the browser.

Then run `npm run dev`.

## 4. First platform administrator

There is no screen for this, on purpose. After registering normally, run once in the SQL editor:

```sql
insert into public.platform_admins (user_id)
select id from public.profiles where email = 'admin@your-domain';
```

They must then set up two-step sign-in before the platform pages open.

If someone loses their only authenticator, confirm who they are first, then remove the factor from their user record in the Supabase dashboard. They sign in with their password and set up a new one.

## 5. Tests

`npm test` applies the migrations to an in-process PostgreSQL (PGlite) with a small stand-in for Supabase's roles, default grants and `auth.uid()`. It runs without Docker or a network.

It does not cover Supabase Auth, PostgREST query syntax, Storage, or true simultaneous connections. Those need a run against a real development project.

## Response times and tracing

Each request writes a `request_timed` log line with its route, status and duration. Collect `durationMs` for `stage: "page"` to work out P95.

Full traces are sent nowhere until you choose a destination: a tracing integration in Vercel, or any OpenTelemetry service through `OTEL_EXPORTER_OTLP_ENDPOINT` (and `OTEL_EXPORTER_OTLP_HEADERS` for its key). Traces hold route names and timings only.

`npm run test:load` measures the main queries against 100,000 made-up patients in an in-process database. It is not part of `npm test`, and does not replace a load test against real Supabase.
