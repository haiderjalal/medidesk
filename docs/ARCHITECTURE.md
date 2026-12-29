# MediDesk: Architecture

Status: **approved 2026-12-27**. Phase 1 is being implemented.
Last updated: 2026-12-27
Related: [DATABASE.md](DATABASE.md), [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)

## 1. Sources and precedence

Requirements came from several places that disagree in part. This is the order used to settle conflicts:

1. **Spec A**: "Master Product, Architecture and Development Specification" (26 sections), with its route lists and draft schema.
2. **Spec B**: "MediDesk Clinic Management System" (13 sections). It fills gaps where A is silent.
3. The two diagrams in the repository root (system context and entity relationships).
4. `D:\Projects\CLAUDE.md`. It describes a different product (PeptoLogics), so only its general engineering standards apply, not its product, branding or database content.

### Conflicts resolved

| Topic | Spec A | Spec B | Decision |
|---|---|---|---|
| Clinic routes | `/app/*` | unprefixed (`/dashboard`) | `/app/*` |
| Public booking | `/clinics/[clinicSlug]/book` | `/book/[clinicSlug]` | `/clinics/[clinicSlug]/book` |
| Roles | includes `BILLING_STAFF`, `PLATFORM_ADMIN` | four roles | A's six |
| Consents table | `patient_consents` | `consent_records` | `patient_consents` |
| Phases | 0 to 8 | 1 to 6 | A's numbering, with dependency fixes (see the plan) |
| Client data library | not listed | TanStack Query "where appropriate" | Not installed until a screen needs it |
| Owner's clinical access | full access to own clinic | "permitted" records | Read by default, revocable; signing needs a doctor profile |
| Consultation routes | `/app/consultations/[id]` | also nested under patients | A's routes; the patient page links to them |

### Corrections to the system diagram

- It draws Platform Admin going straight to Server Actions, past Authentication and the Permission Service. **All three experiences pass through both.**
- It omits the public clinic pages and the background job runner. Both are included below.

## 2. System context

```mermaid
flowchart TB
  subgraph Clients
    PUB[Public visitor]
    PAT[Patient]
    STAFF[Owner / Doctor / Reception / Billing]
    ADM[Platform admin]
  end
  subgraph Next["Next.js on Vercel"]
    PROXY["proxy.ts: session refresh, coarse redirects"]
    PAGES[Server Components]
    ACT[Server Actions / Route Handlers]
    AUTHZ[Auth, tenant and permission guards]
    SVC[Feature services]
    REPO[Repositories]
  end
  subgraph Supabase
    AUTH[Supabase Auth]
    PG[("PostgreSQL + RLS + transactional functions")]
    ST[Private Storage]
    CRON[Scheduled job trigger]
  end
  MAIL[Email provider]
  PUB & PAT & STAFF & ADM --> PROXY --> PAGES & ACT
  PAGES & ACT --> AUTHZ --> SVC --> REPO --> PG
  AUTHZ --> AUTH
  SVC --> ST
  CRON --> ACT
  SVC --> MAIL
```

SMS and WhatsApp later plug in beside the email provider, behind the same interface.

## 3. Technology baseline

Versions were read from the npm registry on 2026-12-26. Exact versions get pinned in the lockfile when the project is scaffolded.

| Package | Latest | Use | Note |
|---|---|---|---|
| next, eslint-config-next | 16.5.3 | 16.5.x | Needs Node 20.9 or newer; this machine has 26.14 |
| react | 19.3.1 | 19.3.x | |
| **typescript** | 7.1.2 | **6.0.3** | `typescript-eslint` accepts only `<6.1.0` |
| **eslint** | 10.17.0 | **9.x** | `eslint-plugin-react`, pulled in by the Next config, supports ESLint 9 at most |
| tailwindcss | 4.3.5 | 4.3.x | |
| @supabase/supabase-js, ssr | 2.121.0, 0.12.7 | same | |
| zod, react-hook-form, resolvers | 4.6.7, 7.94.0, 7.0.29 | same | Peer ranges are compatible |
| @fullcalendar/react | 7.2.0 | **Not used** | See below and D13 |
| @tanstack/react-table | 9.3.8 | 9.x | |
| recharts | 3.11.3 | 3.x | |
| @react-pdf/renderer | 4.9.2 | **Not used** | See D16 |
| date-fns, @date-fns/tz | 4.4.0, 1.5.0 | same | |
| vitest, playwright | 5.1.2, 1.66.1 | same | |

**FullCalendar limitation.** The core is MIT. The side-by-side doctor column view (`resource-timegrid`) has a separate, non-MIT license, and its latest release is 6.1.22, which does not match core 7. The spike before Phase 3 also found that core 7 needs `temporal-polyfill`. The calendar is therefore built as server-rendered pages: day (one column per doctor), week and month, plus the daily list. It has no drag and drop; appointments are moved from their own page.

## 4. Four route surfaces

| Surface | Route group | URL | Who gets in |
|---|---|---|---|
| Public | `(public)` | `/clinics/[clinicSlug]/*` | Anyone; published fields only |
| Clinic | `(clinic)` | `/app/*` | Active clinic members |
| Portal | `(patient-portal)` | `/portal/*` | Users linked to a patient record |
| Platform | `(platform)` | `/platform/*` | Platform admins |

`(auth)` holds login, registration, password reset and invitation acceptance. The specs require these flows but list no routes for them. Proposed: `/login`, `/register`, `/forgot-password`, `/reset-password`, `/invite/[token]`, `/onboarding`, `/select-clinic`.

Also missing from the route lists: receipts, the audit log viewer and roles. Proposed: `/app/billing/payments/[id]`, `/app/settings/audit-log`, `/app/settings/roles`.

## 5. Layers and code layout

```text
page / form  ->  server action or route handler  ->  service  ->  repository  ->  Supabase
 renders         parse (Zod), authorize, map error   rules        queries only
```

- Pages render and compose. They hold no business rules.
- Every action parses its input, authorizes, calls one service and returns a typed result.
- Services know nothing about React. Repositories select named columns and never decide policy.
- A feature imports another feature only through that feature's public service.
- Modules that touch secrets or the database import `server-only`.

```text
src/
  app/(auth)|(public)|(clinic)|(patient-portal)|(platform)|api/
  components/ui|layout|shared/
  features/<feature>/components|actions|services|repositories|schemas|types/
  lib/supabase|auth|permissions|validation|security|dates|currency/
  config/  hooks/  types/
  proxy.ts
supabase/migrations|tests|seed.sql
tests/unit|integration|e2e/
docs/
```

This follows Spec A section 22. The top-level `services/` folder holds only logic shared across features (notifications, audit, entitlements).

Action results use one shape:

```ts
type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; code: ErrorCode; message: string; fieldErrors?: Record<string, string[]> };
```

## 6. Tenant isolation

Tenancy uses shared tables with `clinic_id`. Isolation is enforced independently at four layers:

1. **Guards** resolve the user, membership and permission on every request.
2. **Repositories** always filter by the active clinic.
3. **RLS** checks membership and permission in PostgreSQL.
4. **Composite foreign keys** stop a row in clinic A from referencing a row in clinic B.

### Why RLS must check permissions as well as membership

A signed-in user holds their own access token and can call the Supabase Data API directly, skipping the Next.js server entirely. A receptionist could then query `clinical_notes` even though the app hides it. Therefore:

- RLS policies check the same permission keys the server does.
- Tables with workflow rules (appointments, signing, money) grant **no direct writes**. Changes go through database functions.

### Active clinic

A user may belong to several clinics. The selected clinic is kept in an HttpOnly cookie, treated as a hint and checked against membership on every request.

RLS allows rows from *every* clinic a user belongs to, so the repository filter is what keeps two of their clinics from mixing on one screen. Forms also submit the clinic they were rendered for. If that differs from the active clinic (for example, after switching in another tab), the write is refused.

### Guards

| Helper | Guarantees |
|---|---|
| `getAuthenticatedUser()` | Token verified with Supabase Auth, not just read from a cookie |
| `getActiveClinic()` | Clinic from the cookie, with a confirmed active membership |
| `requireClinicMembership(clinicId)` | Membership status is `active` |
| `requireClinicRole(role)` | For the few checks that really concern role |
| `requirePermission(key)` | The default check for actions |
| `requireDoctorAccess()` | Caller has an active doctor profile in this clinic |
| `requirePatientAccess(patientId)` | Staff permission or portal link; writes a data access log |
| `requirePlatformAdmin()` | Added; the spec omits it |

Layouts and `proxy.ts` may redirect for convenience. They are never the security boundary, because actions can be called without rendering a layout.

## 7. Authorization

Effective permissions = role permissions + member grants - member denials. Deny wins.

| Permission | Owner | Doctor | Reception | Billing |
|---|:-:|:-:|:-:|:-:|
| patients.read | yes | yes | yes | yes |
| patients.create / update | yes | yes | yes | |
| appointments.read | yes | yes | yes | yes |
| appointments.create / update | yes | yes | yes | |
| queue.manage | yes | yes | yes | |
| consultations.read | yes | yes | | |
| consultations.create | \* | yes | | |
| consultations.sign | \* | yes | | |
| prescriptions.read | yes | yes | | |
| prescriptions.create / sign | \* | yes | | |
| documents.read (clinical) | yes | yes | | |
| invoices.read | yes | | yes | yes |
| invoices.create | yes | | yes | yes |
| payments.record | yes | | yes | yes |
| refunds.approve | yes | | | |
| reports.read | yes | | | yes |
| services.manage / availability.manage | yes | own schedule | | |
| templates.manage | yes | yes | | |
| staff.manage / clinic.settings.manage / audit.read | yes | | | |

\* Requires a doctor profile. An owner who practises holds one; an owner who only manages the business does not.

Defaults are data in `role_permissions`, so clinics can adjust them. An owner cannot remove the last active owner or grant a permission they do not hold.

**Platform admins** receive no clinic permissions. Support access requires a `support_access_grants` row that the clinic owner approves, names a reason, expires automatically and is logged when used. It covers settings, staff and counts, through one function (`platform_view_clinic`), and never clinical records. It adds no RLS policy, so approval opens no table.

**Patients** are not clinic members. Access flows through `patient_portal_accounts` and covers only their own records that have been released to the portal.

## 8. Critical workflows

These run as PostgreSQL functions, because each needs one atomic transaction and supabase-js cannot hold a transaction open across calls. Validation, orchestration and messaging stay in TypeScript.

### Booking

1. The action validates input and permission.
2. `book_appointment()` rechecks permission, doctor-service assignment, working hours, breaks, leave and holidays.
3. It inserts the appointment. An **exclusion constraint** rejects any overlap, so when two requests race, exactly one wins.
4. It writes history and an audit event in the same transaction. A trigger on the history adds the patient's email to the outbox, if the clinic sends them.
5. The loser receives `SLOT_UNAVAILABLE` and refreshed slots.

Allowed status changes:

```mermaid
stateDiagram-v2
  [*] --> pending
  [*] --> confirmed
  pending --> confirmed
  pending --> cancelled
  confirmed --> checked_in
  confirmed --> cancelled
  confirmed --> no_show
  checked_in --> in_progress
  checked_in --> cancelled
  in_progress --> completed
```

Rescheduling keeps the same appointment, and history records the old and new times.

### Signing and amendments

`sign_clinical_note()` checks that the caller is the authoring doctor, snapshots the content as version 1 and freezes the note with its vitals and diagnoses. Triggers reject later edits by any application role. A correction calls `amend_clinical_note()`, which adds a version with author, reason and time. Prescriptions follow the same rule: once signed, they can only be voided and replaced.

- Only the doctor who saw the patient can edit, sign, correct or void. Colleagues and owners can read, if their permissions allow it.
- Signing a prescription needs a registration number on the doctor's profile. The printed page shows it with a line to sign by hand. **MediDesk does not claim an electronic signature, and the legal requirements for prescriptions are not yet confirmed.**
- What was printed is stored on signing, so later changes to a name or address do not alter it.

### Drafts

`DraftSaver` (`src/lib/draftSaver.ts`) saves about a second after typing stops, one request at a time, and again before signing or leaving the page. A failed save is shown and retried every 10 seconds. If another tab saved first, the save is refused rather than overwriting. There is no offline storage: text typed while disconnected is lost if the page is closed, after a browser warning.

### Allergy check

The database compares the words of each medicine with the patient's active allergies, allowing small spelling differences. A match must be answered with a reason before signing. **It compares names only.** It does not know that amoxicillin is a penicillin, and checks no doses or interactions. The screen says so.

### Money

- Amounts are integer paisa (`bigint`); PKR 1 = 100 paisa. A shared `Money` module parses and formats them.
- Issued invoices are immutable. Mistakes are voided and reissued.
- A payment and its allocations commit together, with invoice rows locked so concurrent payments cannot over-allocate.
- A refund is a new transaction that adds negative allocations. Balances are computed, never stored.
- Billing tables have no grants. Every read and write goes through a database function that checks the permission first.
- The browser chooses the ID of an invoice, payment or refund and keeps it while the form is open, so a repeated request is recorded once.
- Invoices are searched by a server action, so patients' names never appear in addresses or browser history.

### Notifications

A transactional outbox: business transactions insert a `notifications` row, and a scheduled job claims due rows with `FOR UPDATE SKIP LOCKED`, sends, and retries with backoff up to a limit. Idempotency keys prevent duplicates. Messages contain the clinic, time and a link, and never a diagnosis, service name or doctor specialty.

- The outbox is filled only while the clinic has emails turned on, so nothing old goes out later. A message about a time that has since changed is dropped when it is claimed.
- Actions that change an appointment send what is due after their answer (`after()`). `GET /api/cron/notifications` runs once a day, queues tomorrow's reminders and retries the rest. Vercel's free plan allows no more than daily jobs.
- Resend is called with `fetch`. The message's ID is the idempotency key. A wrong key or used-up limit stops the batch, so the other messages keep their attempts.

### Patient portal

- Staff create a one-time link; only its hash is stored. The patient signs in, then gives the birth date or phone the clinic has on file.
- Patients have no table access. Every read is a function that starts from `private.require_portal`, returns only records staff have shared, and is logged with `via_portal`.

### Public pages and online booking

- `anon` has no database access. The server calls three functions for visitors with the secret key, from one named module, with limits per address and phone.
- A request holds its time. Staff match it to a patient, or register one, when they confirm. Appointments and requests for a doctor take the same lock, so they cannot overlap.

### Intake forms

- Changing a form adds a version; forms already sent keep their questions. Submitted answers cannot change.
- Reading answers needs `consultations.read` and is logged. A clinician decides what to add to the record.

### Plans and limits

Clinics pay outside MediDesk. An administrator puts a clinic on a plan until a date and records the payment (`platform_set_plan`). Limits are checked by triggers on `clinic_members` and `doctor_profiles` when someone becomes active, so every way of adding a person is covered, and again when inviting, so the person inviting is told first. Registering patients and recording care are never limited. The subscription and support pages use `requireClinicContact`, which keeps working after a subscription lapses.

### Clinic export

Only the owner may export, after entering their password again, up to 5 times an hour, also while the clinic is read-only. The server calls `start_clinic_export` and `read_clinic_export` with the secret key, and both check the owner again. Each kind of record is one CSV, streamed in pages of 1,000 rows, so nothing is stored. Cells that a spreadsheet could run as a formula are defused. Drafts are left out and uploaded files are only listed. Starts and downloads are audited.

### Note templates

A template adds questions to the ordinary note. Saving one adds a version; a visit keeps the exact version it used, and its answers are part of the signed snapshot. Starters belong to no clinic and cannot be used until a clinic saves its own copy.

## 9. Files

- One private bucket, with paths `{clinic_id}/{patient_id}/{document_id}`. Original file names live only in the database.
- Allowlisted types (PDF, JPEG, PNG, WebP) of at most 4 MB, checked by content signature. The cap comes from Vercel, which refuses requests above 4.5 MB. Larger files need direct uploads to Storage.
- Downloads use signed URLs of about 60 seconds, issued after a permission check and logged.
- Clinic logos go in a separate public bucket.
- Malware scanning is an open item, required before patients can upload.

## 10. Caching and rendering

- Clinic, portal and platform pages render dynamically. **Patient data never enters a shared cache.**
- Public clinic pages are not cached either, so a clinic that hides its page disappears at once.
- `src/lib/sharedCache.ts` keeps two reference lists for an hour: medical specialties and permission names. They are the same for every signed-in user. Nothing that belongs to a clinic, patient or account may use it.
- Each clinic area has a `loading.tsx` with the outline of its page. The waiting room shows steps before the server confirms them. Bookings, clinical records and money always wait.
- **Pages run next to the database.** `vercel.json` runs them in Seoul (`icn1`), where the Supabase project is (`ap-northeast-2`). If the database moves, change both together: each trip between regions is paid several times per page.
- **Count trips, not queries.** Queries that do not need each other's answer run together. `startEarly` begins work whose result may turn out not to be needed, and `getPatientWith` loads a patient's records while the patient is looked up. A normal page waits for two trips: access, then data.
- **A server action that changes data must call `revalidatePath`.** Its answer then already holds the updated page. `useActionRunner` reloads only after a failure, so an action that forgets this leaves the old page on screen.
- React's `cache` works while rendering, not in actions. Actions pass `clinic.userId` on instead of asking who is signed in again.
- The waiting room polls at first. Realtime is considered once usage shows a need.

## 11. Security baseline

- The service-role key is used only by the job runner, webhooks and a few named admin tasks, in a single `server-only` module. Lint blocks imports elsewhere.
- Rate limits cover login, reset, invitations, public booking, slot lookup and exports. They use a PostgreSQL counter first, which avoids adding a vendor. Patient search, showing an ID number, uploads and booking are limited per person (`src/lib/security/userLimits.ts`).
- Every Supabase call goes through `src/lib/supabase/fetch.ts`, which gives up after 10 seconds (30 for files). An outage shows an error and never counts as being signed out.
- Traces are cleaned by an allowlist in `src/lib/observability/privateSpans.ts` before any exporter sees them, because addresses can hold patient IDs and invitation tokens.
- Security headers include CSP, HSTS and frame denial. Two-step sign-in is offered to all staff and required for platform admins. Once set up, the database refuses sessions that have not completed it.
- People are signed out after 30 minutes without input (`src/config/session.ts`), with a warning 2 minutes before. The browser runs the timer, and `proxy.ts` ends idle sessions if the browser was closed. Only real input counts as activity, so screens that refresh themselves do not keep a session alive.
- Database permission checks require a live session, so signing out takes effect there at once.
- Logs carry IDs, codes and a correlation ID, and never names, phones, notes or request bodies.
- `/api/health` says only whether the site and database work. A failed page logs `request_failed` with its route pattern and digest, never the address or message.
- Audit and access logs are append-only.
- No analytics or AI provider receives patient data.
- Compliance is not claimed. That needs a legal review (see the plan, R3).

**Read logging:** notes, vitals, diagnoses and prescriptions can be read only through database functions that record the reader, so the Data API offers no way around the log. **Known limit:** allergies, medical history and current medicines are still ordinary tables under RLS. The app logs each view, but a permitted staff member calling the Data API directly could read them unlogged.

## 12. Interface design

The supplied references suggest a calm, light workspace: grouped sidebar, a compact row of statistics, colour-coded calendar blocks, and a prescription form with patient context beside the drug list. MediDesk uses its own palette and components.

Contrast of each token against white, compared with WCAG AA (4.5:1 for normal text):

| Token | Hex | Contrast with white | Use |
|---|---|---|---|
| Primary | `#163B65` | passes | Text, buttons, navigation |
| Secondary | `#2878C7` | passes on white (4.56), **fails on the `#F5F7FA` page background** (4.25) | Buttons, links on white cards; links on the page background use Primary |
| Success | `#16A085` | **fails for text** | Fills, icons, borders |
| Warning | `#F0A33A` | **fails for text** | Fills with dark text |
| Danger | `#DC6262` | **fails for text** | Fills, borders |

Success, warning and danger each need a darker text shade, defined as an extra token. Status is always shown with a label as well as colour.

Tokens live in `src/app/globals.css`. Inter is the body font and Plus Jakarta Sans the heading font. Muted text is `#55647A`, because the brand slate `#738197` fails AA at body size.

- **Accents.** Specialty icons and colours are in `src/config/specialties.ts`. A component sets `--accent`, and `accent-tile` derives a readable tint and text colour from it. An accent never carries meaning without a label.
- **Gradients.** `bg-brand` and `bg-hero` are dark enough for white text along their whole length. Use them for the active page, primary buttons and welcome areas, not for ordinary cards.
- **Signature background.** `MedicalFloatingBackground` takes `variant`, `density`, `opacity`, `speed`, `colorTheme` and `enabled`. It is hidden from screen readers and from print, never clickable, keeps clear of text, shows fewer icons on phones, and stops for people who prefer reduced motion.
- **Home page.** `/` is public and lives in `src/features/marketing`; signed-in people go straight to `/start`. Scrolling plays five scenes: `strands/shapes.ts` holds the shapes and timeline as pure functions, `renderer.ts` draws them with plain WebGL, and `ScrollStory` moves the text with the same value. The sign-in panel reuses it through `StrandCross`. Without WebGL the text still works, and with reduced motion it redraws only on scroll. The page lists only features that work: move an item out of "Coming next" in `HomeSections` when its phase ships. It is the only page search engines may index.
- **Motion** elsewhere is CSS only, using transforms and opacity, so no animation library is shipped.

Desktop is the main target for doctors and reception. Booking, the portal and the daily schedule must work fully at phone width. Components use logical CSS properties (`start`, `end`) so that Urdu right-to-left layout does not require a rewrite.

## 13. FHIR readiness

No FHIR server is planned for the MVP. The schema keeps the mapping possible through stable UUIDs, coded values with a `code_system`, and UTC instants. The mapping table is in [DATABASE.md](DATABASE.md#9-fhir-mapping).

## 14. Decision log

| # | Decision | Alternative rejected | Reason |
|---|---|---|---|
| D1 | Shared schema with `clinic_id` and RLS | Schema or database per clinic | Specified; far simpler migrations |
| D2 | Permission checks in RLS too | Server checks only | The Data API can be called directly |
| D3 | Database functions for multi-row workflows | Several supabase-js calls | Those are not atomic |
| D4 | Exclusion constraint for overlaps | Check, then insert | The check loses races |
| D5 | `doctor_id` is the user's ID, with a composite key to `doctor_profiles` | Plain key to `profiles` | Proves the person is a doctor in *that* clinic |
| D6 | Active clinic in a cookie | Clinic ID in every URL | Keeps the specified routes |
| D7 | PostgreSQL outbox | External queue | Commits with the business data; no new vendor |
| D8 | Template definition as versioned JSON | `clinical_template_fields` rows | One atomic version; the draft schema already has the JSON column |
| D9 | TypeScript 6 and ESLint 9 | Latest majors | The lint toolchain does not support them yet |
| D10 | No Supabase client in the browser | Browser client with a public key | Session cookies can be HttpOnly, and all access passes the server guards |
| D11 | PGlite for database tests | Docker-based Supabase only | Runs anywhere in seconds; a real project is still needed before release |
| D12 | Read `auth.sessions` in permission checks | Trust tokens until they expire | Immediate sign-out; depends on a Supabase-managed table, so recheck after Supabase Auth upgrades |
| D13 | Own calendar pages instead of FullCalendar | FullCalendar 7 | No client code or new dependency, keyboard access, and a free column per doctor. Costs drag and drop |
| D14 | Patient search through a server action | Search text in the URL | Names, phones and CNICs stay out of browser history and request logs |
| D15 | `@vercel/otel` with our own privacy filter | A monitoring vendor's SDK | Works with any OpenTelemetry service. Next.js's own fetch spans are off because they contain addresses |
| D16 | Browser printing for prescriptions, including "Save as PDF" | A PDF library | The browser shapes Urdu correctly and nothing is stored or added. Fonts depend on the computer, and Urdu prints in a plain style rather than Nastaliq |
| D17 | Notes and prescriptions readable only through logging functions | Tables with RLS and logging in the app | Reads cannot skip the log. New columns must be added to a function before a screen can show them |
| D18 | `proxy.ts` checks the token's signature without a network call | Ask Supabase Auth twice per page | One trip less on every request. Pages and actions still ask Supabase Auth, and the database checks that the session exists, so an ended session is still refused |
| D19 | Emails through Resend's HTTP API | Its SDK, SMTP | One small call, no dependency |
| D20 | Visitors are served by the server with the secret key | Grants to `anon` | The limits cannot be skipped by calling the Data API |
| D21 | Exports are streamed, not stored | Files in a bucket with an expiry | No second copy of a clinic's records to protect or delete |
| D22 | Browser tests use a stand-in for Supabase built on PGlite | Docker-based Supabase, a shared test project | Runs anywhere, without keys. It cannot show real simultaneity or Supabase Auth itself |
