# Test results

Final regression on 11 December 2026. Commands were run from `/home/ubuntu/mesigo-erp`. A result is listed only when that command finished in this pass.

| Command | When (IST) | Result |
| --- | --- | --- |
| `npm test` | 10:51 pm | 32 passed: 30 backend, 2 frontend |
| `npm run typecheck` | 10:51 pm | passed for shared, backend, and frontend |
| `npm run test:e2e` | 11:07 pm | 3 passed |

`npm test` is not the browser suite. `npm run test:e2e` uses system Chrome against `http://127.0.0.1:5173` and the API on `127.0.0.1:4100`.

## Backend files that passed

- `mesigo.spec.ts` (13): database name guard, httpOnly session, registration masking, margin permission, empty registrations, language and theme, currency without a rate, English profile PDF, balanced post and reversal, disabled posting, trial balance from posted lines, bank line without a second cash balance, closed period, log redaction, login limit, admin password reset.
- `masters.spec.ts` (4): one party in two roles, no tax category from a farmer source, no hard delete, separate onion products, HSN stays null, grades, three warehouse kinds, empty destination rules, Incoterms 2020 with no default, search.
- `sales.spec.ts` (1): inquiry without a destination does not evaluate rules, margin is not the profit line, a sales order needs a proforma, no journal.
- `purchase.spec.ts` (1): stock and back-to-back paths, one product per order, draft bill and expense, journal count unchanged.
- `inventory.spec.ts` (1): three locations, no issue below zero, no rupee field.
- `quality.spec.ts` (1): inward and pre-export stay independent, certificate not required.
- `export.spec.ts` (1): GST names with a null rate, no inference from a foreign buyer, special-exporter post stays `POLICY_PENDING`.
- `documents.spec.ts` (1): frozen checklist, Noto Sans and Noto Sans Gujarati embedded, sample registration number absent.
- `logistics.spec.ts` (1): costs and tracking, one disabled post, journal count unchanged.
- `posting-map.spec.ts` (1): twelve commercial kinds stay `POLICY_PENDING` and disabled.
- `reports.spec.ts` (1): posted figures change after reversal, drafts ignored, stock has no rupees, order profit stays `POLICY_PENDING`.
- `qa-cycle.spec.ts` (4): second-company isolation, path upload name, bad origin, missing session, seed restores a role grant, product list in 4ms, posted lines balance, a raw update of a posted journal throws.

## Frontend

- Gujarati and English message maps have the same keys.
- Amounts stay numeric, and a timestamp formats in Asia/Kolkata.

## Browser

- Gujarati login (`ઇમેઇલ`, `ગુપ્ત શબ્દ`, `પ્રવેશ`) reaches the shell. The sign-out control is visible, and the visible sidebar shows MESIGO.
- English shows Parties. Dark sets `--paper` to `#141816`. Light sets it to `#f7f6f3`.
- The desktop sidebar is wider than 200px and, after Narrow, narrower than 80px.
- These pages render a heading: `/parties`, `/products`, `/inquiries`, `/orders`, `/purchase`, `/stock`, `/inspections`, `/shipments`, `/documents`, `/logistics`, `/journals`, `/ledger`, `/policies`, `/posting`, `/reports`.
- Gujarati then shows `પક્ષ`.
- At 390×844 the menu opens and shows `પક્ષ`. Trade opening `/ledger` shows `આ કામની પરવાનગી નથી.`

## Backup

Local `pg_dump` of dummy database `mesigo`: 145,853 bytes. Restore into `mesigo_qa_restore` counted 1 company, 3 users, 3 journals, 41 permissions, 85 role grants. The restore database was dropped.

## Not run

Playwright in CI. A browser pass that retypes every foundation form (user create, sequence edit, currency create). Production deploy, a VPS backup, and posting of an unapproved policy.
