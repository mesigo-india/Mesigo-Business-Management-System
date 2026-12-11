# Technical decisions

## Baseline

`mesigo-master-plan(2).md` is not in the project store and not in `/workspace`. The file used is `/cursor/stores/bc-25b65e7e-8863-4416-b547-72a0c1cd7b11/docs/mesigo-master-plan.md`. Architecture is Option A: one NestJS process, one React app, one MESIGO Postgres. No microservices. No Redis. No n8n posting.

## Where the code sits

`/home/ubuntu/mesigo-erp` on this development machine. `/opt/mesigo-erp` is the future VPS path and was not created. The Abson git checkout at `/workspace` is untouched.

## Database

PostgreSQL 16 on this machine only, listening on localhost. Application role `mesigo` is not a superuser and cannot create databases. Database names must match `mesigo` or `mesigo_` plus lowercase letters and digits. `n8n` and `abson` are refused. Shadow database `mesigo_shadow` exists so Prisma can migrate without `CREATEDB`. Test database is `mesigo_test`.

`backend/src/main.ts` and `backend/src/seed.ts` load `backend/.env` with override, so a shell left pointing at `mesigo_test` cannot start the dev API against the test database. Tests set their own env before importing the app and do not import `main.ts`.

## Session and secrets

Session cookie `mesigo_session`, httpOnly, SameSite=Lax, eight hours. `Secure` is false only when `MESIGO_COOKIE_SECURE=false` for local HTTP. Production boot refuses a weak data key and refuses an insecure cookie. Passwords are scrypt. Registration values are AES-256-GCM. The API returns a mask. Request bodies are not logged. pino redacts password, value, and cookie fields.

Mutating requests that send an Origin must match `WEB_ORIGIN`. A request with no Origin is accepted so tests and local scripts work.

## Accounting kernel

Only a balanced, single-currency, MANUAL journal can post. Posted journals and their lines are immutable in the API and by database trigger. Reversal inserts a new posted journal and does not change the original. Idempotency keys stop a double post or a double reversal.

There is no `taxRate` column. The only rate column is `FxCapture.rate`, typed by a person. Saving it does not create a journal. Tax drafts may store `LUT_WITHOUT_IGST`, `IGST_PAYABLE`, or `TDS` and cannot post.

`PostingPolicy.approved` cannot become true (trigger). `Account.code` cannot become non-null (trigger). One fiscal period per company, label UNASSIGNED, dates null, `fyApproved` false. `POST /periods` returns 409. Closing the period is an API lock and is not offered in the UI, because the financial year is not approved and there is no reopen.

Journal numbers are an internal series, `JR-0001`. Legal numbering is still pending.

Trial balance sums posted journal lines. Drafts are excluded. Bank lines are statement facts. Linking one does not post a difference and does not create a second cash balance.

## Roles

Until a real staff list exists, one role per user: admin, trade, or accounts. Trade has no margin, no registration values, and no journal or ledger. Accounts can post journals and cannot read margin or registration values. Margin returns `amount: null` and `POLICY_PENDING`.

## UI

Gujarati is the default. English is the second language. Dates use Asia/Kolkata. Amounts stay numeric in both languages. Accent text on the dark accent uses `#141816`. Status is written in words, not colour alone. Post and reverse each ask for a confirmation. Neither is a single key.

Nest injection uses explicit `@Inject()` because the runtime is tsx and does not emit decorator metadata. Typecheck is `tsc --noEmit`.
