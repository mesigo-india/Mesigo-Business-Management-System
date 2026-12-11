# MESIGO

Independent ERP for MESIGO INDIA PRIVATE LIMITED. This is not ABSON. It does not use ABSON's database, login, or APIs.

`mesigo-master-plan(2).md` was not in the project store or in `/workspace`. The baseline used is `docs/mesigo-master-plan.md` in the project store. Option A: one modular monolith.

## Local run

Copy `.env.example` to `backend/.env`. Set a local database password and a 64-character hex `MESIGO_DATA_KEY` (`openssl rand -hex 32`). Use a database whose name is `mesigo` or `mesigo_` plus lowercase letters and digits. Do not point this at n8n or ABSON.

```bash
npm install
npm run build:shared
# apply database/migrations with the mesigo role, then:
npm run seed -w @mesigo/backend
npm run dev
```

The API listens on `127.0.0.1:4100`. The web app listens on `127.0.0.1:5173`.

Dummy users, development only. The seed refuses to run when `NODE_ENV` is production.

| Email | Password | Role |
| --- | --- | --- |
| admin@mesigo.test | Mesigo-Dev-Admin-1 | admin |
| trade@mesigo.test | Mesigo-Dev-Trade-1 | trade |
| accounts@mesigo.test | Mesigo-Dev-Accounts-1 | accounts |

The default language is Gujarati. English is the second language.

## What is switched off

GST, TDS, foreign-exchange difference, stock valuation, profit, opening balances, financial year, HSN, sale invoices, purchase bills, payments, and logistics costs do not post. A manual journal can post when debit equals credit in one currency. A posted journal is not edited and is not deleted. A reversal is a new journal.

Account codes stay empty. The open period is labelled UNASSIGNED and is not a financial year. There is no button to close it.

## Tests

```bash
npm test
npm run typecheck
```

Playwright end-to-end is not part of this slice. Formal QA waits until modules A through K exist. See `FINAL_QA_REPORT.md`.
