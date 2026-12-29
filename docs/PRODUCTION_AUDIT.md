# Production audit

Date: 2026-12-29. Covers phases 1 to 8 on the branch `feature/launch-hardening`.

**Verdict: not ready for real patient data.** The code passes its own checks. What is missing are checks that need a real test project, outside people, or a paid plan. Section 1 lists them.

This is the developer's own review. It is not an independent security test, and it does not claim compliance with any law or standard.

## 1. Must happen before real patients

| # | What | Who | Why |
|---|---|---|---|
| 1 | Apply every migration to the live project | Owner | The code expects them |
| 2 | Move the real keys out of `.env.example` into `.env.local`, and never commit them. If they were ever shared, replace them | Owner | The secret key opens every clinic's data |
| 3 | A Supabase plan with backups | Owner | The Free plan has none |
| 4 | A backup restored into a separate project ([RUNBOOKS.md](RUNBOOKS.md#6-restore)) | Owner | **Never done.** An untested backup is a hope |
| 5 | A separate copy of uploaded files | Owner and developer | Database backups do not include them |
| 6 | The checks against a real test project ([RUNBOOKS.md](RUNBOOKS.md#7-checks-that-need-a-separate-test-project)) | Owner, with the prepared scripts | Nothing has been tested against real Supabase Auth, Storage or simultaneous connections |
| 7 | An outside security test | Someone independent | The developer cannot see their own blind spots |
| 8 | Legal advice on health data, retention, hosting outside Pakistan and telling people about a leak | A lawyer | Unverified (risk R3) |
| 9 | A doctor's review of the 12 starter templates, a full visit and a printed prescription | A doctor | They were not written by one |
| 10 | An uptime check on `/api/health` | Owner | Otherwise patients tell you first |

Items 4 and 6 are also what keeps the **MVP gate** open.

## 2. Security review

Done by reading the code and by automatic tests.

| Area | Result |
|---|---|
| Clinic isolation | Every function that takes a clinic was called by a stranger and by another clinic's owner, with real IDs. Nothing changed and nothing leaked |
| Server actions | All 105 checked. Only sign-in, registration, password reset, sign-out and public booking work without a permission, as intended |
| Visitors | Cannot call any database function or read any table directly |
| Dependencies | `npm audit`: 0 known problems on this date |
| **Found and fixed** | A crafted sign-in link such as `/.//other-site.com` could send someone to another website after signing in |
| **Known gap** | Staff allowed to see allergies, medical history and current medicines could read them through the Data API without a log line. The app itself logs every view |

## 3. Main journeys in a browser

`npm run test:e2e` runs the real app in Chrome against the real migrations, with a stand-in for Supabase.

- Each role signs in, including the second step for platform administrators.
- A whole clinic day: register, book, consult, sign, prescribe, invoice, payment, receipt.
- The owner exports the clinic. Others cannot.
- A visitor books online. A patient sees shared records only.
- Every main page, on desktop and phone.

**Result: 29 of 29 passed.** The clinic day also passed 6 times in a row while 40 people were loading pages.

**Not explained:** once, in a run where the whole computer was slow, the prescription page stayed locked for 10 seconds after signing. It did not happen again in more than 20 repeats, and the cause was not found. If a doctor reports it, reload the page to see whether the prescription was signed, and look for the time in the logs.

## 4. Accessibility

An automatic check (axe, WCAG 2.1 A and AA) on every main page, the visit and prescription editors, signing dialogs, invoice, payment and receipt found nothing after the fixes. Keyboard tests cover sign-in, skipping the menu and dialogs.

**Found and fixed:** after closing a confirmation, keyboard users were sent back to the top of the page; "not found" and error pages had no heading; one portal page had no main region.

**Not done:** a person using a screen reader, and every form by keyboard alone. Automatic checks find only part of the problems.

## 5. Speed

| Measured | Result |
|---|---|
| 27 main queries with 100,000 made-up patients, in-process database | All within their limits: 150 ms, or 300 ms for two searches through every invoice |
| Export of 120,000 appointments | 16 seconds |
| 20 people reading pages, on one computer with the stand-in | 0 failures, 95% of pages under 0.15 seconds |

**None of this measures real Supabase and Vercel**, where distance adds time.

## 6. Export, monitoring, recovery

| Item | State |
|---|---|
| Full clinic export | Built: 16 spreadsheets, owner only. Uploaded files are listed, not included. Unsigned drafts are left out |
| Health page and error log lines | Built. Alerts depend on item 10 above |
| Restore check | Written and tested on a healthy and a damaged database. **Never used on a real restore** |
| Runbooks | Written. **Never rehearsed** |
| Simultaneous booking, payment and last staff place | Script written and rehearsed on the stand-in, which handles one request at a time. **This proves the script, not the behaviour** |
