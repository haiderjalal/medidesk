# MediDesk: Project Instructions

Merged from the two product specifications on 2026-12-27. Conflicts were settled in `docs/ARCHITECTURE.md` section 1.

## Precedence

1. This file and `docs/` govern MediDesk.
2. `D:\Projects\CLAUDE.md` describes a **different product (PeptoLogics)**. Only its general engineering standards apply. Ignore its product, branding, colours, database tables and business goals.
3. **Never use the Supabase project configured in `D:\Projects\.mcp.json`.** MediDesk needs its own project. Confirm the project with the user before applying any migration remotely.

Read before working: `docs/IMPLEMENTATION_PLAN.md` (phases, open questions, risks), `docs/ARCHITECTURE.md`, `docs/DATABASE.md`.

## Product

Multi-tenant clinic management SaaS and EMR for independent doctors, specialist practices and small to medium private clinics in Pakistan. All medical specialties. Responsive web app sold by monthly or annual subscription. Default currency PKR, timezone Asia/Karachi, language English (Urdu later).

Goal: the everyday operating system for a private clinic. Simple, fast registration and booking, complete history, secure notes, accurate money, few clicks.

### Surfaces

- **Platform admin** `/platform`: dashboard, clinics, clinics/[id], users, subscriptions, plans, payments, usage, audit-logs, settings
- **Clinic workspace** `/app`: dashboard, appointments (new, [id]), calendar, waiting-room, patients (new, [id], history, documents), consultations/[id], prescriptions/[id], services, specialties, clinical-templates, availability, billing (invoices, payments, refunds), reports, staff, notifications, settings
- **Patient portal** `/portal`: profile, appointments (book, [id]), intake-forms, records, prescriptions, documents
- **Public clinic pages** `/clinics/[clinicSlug]`: doctors, services, book

### Roles

- `PLATFORM_ADMIN`: platform only. No automatic access to clinical records; support access is approved, time-limited and audited.
- `CLINIC_OWNER`: full access to their own clinic. Signing requires a doctor profile.
- `DOCTOR`: clinical access and assigned operations. Signs notes and prescriptions.
- `RECEPTIONIST`: registration, appointments, queue, invoices, payments. No clinical notes or prescriptions unless granted.
- `BILLING_STAFF`: invoices, payments, financial reports.
- `PATIENT`: own released records only.

Authorize by permission key (`patients.read`, `consultations.sign`), not by role name. Permissions are configurable per clinic.

### Approved business decisions

- Clinics can sign themselves up and start with a trial.
- A lapsed subscription makes the clinic read-only. Records stay viewable and exportable.

Other open questions and their defaults are in the plan, section 2. Do not invent business rules; ask.

## Non-negotiable rules

Tenancy and security
- Every clinic-owned row has `clinic_id`. Use composite foreign keys so rows cannot reference another clinic.
- RLS on every table, in the migration that creates it. Policies check permissions, not just membership.
- Every server action and route handler authorizes itself. Layouts, `proxy.ts` and hidden buttons are not security.
- Never trust a `clinic_id` from the client without checking membership.
- The service-role key is server-only and limited to named modules. Never bypass RLS for convenience.
- Medical files live in private buckets, served by short-lived signed URLs.
- Audit important actions; log sensitive data access. Never put patient data in application logs, analytics, notifications or AI providers.
- Do not claim regulatory compliance.

Clinical
- Signed notes and prescriptions are immutable. Corrections are new versions with author, reason and time.
- Records keep the exact template version used. No per-specialty patient tables.
- AI never authorizes or issues a prescription.
- Duplicate patients are flagged, never merged automatically.

Appointments
- No overlapping active appointments for a doctor, enforced by the database. Revalidate availability on the server. Keep status and time history.
- Statuses: pending, confirmed, checked_in, in_progress, completed, cancelled, no_show.

Money
- Integer minor units. Never floating point. Balances are computed from transactions.
- Financial transactions are never deleted. Refunds are separate transactions.

Database
- All schema changes are migrations. UUID keys, UTC timestamps, explicit statuses, archive instead of delete.

Honesty
- Never present a mockup as working, fake an integration, or report success with failing or skipped tests.
- Demo data is clearly labelled and never used in production.

## Stack

Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn/ui, Lucide, Supabase (PostgreSQL, Auth, Storage), Zod, React Hook Form, FullCalendar, TanStack Table, Recharts, date-fns, Vitest, React Testing Library, Playwright, Vercel. Package manager: npm. Version pins and reasons are in `docs/ARCHITECTURE.md` section 3.

Add a dependency only when it is needed.

## Code conventions

- Flow: page → server action → service → repository → Supabase. No business logic in `page.tsx`.
- Features live in `src/features/<feature>/`. Shared code lives in `src/components`, `src/lib`, `src/services`.
- Validate all input with Zod on the server. No `any`. Public functions have explicit return types.
- Provide loading, empty, error and success states. Never use browser `alert()`.
- Components PascalCase, functions camelCase, tables and columns snake_case.

## Design

Clean, spacious, trustworthy medical SaaS. Clinical readability before decoration. Sidebar, top bar, breadcrumbs, search, notifications, user menu.

Primary `#163B65`, Secondary `#2878C7`, Success `#16A085`, Warning `#F0A33A`, Danger `#DC6262`, Background `#F5F7FA`, Surface `#FFFFFF`. Success, warning and danger are fills only; use their darker text tokens for text. Accents for specialties, icons and charts: lavender `#9277E8`, coral `#F07878`, amber `#F0A33A`, teal `#16A085`, electric `#4F9CF9`. Reuse the tokens and components described in `docs/ARCHITECTURE.md` section 12, including the floating medical background. WCAG 2.1 AA. Use logical CSS properties so Urdu right-to-left works later.

## Workflow

For each phase: plan, identify dependencies and database changes, build the smallest complete feature, add authorization and tests, run checks, fix failures, update docs, summarize.

- One phase at a time. Do not start the next until the current one builds and its critical tests pass.
- Do not rewrite working code unnecessarily.
- Commit or push only when the user asks. Never work directly on `main` once it exists.

Before calling work done, run:

```
npm run lint
npm run typecheck
npm test
npm run build
```

`npm test` includes the database isolation tests, which run migrations in an in-process PostgreSQL (PGlite). They do not replace a run against real Supabase before release.
