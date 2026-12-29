# MediDesk: Implementation Plan

Status: **Phases 1 to 6 built, not yet tested against real Supabase.** Architecture approved 2026-12-27.
Last updated: 2026-12-28
Related: [ARCHITECTURE.md](ARCHITECTURE.md), [DATABASE.md](DATABASE.md)

## Phase 1 status

| Item | State |
|---|---|
| Project scaffold, strict types, lint, CI file | Done |
| MediDesk `CLAUDE.md` | Done |
| Tenant tables, RLS, workflow functions | Done; tested in PGlite, applied to Supabase by the owner |
| Two-clinic isolation and permission tests | Done |
| Login, registration, password reset | Built; **untested against real Supabase Auth** |
| Onboarding, clinic switcher, invitations, roles, member permissions | Built; **screens untested with real data** |
| Clinic details, audit log viewer | Built; same limit |
| Platform admin: list, suspend, reactivate, extend | Built; same limit |
| Two-step sign-in | Built and enforced in the database; optional for staff, required for platform admins. **Untested against real Supabase Auth** |
| Doctor profile, locations and specialties screens | Built; forms and database rules tested, **screens untested with real data** |
| Idle sign-out after 30 minutes, signed-in devices (R12) | Built; **untested against real Supabase Auth** |
| Component tests | Clinic setup, two-step and idle sign-out |
| Visual redesign | Applied to every existing page. Later phases reuse its components |
| Public home page | Built. Update its feature list as phases ship |
| End-to-end tests | Not started; need a development project |

Decisions applied: Q1 (self-signup with trial), Q2 (read-only when lapsed), Q3 (own Supabase project), Q4 (merged `CLAUDE.md`).

Assumptions to confirm: the trial lasts 14 days, invitations last 7 days, and staff send invitation links themselves, because no email provider is connected.

## Phase 2 and 3 status

Everything here is tested in PGlite and with component tests, and its screens were reviewed with made-up data. **None of it has run against real Supabase, and file uploads have never reached real Storage.**

| Item | State |
|---|---|
| Registration, numbering, duplicate warning, search, archive | Built |
| Contacts, ID numbers, consent, history, allergies, medicines | Built. Medical entries cannot be rewritten, only marked resolved, stopped or a mistake |
| Private documents, access log | Built. 4 MB limit |
| Services, weekly hours, leave, holidays, extra hours | Built |
| Booking, moving, cancelling, check-in, no-show, repeat bookings | Built. PGlite uses one connection, so **truly simultaneous booking still needs a test on real PostgreSQL** |
| Calendar (day, week, month), daily list, waiting room | Built without FullCalendar (ARCHITECTURE.md D13) |
| Load test with realistic volumes (R14) | Main queries measured in-process with 100,000 made-up patients (`npm run test:load`). Not done against real Supabase or with many users at once |
| Patient photo, data import, telling patients about changes | Not built |

Defaults applied, to be confirmed: Q5 (a walk-in gets a token, not a slot), Q6 (no overbooking), Q7 (staff bookings start confirmed).

## Phase 4 status

Tested in PGlite and with component tests. The screens were used in a browser against the real migrations in PGlite, with made-up data. **None of it has run against real Supabase, and no doctor has reviewed it.**

| Item | State |
|---|---|
| Consultation from the waiting room, an appointment or a patient, with autosave | Built |
| Notes, measurements, diagnoses | Built. One built-in SOAP template |
| Signing, corrections, version history | Built. Signed rows reject changes even from the database owner |
| Prescriptions, medicine list, saved sets, voiding and replacing | Built |
| Allergy warning | Built. Compares names only |
| Printing and PDF through the browser, with Urdu (R10) | Built. Checked in Edge on Windows; other browsers and phones not checked |
| Patient's visits | Built |

Decided by the owner: Q8 and Q9 (yes, logged and revocable), Q11 (a line to sign by hand). Q10 uses its default. Rules chosen while building, to be confirmed: only the treating doctor can sign or correct; signing completes the visit; a prescription needs a registration number; temperature is in °F.

## Phase 5 status

Tested in PGlite and with component tests. The screens were used in a browser against the real migrations in PGlite, with made-up data. **None of it has run against real Supabase.**

| Item | State |
|---|---|
| Invoices from an appointment or a patient, drafts, discounts, issuing, cancelling | Built. Issued invoices reject changes even from the database owner |
| Full and part payments, one payment for several invoices | Built. Sending the same payment twice records it once |
| Two people taking a payment at the same moment | Built with row locks, but PGlite uses one connection, so **this phase's concurrency condition still needs a test on real PostgreSQL** |
| Receipts, refunds, what a patient owes | Built. A test compares every balance with the journal |
| Printing and PDF of invoices and receipts | Built. Checked in Edge on Windows only |
| Collection report by day, method, person and doctor; money on the dashboard | Built |
| JazzCash and Easypaisa | Recorded by hand. Nothing is checked with either company |
| Due dates and overdue invoices, deposits and money paid in advance, closing the cash drawer | Not built |

Decided by the owner: Q12 to Q14, and anyone who can create invoices may also give discounts and cancel unpaid invoices, with a reason. Rules chosen while building, to be confirmed: a service is charged at its fee, so charging less is a discount; a payment cannot be more than is owed; the reason for a discount is not printed; cancelled invoices are left out of the report.

## Phase 6 status

Started at the owner's request before the MVP gate, **which is still open**: no security review, end-to-end tests or restore test has been done. Tested in PGlite and with component tests. The main screens were used in a browser against the real migrations in PGlite, with made-up data. **None of it has run against real Supabase or Resend.**

| Item | State |
|---|---|
| Portal link, account, own appointments, records staff share | Built. Everything a patient opens is logged |
| Public clinic page and booking requests by anyone | Built. Off until the clinic turns it on. Staff confirm each request |
| Booking from the portal | Built. Pending until staff confirm |
| Simultaneous requests for one time | Built with a lock per doctor. PGlite uses one connection, so this **still needs a test on real PostgreSQL** |
| Emails when an appointment is confirmed, moved or cancelled, and the evening before | Built, tested with a stand-in for Resend. **Off until Resend is set up (SETUP.md section 4) and the clinic turns them on** |
| Intake forms, answered in the portal | Built. Answers never enter the record by themselves |
| WhatsApp and SMS, editable message texts, patient uploads, cancelling or moving online | Not built |

Decided by the owner: Q15; patients see only what staff share; anyone may ask for an appointment with a name and phone; emails go through Resend. Rules chosen while building, to be confirmed: portal links last 7 days and lock after 5 wrong answers; online requests need 2 hours' notice and reach 30 days ahead; 2 waiting requests per phone, 3 per portal patient and 100 a day per clinic; fees are not shown publicly; a repeat booking sends one confirmation; reminders go out once a day at about 6 PM in Pakistan, and are skipped if the patient was emailed in the last 20 hours; only clinical staff read intake answers.

## Phase 7 status

Started at the owner's request before the MVP gate, **which is still open**: no security review, end-to-end tests or restore test has been done. Tested in PGlite and with component tests, and the main screens were used in a browser against the real migrations in PGlite, with made-up data. **None of it has run against real Supabase.**

| Item | State |
|---|---|
| Note template editor, a starter for 12 specialties | Built. **The starters were not written or reviewed by a doctor**, and the app says so. A clinic must save its own copy before using one |
| Procedures done during a visit | Built, as part of the signed note |
| Reports: money, visits and services, unpaid invoices, diagnoses and procedures | Built. Print or save as PDF from the browser. No spreadsheet export |
| Plans | Built. A platform administrator enters names, prices and limits. **None exist until then, only the trial** |
| Subscription payments | Recorded by hand. **Clinics cannot pay inside MediDesk** |
| Limits on staff and doctors | Built, enforced by the database. Two people joining at once are held apart by a lock; PGlite uses one connection, so this **still needs a test on real PostgreSQL** |
| Support requests | Built, answered inside MediDesk. **Nobody is emailed**, so administrators must look at the Support page |
| Support access | Built. Settings, staff names and emails, and counts. Never patients |
| Separate platform pages for users, usage, audit logs and settings | Not built. Staff and usage appear only in an approved support view |

Decided by the owner: plans are entered by hand (Q16); a full plan blocks adding people and nothing else; support never sees patient data; starters plus an editor. Rules chosen while building, to be confirmed: only staff and doctors are limited, never patients; open invitations hold a place; a downgrade keeps everyone already there; changing a plan's limits applies at once to every clinic on it; cancelling a payment does not change the end date; access is asked for 1, 4, 24 or 72 hours and a request lapses after 7 days; 10 support requests a day per clinic; a doctor's next visit starts with the template used last; changing the template clears its answers.

## Phase 8 status

Built, but **the phase is not complete and the MVP gate is still open**: both need steps outside the code. The full list is in [PRODUCTION_AUDIT.md](PRODUCTION_AUDIT.md).

| Item | State |
|---|---|
| Data export | Built. Owner only, 16 spreadsheets, works while the clinic is read-only |
| End-to-end tests of the main journeys | Built, one run per role, also in CI |
| Security review | Done by the developer. **External test not done** |
| Accessibility | Automatic checks and keyboard tests. **No test by a person using a screen reader** |
| Load | Measured on one computer. **Not on real Supabase and Vercel** |
| Monitoring | Health page and searchable error lines. The owner sets up the uptime service |
| Runbooks and restore check | Written. **No restore has been done** |
| Simultaneous actions on real PostgreSQL | Script ready, waiting for a test project |

Decided by the owner: only the owner exports, and gets everything; spreadsheet files; a health page plus Vercel logs; the owner will create the test project. Rules chosen while building, to be confirmed: a password is asked again; 5 exports an hour, each open for 10 minutes; drafts are left out; uploaded files are listed, not included.

## 1. State at planning time (2026-12-26)

| Item | Finding |
|---|---|
| Application code, `package.json`, migrations, tests | None |
| Files present | Two diagrams: system context and entity relationships |
| Git | Not a repository |
| MediDesk `CLAUDE.md` | **Not in the repository.** The specs exist only in chat |
| Inherited `D:\Projects\CLAUDE.md` | Describes PeptoLogics, a different product |
| Inherited `D:\Projects\.mcp.json` | Points to an existing Supabase project whose owner is not identified |
| Node and npm | 26.14 and 11.21 |
| Docker, Supabase CLI, psql | Not found on the path. WSL is present |

All functionality is therefore missing, and there is nothing to preserve or migrate.

## 2. Decisions needed

Each has a default that applies if you approve the plan without changing it.

### Before Phase 1

| # | Question | Default |
|---|---|---|
| Q1 | Can clinics sign themselves up, or does a platform admin create them? | Self-signup with a trial |
| Q2 | What happens when a subscription lapses? | Clinic becomes read-only; records can still be viewed and exported |
| Q3 | Which Supabase project and region? | A **new** project used only by MediDesk; region chosen after R3 |
| Q4 | Save the two specs as one MediDesk `CLAUDE.md`? | Yes, merged using the precedence in ARCHITECTURE.md |

### Before Phase 3

| # | Question | Default |
|---|---|---|
| Q5 | How do walk-ins work? Many clinics issue tokens rather than times | A walk-in gets a queue token and needs no appointment slot |
| Q6 | Can staff deliberately overbook? | No. The spec forbids overlaps; use the queue |
| Q7 | Do bookings start as pending or confirmed? | Staff bookings confirmed, online bookings pending |

### Before Phase 4

| # | Question | Default |
|---|---|---|
| Q8 | Can every doctor in a clinic read every patient's notes? | Yes, with access logged |
| Q9 | Can a non-doctor owner read clinical notes? | Yes, revocable |
| Q10 | Where does the medicine catalogue come from? | Free text plus the clinic's own list; no licensed data |
| Q11 | What must a prescription show, and what counts as a signature? | Doctor name, registration number, signature image; confirm legally |

### Before Phases 5 to 7

| # | Question | Default |
|---|---|---|
| Q12 | Is tax charged on invoices, and at what rate? | **Decided:** no tax for now. The field exists and is always zero |
| Q13 | Who approves refunds? | **Decided:** owner only |
| Q14 | Are JazzCash and Easypaisa recorded by hand or integrated? | **Decided:** recorded by hand |
| Q15 | How do patients prove identity when linking to the portal? | **Decided:** staff send a one-time link, and the patient then gives their birth date or phone |
| Q16 | What are the plans, prices and limits? | **Decided:** a platform administrator enters them. None are assumed |
| Q17 | What are the workflows for labs and referrals? | Deferred until specified |

## 3. Missing or incomplete requirements

Beyond the questions above, the specs do not define:

- **Children and dependants:** guardians, and one login managing several patients.
- **Shared phone numbers:** families often share one, so a phone cannot identify a patient.
- **Unknown birth dates:** the schema needs an estimated flag.
- **Auth routes and staff invitations:** required, but with no routes or tables.
- **Doctor credentials:** nothing stored for printing on prescriptions.
- **Patient's current medication and medical history:** listed as features, with no tables.
- **Allergy safety:** should prescribing warn about a recorded allergy? A simple name match is feasible; true interaction checking needs licensed data. A name match must never be presented as complete.
- **Data import:** how clinics bring existing patients from paper or Excel.
- **Connectivity:** expected behaviour when the internet drops mid-consultation. The plan includes draft autosave, not offline use.
- **Rooms and equipment:** mentioned under availability, with no model. Deferred.
- **Retention, export and deletion:** no periods given.
- **Service targets:** no uptime, recovery time or acceptable data loss stated.
- **Urdu:** whether patients need Urdu prescriptions before the interface is translated.

DATABASE.md section 2 lists the 20 schema gaps and how each is closed.

## 4. Phase dependencies

The spec's phase order has five problems. Phase numbers stay the same, but some work moves:

| Problem | Change |
|---|---|
| Booking (3) needs services, which are in Phase 5 | Services and fees move to Phase 3 |
| Walk-ins (3) need the queue, which is in Phase 6 | Queue moves to Phase 3 |
| Subscription checks arrive in Phase 7, after every feature exists | Subscription tables and a central entitlement check start in Phase 1; plan management stays in 7 |
| Consultations (4) must store a template version, but templates arrive in 7 | Template storage and one built-in SOAP template in Phase 4; the editor stays in 7 |
| Audit logging is only named under security | Starts in Phase 1 |

```mermaid
flowchart LR
  P0[0 Planning] --> P1[1 Auth and tenants]
  P1 --> P2[2 Patients]
  P2 --> P3[3 Services, booking, queue]
  P3 --> P4[4 Consultations, prescriptions]
  P3 --> P5[5 Billing]
  P4 --> G{MVP gate}
  P5 --> G
  G --> P6[6 Notifications, portal]
  G --> P7[7 Templates, reports, plans]
  P6 --> P8[8 Launch hardening]
  P7 --> P8
```

Phases 4 and 5 do not depend on each other, but should still be done in sequence.

**MVP gate.** All 16 acceptance criteria can be met after Phase 5, provided the security review and restore test are run at that point rather than waiting for Phase 8. This allows a supervised pilot before the portal is built. The pilot should use no real patient data until R1 to R3 are closed.

## 5. Phases

Every phase ends with lint, type check, unit tests, database tests and build passing, and with documentation updated.

### Phase 1: Foundation, authentication and tenants

*Depends on: Q1 to Q4, a Supabase project, a working database test environment.*

1. Scaffold Next.js, strict TypeScript, lint, formatting, test tools and CI.
2. Design tokens, app shell and shared states (loading, empty, error, confirmation).
3. Migrations: profiles, clinics, members, roles, permissions, invitations, doctor profiles, locations, specialties, subscriptions, audit, counters, rate limits.
4. RLS helpers and policies, with the two-clinic test suite.
5. Login, registration, password reset, session handling, optional MFA.
6. Onboarding, clinic switcher, staff invitations, role management.
7. Minimal platform admin: list, suspend and reactivate clinics.

*Done when:* a clinic can register, invite a receptionist and a doctor, and one user can switch between two clinics; database tests prove isolation. Covers criteria 1 to 4 and begins 12.

### Phase 2: Patients

*Depends on: Phase 1.*

1. Registration with patient number, phone normalisation and duplicate warning.
2. Search by number, name and phone, with server-side paging.
3. Profile, contacts, identifiers, history, allergies and medications.
4. Private documents with signed links and access logging.
5. Archive and restore.

*Done when:* reception can register and find patients but cannot open medical history. Covers 5 and 13.

### Phase 3: Services, availability, booking and queue

*Depends on: Phase 2, Q5 to Q7. The FullCalendar 7 spike led to decision D13.*

1. Services, fees and doctor assignment.
2. Weekly hours, breaks, leave and holidays.
3. Slot calculation, tested across midnight and timezones.
4. Booking functions, exclusion constraint and history.
5. Day, week, month and list views; reschedule, cancel, check in, no-show.
6. Queue with tokens; waiting room screen.
7. Recurring appointments last, reporting each conflict individually.

*Done when:* a concurrent booking test yields exactly one success, repeatedly. Covers 6 and 7.

### Phase 4: Consultations and prescriptions

*Depends on: Phase 3, Q8 to Q11, and the read-logging decision in ARCHITECTURE.md section 11.*

1. Consultation workspace with patient context and draft autosave.
2. SOAP notes, vitals and diagnoses.
3. Signing, freezing and amendments.
4. Prescription builder, saved sets, signing, voiding.
5. Printable prescription and PDF, after a rendering spike that includes Urdu.
6. Patient timeline.

*Done when:* a signed note cannot be changed by any application route or direct API call. Covers 8 and 9.

### Phase 5: Billing

*Depends on: Phase 3, Q12 to Q14. Phase 4 is needed only to link invoices to consultations.*

1. Invoice drafting from a visit, discounts, issue and void.
2. Full and partial payments, one payment across several invoices.
3. Receipts, refunds and outstanding balances.
4. Daily collection report and the main dashboard.

*Done when:* balances reconcile with the journal under concurrent payment tests. Covers 10 and 11.

### MVP gate

Security review, end-to-end tests of the main journeys, backup **restored into a separate project**, production build. Completes 12, 14, 15 and 16.

### Phase 6: Notifications and patient portal

*Depends on: MVP gate, Q15, a verified email domain.*

Job runner, email reminders, preferences, public clinic pages, online booking, portal access, intake forms, released records.

### Phase 7: Specialties, reports and subscriptions

*Depends on: MVP gate, Q16.*

Template editor, specialty library, procedures, full reports, plan management, usage limits, support requests and support access.

### Phase 8: Launch hardening

*Depends on: Phases 6 and 7.*

External security test, load test, accessibility audit, data export, monitoring, incident and recovery runbooks, `PRODUCTION_AUDIT.md`.

### Not planned

AI assistance, telemedicine, WhatsApp and SMS, FHIR server, full multi-branch features, labs and referrals.

## 6. Risks

| # | Risk | Impact | Response |
|---|---|---|---|
| R1 | Data leaks between clinics | Critical | Four isolation layers; automated two-clinic tests on every table |
| R2 | MediDesk migrations run against another product's database through the inherited configuration | Critical | Dedicated project and a MediDesk-specific `.mcp.json`; confirm the project before any migration |
| R3 | Health data law, medical records rules and hosting location are unverified | High | Pakistani legal advice before real patient data. Confirm available Supabase regions and whether hosting abroad is acceptable |
| R4 | No local Supabase, because Docker is missing | Medium: RLS is now tested in PGlite, but Auth, PostgREST and concurrency are not | Install Docker, or use a separate Supabase development project. Never test on production |
| R5 | Inherited PeptoLogics instructions cause wrong decisions | Medium | Add a MediDesk `CLAUDE.md` that states precedence |
| R6 | Scope: about 70 tables and four surfaces | High | MVP gate after Phase 5; finish each phase before the next |
| R7 | Double booking or incorrect balances under load | High | Database constraints, row locks, concurrency tests |
| R8 | A prescribing error is blamed on the software | High | Doctor signs everything; allergy warnings state their limits; no AI authorisation |
| R9 | FullCalendar 7 is new, and its doctor-column view is separately licensed | Closed | Own calendar pages (D13) |
| R10 | PDF output handles Urdu script badly | Closed | Browser printing (D16) |
| R11 | TypeScript and ESLint are held a major version back | Low | Revisit when `typescript-eslint` and the Next config widen support |
| R12 | Shared reception computers left signed in | Medium | Idle timeout, quick sign-out, session list |
| R13 | Local payment gateways have unknown commercial terms | Medium | Manual recording first; verify before integrating |
| R14 | RLS slows large queries | Medium | Indexes from the start; test with realistic volumes in Phase 2 |

## 7. External dependencies

| Needed | For | Who |
|---|---|---|
| Supabase project (development and production) | Phase 1 | You |
| Docker Desktop, or a remote development database | Phase 1 tests | You |
| GitHub repository | CI and pull requests | You |
| Vercel account on a plan that permits commercial use | First deployment | You |
| Domain and email provider | Reliable auth email in Phase 1; reminders in Phase 6 | You |
| Supabase plan with suitable backups | MVP gate | You |
| Legal advice | Before real patient data | You |
| A practising doctor and a receptionist to review workflows | Phases 3 and 4 | You |
| Plan prices and limits | Phase 7 | You |

Prices and plan limits for these services were not checked and should be confirmed before purchase.

## 8. Test strategy

| Layer | Tool | Focus |
|---|---|---|
| Unit | Vitest | Money, slots, permissions, status changes, schemas |
| Database | Supabase database tests (pgTAP) | RLS, constraints, functions, immutability |
| Concurrency | Vitest with parallel connections | Booking and payments |
| Component | React Testing Library | Forms and error states |
| End to end | Playwright | Register, book, consult, sign, bill; one run per role |

Test groups run in parallel where they share no state; database suites use separate test clinics.

## 9. Acceptance criteria coverage

| Criterion | Phase | Criterion | Phase |
|---|---|---|---|
| 1 Clinic registration | 1 | 9 Prescriptions authorised | 4 |
| 2 Multiple clinics per user | 1 | 10 Invoices, partial payments | 5 |
| 3 Tenant isolation | 1, then every phase | 11 Accurate balances | 5 |
| 4 Distinct permissions | 1 | 12 Audit events | 1, then every phase |
| 5 Register and search patients | 2 | 13 Private documents | 2 |
| 6 Book and reschedule | 3 | 14 Critical tests | every phase |
| 7 No overlaps | 3 | 15 Backup and restore tested | MVP gate |
| 8 Notes saved and signed | 4 | 16 Production build | every phase |

## 10. Next step

Work through section 1 of [PRODUCTION_AUDIT.md](PRODUCTION_AUDIT.md), starting with a separate Supabase test project.
