# Security audit

Reviewed again on 11 December 2026, 11:07 pm IST, during the final QA pass. This is not a penetration test. The executed checks are in `TEST_RESULTS.md` and `FINAL_QA_REPORT.md`.

## In place

- Dedicated database name check. The app role is not a superuser. Postgres on this machine listens on localhost.
- Passwords stored as scrypt. The login response sets `mesigo_session` as httpOnly and does not return the token. Local HTTP uses SameSite=Lax and does not set Secure. Production refuses `MESIGO_COOKIE_SECURE=false` and refuses a known weak data key.
- Registration values encrypted with AES-256-GCM. The API returns a mask. The suite checks that a sentinel is absent from the JSON, the audit, and the log buffer.
- pino redact list covers password, value, cookie, and authorization.
- Permission checks on each route. Trade receives 403 on the trial balance. The browser pass showed `આ કામની પરવાનગી નથી.` on `/ledger`.
- Origin must match `WEB_ORIGIN` when the header is present. A foreign Origin returned 403.
- Login failures are limited to 8 per 15 minutes in `LoginThrottle`, keyed by a hash of the email. The failure audit does not include the email or the password. An administrator password reset is audited as `password reset` and ends that user's sessions.
- Posted journals cannot be updated or deleted through the API or by a raw Prisma write. The QA file posted a balanced journal and the raw update threw.
- Conversations, destination rules, stock warehouses, inquiry and purchase lines, receipts, document-rule products, and the audit list are limited to the caller's company. A second company was inserted in the test database and those calls returned 404 or an empty note list. Failed logins, which have no actor, stay on the audit list without an email.
- Running `seed` again adds permission rows and missing role grants. It does not wipe the company. After that sync the local database had 41 permissions, with 41, 19, and 25 grants on admin, trade, and accounts.
- Error responses use `{ error: { code, messageGu, messageEn } }`. An unknown session returned 401. A file name containing `..` returned 400.
- The English PDF embeds Noto Sans and Noto Sans Gujarati. Registration numbers are not printed.
- Seed refuses production. `.env` is gitignored. `.env.example` has placeholders only.

## Gaps

- The login limit is per API database, not per IP.
- Requests without an Origin are accepted.
- No second factor. The plan leaves that unapproved.
- Session rows are checked at read time. They are not swept on a schedule.
- Idempotency keys on journals, posting intents, and logistics posts are unique for the whole database. A foreign reversal key returns 409 and does not return the other journal. Posting of unapproved kinds stays disabled.
