# Security audit

This is a record of the controls that exist on 11 December 2026, 10:06 pm IST. It is not a finished penetration test. Formal QA has not started.

## In place

- Dedicated database name check. The app role is not a superuser. Postgres on this machine listens on localhost.
- Passwords stored as scrypt. The login response sets `mesigo_session` as httpOnly and does not return the token. Verified by the API test and by Chrome (cookie flags HttpOnly, SameSite=Lax, no Secure on local HTTP).
- Production configuration refuses `MESIGO_COOKIE_SECURE=false` and refuses a known weak data key.
- Registration values encrypted with AES-256-GCM. A save of a sentinel returned a mask ending in the last two characters. The full value was not in the JSON. The API test also checks audit rows and the log buffer.
- pino redact list covers password, value, cookie, and authorization. The API test checks the log buffer.
- Permission checks on each route. Trade received 403 on the trial balance in the API test and in Chrome, and the nav did not show Journal, Ledger, or Users.
- Origin must match `WEB_ORIGIN` when the header is present.
- Login failures are limited to 8 per 15 minutes in `LoginThrottle`, keyed by a hash of the email, so the limit survives a restart. The audit line for a failure does not include the email or the password. An administrator can set a new password; the audit line says `password reset` and does not contain the password.
- Posted journals cannot be updated or deleted through the API or by a raw Prisma write (trigger). Verified in the API test. Chrome hid Delete and a second Reversal on an already reversed journal.
- Error responses use `{ error: { code, messageGu, messageEn } }`. Unexpected errors log the error name and return a generic 500.
- Seed refuses production. `.env` is gitignored. `.env.example` has placeholders only.

## Gaps

- The login limit is per API database, not per IP. Several app processes that share this database share the limit.
- Requests without an Origin are accepted.
- No second factor. The plan leaves that unapproved.
- An administrator password reset ends that user's sessions.
- Session rows are not yet swept on a schedule beyond expiry checks at read time.
- PDF uses a standard font. Registration numbers are omitted from the document. A future letterhead must keep that omission until a policy says otherwise.
- This file will be revised when modules that store party and shipment data are added. Those modules do not exist yet.
