# MediDesk: Database Design

Status: **approved 2026-12-27**. Migrations for Phases 1 to 3 are written and tested locally. The project owner applies them to Supabase by hand.
Last updated: 2026-12-27
Related: [ARCHITECTURE.md](ARCHITECTURE.md), [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)

The draft schema supplied with the spec is the starting point. Section 2 lists what must change in it, and section 5 describes every table. SQL here illustrates the design; the migrations will be the source of truth.

## 1. Conventions

- UUID primary keys (`gen_random_uuid()`), `snake_case`, plural table names.
- `created_at` and `updated_at` (`timestamptz`, UTC) on mutable tables. Append-only tables have only `created_at`.
- `clinic_id uuid not null` on every tenant-owned table.
- Status columns are `text` with a `CHECK` list, which is easier to change than an enum.
- Money is `bigint` paisa with a `_minor` suffix. Quantities are `numeric`.
- Calendar dates (birth date, holidays) are `date`. Working hours are local `time`, interpreted in the clinic's timezone.
- Tenant tables use `ON DELETE RESTRICT`. Records are archived, not deleted.
- Every foreign key has a supporting index, normally starting with `clinic_id`.

## 2. Required changes to the draft schema

### Integrity and security

| # | Problem in the draft | Change |
|---|---|---|
| 1 | Single-column foreign keys let clinic A's appointment reference clinic B's patient | Composite keys: `(clinic_id, patient_id)` → `patients(clinic_id, id)` |
| 2 | A diagnosis can name one patient and a consultation belonging to another | Clinical children reference `consultations(clinic_id, patient_id, id)` |
| 3 | `doctor_id` has no stated target | Composite key to `doctor_profiles(clinic_id, user_id)` |
| 4 | `clinic_members.role_id` can point to another clinic's custom role | Trigger: the role is a system role or belongs to the same clinic |
| 5 | Nothing prevents overlapping appointments | Exclusion constraint (section 4) |
| 6 | Freezing a note leaves its vitals, diagnoses and template answers editable | Triggers freeze all of them on signing |
| 7 | Status fields are free text | `CHECK` constraints |

### Missing data

| # | Gap | Change |
|---|---|---|
| 8 | Chief complaint, symptoms, history, examination and follow-up have no columns | Added to `clinical_notes` |
| 9 | `medications` is a drug catalogue, so a patient's *current* medications have nowhere to go | New `patient_medications` |
| 10 | No structured medical history (chronic, surgical, family) | New `patient_medical_history` |
| 11 | No doctor registration number, qualification or signature for prescriptions | New `doctor_profiles` |
| 12 | Invoices are not linked to a visit or doctor, so revenue by doctor is impossible | `invoices.appointment_id`; one doctor per invoice, `invoices.doctor_id` |
| 13 | Status history does not record rescheduling | Old and new times added |
| 14 | Leave requires a doctor, so clinic holidays need one row per doctor | `availability_exceptions.doctor_id` nullable: null means the whole clinic |
| 15 | No invitations, though staff join by invitation | New `clinic_invitations` |
| 16 | No safe numbering for patients, invoices and prescriptions | New `clinic_counters` |
| 17 | Exact birth dates are often unknown | `patients.dob_is_estimated` |
| 18 | Child patients have no guardian | `patient_contacts.is_guardian` |
| 19 | Support requests, time-limited support access and platform settings have no tables | New `support_requests`, `support_messages`, `support_access_grants`. `platform_settings` was not needed |
| 20 | Usage limits have nothing to measure | Counted from `clinic_members` and `doctor_profiles` when needed, so a counter cannot drift |

### Contradictions resolved

- **Emergency contacts** appear both on `patients` and in `patient_contacts`. Only `patient_contacts` is kept.
- **Templates**: the spec lists a `clinical_template_fields` table, while the draft uses `schema jsonb`. The JSON is kept, and the fields table is dropped, because a version must be captured whole.
- **Template ownership**: the diagram links templates to `clinic_specialties`; the draft links them to `medical_specialties`. Composite key `(clinic_id, specialty_id)` → `clinic_specialties` satisfies both.

## 3. Relationships

```mermaid
erDiagram
  clinics ||--o{ clinic_members : employs
  profiles ||--o{ clinic_members : joins
  clinic_members ||--o| doctor_profiles : "practises as"
  roles ||--o{ clinic_members : assigned
  clinics ||--o{ patients : owns
  clinics ||--o{ subscriptions : subscribes
  patients ||--o{ patient_portal_accounts : "linked login"
  patients ||--o{ appointments : books
  doctor_profiles ||--o{ appointments : attends
  services ||--o{ appointments : "booked as"
  appointments ||--o| consultations : "results in"
  appointments ||--o| waiting_queue : "checked in"
  patients ||--o{ consultations : receives
  consultations ||--o{ clinical_notes : contains
  clinical_notes ||--o{ clinical_note_versions : versions
  consultations ||--o{ vitals : records
  consultations ||--o{ diagnoses : records
  consultations ||--o{ clinical_procedures : records
  consultations ||--o{ prescriptions : creates
  prescriptions ||--o{ prescription_items : includes
  patients ||--o{ invoices : receives
  invoices ||--o{ invoice_items : contains
  invoices ||--o{ payment_allocations : "settled by"
  payments ||--o{ payment_allocations : funds
  payments ||--o{ refunds : "refunded by"
  refunds ||--o{ payment_allocations : reverses
```

## 4. Core patterns

### Tenant-safe references

```sql
-- parent
unique (clinic_id, id)
-- child
foreign key (clinic_id, patient_id) references patients (clinic_id, id)
```

When an optional reference such as `location_id` is null, PostgreSQL skips the check, which is the behaviour we want.

### No overlapping appointments

```sql
create extension if not exists btree_gist with schema extensions;

alter table appointments
  add constraint appointments_time_valid check (ends_at > starts_at),
  add constraint appointments_no_doctor_overlap
  exclude using gist (
    clinic_id with =,
    doctor_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  )
  where (status in ('pending', 'confirmed', 'checked_in', 'in_progress'));
```

`[)` allows back-to-back bookings. The rule applies within one clinic. A doctor double-booked across *two* clinics is not blocked, because reporting that conflict would reveal one clinic's schedule to the other.

### Permission helpers

```sql
create function private.has_permission(p_clinic_id uuid, p_key text)
returns boolean language sql stable security definer set search_path = ''
as $$ /* active membership; role permissions + grants - denials */ $$;

create policy patients_select on public.patients
  for select to authenticated
  using ((select private.has_permission(clinic_id, 'patients.read')));
```

Every helper starts from `private.current_user_id()`, which is null while a second sign-in step is owed or once the session has ended.

Helpers live in a `private` schema the API does not expose. Being `security definer`, they also avoid the recursion that occurs when a policy on `clinic_members` queries `clinic_members`. Because the check takes a row's `clinic_id`, it can run per row; if load tests show a cost, policies switch to `clinic_id in (select private.clinics_with_permission('patients.read'))`, which runs once per query.

### Workflow functions

Each is `security definer` with an empty `search_path`, takes the caller from `auth.uid()` (never from a parameter), checks permission first, and is executable only by the roles that need it.

| Function | Atomic work |
|---|---|
| `update_member`, `set_member_permission`, `save_clinic_role` | Access changes with escalation checks and audit |
| `save_doctor_profile`, `set_clinic_specialties` | Blocked when the clinic is read-only; replaced specialties are deactivated, not deleted |
| `platform_set_clinic_status`, `platform_extend_subscription` | Platform actions with a required reason and audit |
| `create_clinic` | Clinic, owner membership, default location, counters, trial subscription |
| `accept_invitation` | Validates token hash and email, creates membership |
| `book_appointment`, `reschedule_appointment`, `change_appointment_status` | Availability, write, history, audit. A trigger on the history fills the outbox |
| `book_appointment_series` | Books each date on its own and returns the ones that failed, with the reason |
| `add_walk_in`, `update_queue_entry` | Token under a lock on the doctor; keeps the queue and its appointment in step |
| `set_doctor_hours`, `add_availability_exception`, `save_service` | Schedule and service changes. Closing hours counts the affected appointments and never cancels them |
| `register_patient`, `finish_document_upload`, `open_document`, `log_medical_history_view` | Numbering; upload completion; access logging |
| `start_consultation`, `cancel_consultation` | Links today's appointment or queue entry and moves it on. Calling it twice opens the same one |
| `save_consultation_draft`, `save_prescription_draft` | Refuse an outdated revision, but accept the same save sent twice. The second also returns allergy warnings |
| `open_consultation`, `list_patient_visits`, `open_prescription` | The only way to read notes and prescriptions. Each records who looked, at most once every 5 minutes |
| `sign_clinical_note`, `amend_clinical_note` | Author check, version snapshot, freeze, audit. Signing completes the visit |
| `create_prescription`, `sign_prescription`, `void_prescription`, `discard_prescription` | Doctor check, registration number required, allergy reason required on a match, number, freeze, audit. Voiding can open a corrected draft |
| `save_prescription_set` | Saves a set under a name that is not in use |
| `save_invoice`, `discard_invoice`, `void_invoice` | Draft, then totals, number, ledger and audit on issue |
| `record_payment` | Locks invoices, payment, allocations, ledger, audit |
| `record_refund` | Limits to refundable amount, negative allocations, ledger, audit |
| `queue_appointment_reminders`, `claim_notifications`, `finish_notification` | Server only. Queue tomorrow's reminders; claim due rows with `SKIP LOCKED` and drop outdated ones; record the result or the next attempt |
| `create_portal_invitation`, `accept_portal_invitation` | One-time link; checks the birth date or phone and locks after 5 wrong answers |
| `set_portal_share`, `list_my_records`, `open_my_consultation`, `open_my_prescription`, `open_my_document` | Share a record; patients read only shared ones, and each opening is logged |
| `request_booking`, `confirm_booking_request`, `decline_booking_request`, `book_my_appointment` | A visitor's request (server only) holds its time until staff decide; a portal booking is a pending appointment |
| `save_intake_form`, `send_intake_form`, `submit_my_intake_form`, `open_intake_response`, `review_intake_response` | New version on each change; answers checked against the questions, then frozen; reading is logged |

### Working time

A doctor is open during: weekly hours, minus clinic holidays, plus extra hours, minus the doctor's own leave. `private.open_hours` returns this as one `tstzmultirange` in the clinic's timezone, so hours on both sides of midnight join up and clock changes are handled. Booking requires that range to contain the whole visit. Free times are the same range minus active appointments, stepped by the length of the service.

### Numbering

`clinic_counters` holds one row per clinic and kind. `UPDATE ... RETURNING` inside the business transaction gives gap-free numbers that are unique within the clinic (for example `INV-000123`), at the cost of briefly serialising that clinic's issuing.

### Invoice balance

```text
balance = total_minor - sum(payment_allocations.amount_minor)
```

Payment allocations are positive, and refund allocations are negative with a `refund_id`. Paid and partly paid are worked out from these when invoices are read, through `list_invoices` and `open_invoice`, which check the permission. There is no overdue state yet.

## 5. Table catalogue

Access key: **R** = read permission required, **F** = written only through functions, **A** = append-only. "Phase" is when the migration is created.

### Platform and access

| Table | Purpose and key rules | Access | Phase |
|---|---|---|---|
| `profiles` | One per auth user. Users read and edit their own; colleagues see name and avatar | own | 1 |
| `platform_admins` | `user_id`, status. Changed only by migration or an existing admin | F | 1 |
| `clinics` | As drafted, plus `is_public`. Unique `slug`, reserved words blocked | member | 1 |
| `clinic_members` | As drafted. Unique `(clinic_id, user_id)`. Status: active, suspended, removed (invitations are separate). Last owner protected | R `staff.manage` | 1 |
| `clinic_invitations` | Email, role, **hashed** token, expiry, accepted time | F | 1 |
| `doctor_profiles` | Unique `(clinic_id, user_id)`; registration number, qualifications, specialty, signature path, public flag | R | 1 |
| `roles`, `permissions`, `role_permissions` | System roles have null `clinic_id` and are read-only to clinics | R | 1 |
| `member_permissions` | Per-member `grant` or `deny` | `staff.manage` | 1 |
| `subscription_plans` | As drafted. `limits` holds only `max_staff` and `max_doctors`; an absent one means no limit. The interval never changes, and the trial cannot be withdrawn | read all, F to write | 1, 7 |
| `subscriptions` | As drafted. Status: trialing, active, past_due, suspended, cancelled. One current per clinic (partial unique index) | F | 1 |
| `subscription_events` | History of subscription changes | A | 1 |
| `subscription_payments` | What a clinic paid, recorded by an administrator. Never deleted; a mistake is cancelled with a reason | F only | 7 |
| `support_requests`, `support_messages` | A clinic's questions and the answers. Messages are append-only | F only | 7 |
| `support_access_grants` | One administrator, clinic, reason, hours (at most 72), the owner who decided, `expires_at`, `ended_at` | F only | 7 |

### Patients

| Table | Purpose and key rules | Access | Phase |
|---|---|---|---|
| `patients` | As drafted, with `phone_e164`, `dob_is_estimated`, and status active, archived or deceased. Unique `(clinic_id, patient_number)`. Phone is **not** unique: families share one | `patients.*` | 2 |
| `patient_contacts` | Name, relationship, phone, emergency and guardian flags. Deactivated, not deleted | `patients.*` | 2 |
| `patient_identifiers` | CNIC, B-Form, passport, other. Unique `(clinic_id, type, value)`. Unique only among active ones. `value` cannot be selected: only `last_four` is readable, and `reveal_patient_identifier` logs each reveal | `patients.*` | 2 |
| `patient_consents` | Type, version, given or withdrawn, method, recorder | A | 2 |
| `patient_medical_history` | Category, description, onset, status. Only the status can change after saving | `consultations.*` | 2 |
| `allergies` | As drafted. Severity checked. Status active, resolved or entered_in_error | `consultations.*` | 2 |
| `patient_medications` | Current and past medication, dose, start, stop | `consultations.*` | 2 |
| `documents` | As drafted, plus category, size, `uploaded_at` (null until the file has arrived) and an archived flag. Sharing is in `portal_shares` | `documents.*` | 2 |
| `patient_portal_accounts` | User, clinic, patient, relationship (self or guardian), status | F | 6 |
| `portal_invitations` | **Hashed** token, expiry, wrong answers, accepted time | F | 6 |
| `portal_shares` | Which notes, prescriptions and documents a patient may see | F | 6 |

Duplicate detection returns candidates by exact phone or identifier and by trigram name similarity (`pg_trgm`). It warns and never merges.

### Clinic operations

| Table | Purpose and key rules | Access | Phase |
|---|---|---|---|
| `clinic_locations` | Name, address, phone, active. Every clinic starts with one | R | 1 |
| `services` | As drafted. Duration 5 to 480 minutes, fee >= 0. Active names are unique per clinic | R for members; `services.manage`, F | 3 |
| `doctor_services` | As drafted. Unique `(clinic_id, doctor_id, service_id)` | R for members; `services.manage`, F | 3 |
| `doctor_availability` | As drafted. Weekday 0 to 6. A break is the gap between two rows. Hours past midnight are two rows. Overlaps are refused | R for members; `availability.manage` or `manage_own`, F | 3 |
| `availability_exceptions` | Leave, holiday or extra hours. Null doctor = whole clinic, only for holidays | R for members; `availability.manage` or `manage_own`, F | 3 |
| `appointments` | As drafted, plus `recurrence_group_id`, `cancelled_reason`, `idempotency_key` | R, F | 3 |
| `appointment_status_history` | Status and time changes, actor, reason | A, F | 3 |
| `waiting_queue` | Patient, optional appointment, doctor, date, token number, urgent flag, status, timestamps. Unique token per clinic, doctor and day; one open entry per patient, doctor and day | `queue.manage`, F | 3 |

### Clinical

| Table | Purpose and key rules | Access | Phase |
|---|---|---|---|
| `medical_specialties` | Platform list. Unique `code` | read all | 1 |
| `clinic_specialties` | Unique `(clinic_id, specialty_id)` | `clinic.settings.manage` | 1 |
| `consultations` | Who was seen, by whom and when. Status: open, completed, cancelled with a reason. At most one per appointment. Names the exact template version. Unique `(clinic_id, patient_id, id)` | read `consultations.read`; F | 4 |
| `clinical_notes` | Chief complaint, subjective, objective, assessment, plan, follow-up. `revision` grows with every save, so an outdated tab is refused. Frozen when signed | F only | 4 |
| `clinical_note_versions` | Full JSON snapshot (note, vitals, diagnoses), version, author, author's name that day, reason. Version 1 is what was signed. Append-only | F only | 4 |
| `vitals` | One row per type, and one fixed unit per type (temperature °F, weight kg, height cm, glucose mg/dL). Blood pressure is two rows. Plausible ranges checked in the app | F only | 4 |
| `diagnoses` | Description, optional code. Status: provisional, confirmed, ruled_out | F only | 4 |
| `medications` | The clinic's own medicine list, used for suggestions. MediDesk supplies no catalogue. Removed by `active` | `prescriptions.read`, `prescriptions.create` | 4 |
| `prescriptions` | Status: draft, signed, voided, discarded. Number and `issued` snapshot (doctor, clinic, patient, allergy warnings and reason) set on signing. `replaces_id`. One draft per consultation | F only | 4 |
| `prescription_items` | Medicine, strength, dose, frequency, duration, quantity, instructions, as free text. No refills: nothing would act on them | F only | 4 |
| `prescription_templates` | Saved sets, shared by the clinic's prescribers. Never hold patient details | `prescriptions.read`, F to create | 4 |
| `clinical_templates` | One row per version: `template_key`, `version`, `schema`, specialty. Unique `(clinic_id, template_key, version)`. Published rows never change, apart from being archived. Starters have no clinic. Answers are in `clinical_notes.answers`, beside the exact row used | `templates.manage`, F to write | 4, 7 |
| `clinical_procedures` | What was done during a visit, with a note. Frozen when the note is signed | F only | 7 |
| `referrals`, `lab_requests`, `lab_results` | Listed in the spec without columns or workflow. **Needs requirements** before design | TBD | later |

### Financial

| Table | Purpose and key rules | Access | Phase |
|---|---|---|---|
| `invoices` | Patient, optional `appointment_id` and `doctor_id`, amounts, reasons, and the clinic and patient as printed. Status: draft, issued, voided, discarded. Numbered on issue, so numbers have no gaps. `total = subtotal - discount + tax`, all >= 0 | functions only, F | 5 |
| `invoice_items` | Description, quantity, price and optional `service_id`. A service is charged at its fee. Frozen on issue | functions only, F | 5 |
| `payments` | As drafted. Amount > 0. Methods: cash, bank_transfer, card, jazzcash, easypaisa, other | A, F | 5 |
| `payment_allocations` | Signed amount: positive without `refund_id`, negative with | A, F | 5 |
| `refunds` | As drafted, plus method and time. Total never exceeds the payment | A, F | 5 |
| `financial_transactions` | Journal of issue, void, payment and refund events, written in the same transaction. A test reconciles it with the source tables | A, F | 5 |

### Communication, security and jobs

| Table | Purpose and key rules | Access | Phase |
|---|---|---|---|
| `booking_requests` | A visitor's name, phone, doctor, service and time. Status: waiting, confirmed, declined | R `appointments.read`, F | 6 |
| `clinics.send_emails`, `patients.wants_emails` | The two switches for emails. Message texts are fixed in the code | F | 6 |
| `notifications` | Outbox: appointment, kind, the time it is about, attempts, next attempt, result. No address or message text | R `appointments.read`, F | 6 |
| `intake_forms`, `intake_form_versions` | Form and its versions, with questions as JSON. Versions are append-only | R `patients.read`, F | 6 |
| `intake_responses` | A form sent to a patient, and the answers. Status: sent, submitted, reviewed, withdrawn | functions only, F | 6 |
| `webhook_events` | Provider, unique event ID, processed time | server only | when needed |
| `audit_logs` | As drafted, plus `request_id`. Metadata lists changed field *names*, not clinical values | A; `audit.read` | 1 |
| `data_access_logs` | Who opened a medical history, ID number, document, consultation, prescription or intake answers, and whether through the portal | A; `audit.read` | 2, 4 |
| `security_events` | Failed logins, denied access, rate limits | A; admin | 1 |
| `rate_limits` | Key hash, window, count | server only | 1 |
| `clinic_counters` | Clinic, kind, next value | F | 1 |
| `clinic_exports` | Who started a full export and when. No file is stored: each spreadsheet is made while it downloads, for 10 minutes after the password check | functions only (server) | 8 |

## 6. Row Level Security

- RLS is enabled in the **same migration** that creates each table. A CI test fails if any `public` table lacks it.
- `anon` has no table access. Public pages call `get_public_clinic(slug)`, `get_public_slots(...)` and `request_booking(...)` through the server, which return only published fields.
- `authenticated` gets only the operations a table needs. No tenant table grants `DELETE`, except draft child rows such as unsigned prescription items.
- **Sealed tables:** `clinical_notes`, `clinical_note_versions`, `vitals`, `diagnoses`, `prescriptions` and `prescription_items` have RLS, no policies and no grants. Nobody can read or write them through the Data API, only through the functions above.
- Policies ask **once per query** which clinics a person may read (`clinic_id in (select private.clinics_with_permission(...))` or `private.my_clinics()`), never `has_permission(clinic_id, ...)` in a SELECT policy, which runs once per row. A test enforces this.
- UPDATE policies have both `USING` and `WITH CHECK`, so a row cannot be moved to another clinic. `clinic_id` is immutable by trigger.
- Patient policies are separate from staff policies and require release where applicable.
- Storage policies read the clinic ID from the object path and apply the same helper.

### Required database tests

For every tenant table, using two clinics and each role:

1. A member of clinic A cannot select, insert, update or delete clinic B's rows.
2. A clinic A row cannot reference a clinic B parent.
3. A receptionist cannot read clinical tables, even through the Data API.
4. A suspended member loses access immediately.
5. A user in both clinics has the correct, separate permissions in each.
6. A platform admin with no grant sees no clinical rows, and an expired grant gives none.
7. Signed notes and prescriptions, and all append-only tables, reject changes.
8. Two simultaneous bookings: exactly one succeeds. Two simultaneous payments: no over-allocation.

## 7. Indexes beyond keys

| Table | Index | Serves |
|---|---|---|
| `patients` | `(clinic_id, phone_e164)`; trigram on `full_name` | Search, duplicates |
| `appointments` | `(clinic_id, starts_at)`, `(clinic_id, doctor_id, starts_at)`, `(clinic_id, patient_id, starts_at desc)` | Calendar, history |
| `consultations` | `(clinic_id, patient_id, started_at desc)`, `(clinic_id, doctor_id, started_at desc)` | Timeline, unsigned notes |
| `invoices` | `(clinic_id, issued_at)`, `(clinic_id, patient_id)` | Reports, balances |
| `payments` | `(clinic_id, received_at)` | Daily collection |
| `notifications` | `(send_after)` where status is pending | Job runner |
| `audit_logs`, `data_access_logs` | `(clinic_id, created_at desc)` | Log viewer |

Reports group by clinic-local day: `received_at at time zone clinics.timezone`.

## 8. Migrations, seed data and retention

- One concern per migration, forward-only in production, with a corrective migration for mistakes.
- Types are generated from the schema, and CI fails if they drift.
- Reference data (permissions, system roles, specialties, plans) ships in migrations. `seed.sql` contains only labelled demo data and never runs in production.
- Retention periods for clinical, financial and audit data are **undecided** and need legal input. Until then nothing is purged.
- Deleting an account anonymises the login. Clinical and financial records stay under the clinic's retention policy.

## 9. FHIR mapping

| FHIR resource | MediDesk source |
|---|---|
| Patient | `patients`, `patient_contacts`, `patient_identifiers` |
| Practitioner | `profiles`, `doctor_profiles` |
| Organization | `clinics` |
| Appointment | `appointments` |
| Encounter | `consultations` |
| Observation | `vitals`, structured template responses |
| Condition | `diagnoses`, `patient_medical_history` |
| AllergyIntolerance | `allergies` |
| Medication | `medications` |
| MedicationRequest | `prescriptions`, `prescription_items` |
| DiagnosticReport | `lab_results` (later) |
| DocumentReference | `documents` |
