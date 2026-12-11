# Final QA

11 December 2026, one pass on `/home/ubuntu/mesigo-erp`. Dummy data only. Nothing was deployed, and no unapproved journal was posted.

Baseline file `mesigo-master-plan(2).md` was not found. This pass follows `/cursor/stores/bc-25b65e7e-8863-4416-b547-72a0c1cd7b11/docs/mesigo-master-plan.md`.

## What was executed

- `npm test` at 10:51 pm IST: 32 passed (30 backend, 2 frontend). `npm run typecheck` passed.
- `npm run test:e2e` at 11:07 pm IST: 3 passed (Gujarati login into the shell, English and Gujarati, light and dark, desktop module pages, a 64px sidebar, a 390px menu, and a trade ledger refusal).
- A second-company API check in `backend/test/qa-cycle.spec.ts`. It failed before the fix and passed after it. The failing statuses are listed below.
- Role grants on the local `mesigo` database, queried before and after `seed`.
- Timed GETs against the local API on dummy data.
- `pg_dump` of local `mesigo` and a restore into `mesigo_qa_restore`, then that database was dropped.

## Defects found, then fixed

These failed in the QA run. The same file passed after the improvement pass.

| Check | Before | Severity |
| --- | --- | --- |
| Another company could read a party's conversation | 200 | High |
| Destination rules listed another company's note | the note was in the list | High |
| A transfer could land in another company's warehouse | 201 | High |
| An issue or reservation named another company's warehouse | 409 for an empty shed, with no ownership refusal | High |
| An inquiry accepted another company's product and unit | 201 | High |
| A purchase need and a supplier quote accepted another company's product | 201 | High |
| A receipt accepted another company's product | 201 | High |
| A document rule accepted another company's product | 201 | High |
| The audit list included the other company's email | the email was in the JSON | High |
| Replaying the other company's reversal key resolved their reversal id | 404 after that lookup | Medium |
| `seed` on an existing company did not put a removed role grant back | the grant stayed missing | High |

The local database had been seeded before later permissions existed. The query showed 25 permission rows, admin 25 grants, trade 4, accounts 17. The shell then showed Foundation and Accounting links only. Masters through Logistics had headings and no links, and `GET /api/v1/parties` returned 403. After the seed sync: 41 permissions, admin 41, trade 19, accounts 25. The same pages then rendered.

## Remaining

### Critical

None.

### High

None left in the code that this pass executed.

### Medium

- The login limit is 8 failures per 15 minutes for an email hash in this database. It is not a per-IP limit. Several processes that share the database share the limit.
- A request with no `Origin` header is still accepted. A request with a foreign `Origin` returned 403 in this pass.

### Low

- Session rows are removed when they are read after expiry. There is no separate sweep.
- Journal, posting-intent, and logistics idempotency keys are unique for the whole database. A repeated reversal key from another company now returns 409 and does not return that journal. A posting-intent key shared by two companies was not given its own case. Posting stays disabled either way.
- An administrator password reset ends that user's sessions. That is the intended effect of the reset.

### Security

The controls in `SECURITY_AUDIT.md` were re-checked by the suite: httpOnly session, scrypt, AES-GCM registrations, a bad origin, a path-shaped upload name, an unauthenticated 401, posted-journal immutability, and company filters on the leaks above. This was not a penetration test. There is no second factor. Registration numbers stay out of the English PDF. The PDF embeds Noto Sans and Noto Sans Gujarati.

### Missing functionality

- Module L (n8n, Gmail, WhatsApp, Telegram, AI) is out of scope and was not built.
- Sale invoices, purchase bills, payments, logistics costs, GST, TDS, FX, valuation, profit, opening balances, the financial year, and HSN do not post. The suite still expects 409 and a null journal.
- Two-factor login is not built.
- The browser pass opened each module page and checked language, theme, width, and one permission error. It did not retype every foundation form. User create and sequence edit were not given their own browser case.

### Performance

On the local dummy database, after the API restart:

| Call | Result | Time |
| --- | --- | --- |
| Login | 201 | 0.076s |
| Journals | 200 | 0.013s |
| Trial balance | 200 | 0.008s |
| Profit and loss, balance sheet, cash flow | 200 | 0.008s, 0.006s, 0.006s |
| Receivables, payables, stock report | 200 | 0.005s, 0.005s, 0.004s |
| Parties, products, inquiries, purchase orders, stock, inspections, shipments, document rules, logistics, posting intents, audit, policies | 200 | 0.003s to 0.006s |

The test database answered `GET /api/v1/products` in 4ms inside the suite. Nothing in this set was slow.

### Backup and restore

`pg_dump --format=custom` of local `mesigo` wrote 145,853 bytes. Restore into `mesigo_qa_restore` (a name the app guard allows) produced 1 company, 3 users, 3 journals, 41 permissions, and 85 role grants. That database was then dropped. Docker Compose was not started. The production VPS was not contacted.

### Business-policy dependencies

These block a production posting go-live. They are not code defects, and this pass did not invent values for them.

- GST rates and whether an export uses LUT without IGST or IGST payable
- Where TDS applies
- The foreign-exchange difference formula
- Stock valuation
- The profit formula (margin is stored separately and is not profit)
- Opening balances
- Financial-year dates, and whether a period may be closed
- HSN codes
- Account codes
- Letterhead and the registered address line
- Partial-payment percentages
- A default Incoterm, if one is wanted
- Several products on one purchase order
- The real staff list and any role beyond admin, trade, and accounts
- Second factor

## Production readiness

The local A–K build can be reviewed. It is not ready to deploy. There is no MESIGO remote, this machine is not the VPS, posting of unapproved policies stays off, and the policies above are still undecided.
