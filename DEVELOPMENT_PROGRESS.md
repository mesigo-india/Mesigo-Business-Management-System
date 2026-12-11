# Development progress

Baseline file `mesigo-master-plan(2).md` was not found under the project store or `/workspace`. Work follows `/cursor/stores/bc-25b65e7e-8863-4416-b547-72a0c1cd7b11/docs/mesigo-master-plan.md`. Option A. Sequence: A, J kernel, then B through I, then the J posting map kept disabled, then K. L is out of scope.

Code lives at `/home/ubuntu/mesigo-erp`. It is not inside the Abson application tree. Nothing here was deployed to the VPS. ABSON source, databases, env, auth, n8n, Traefik, firewall, SSH, and existing containers were not changed.

Last check: 11 December 2026, 10:06 pm IST. `npm test` — 14 passed (12 backend, 2 frontend). `npm run typecheck` passed.

## Landed

- Module A, foundation: company, masked registrations, users, three roles, audit, currencies, internal number series, language and theme, httpOnly session, English company profile PDF.
- Module J kernel: account groups with empty codes, one unassigned period, manual journals, post, reversal, trial balance from posted lines only, human-entered FX notes, bank statement lines, posting policies locked off.

## Not landed

- Modules B, C, D, E, F, G, H, I, and K are not started.
- J posting for invoices, bills, payments, logistics, tax, FX difference, valuation, profit, opening balances, and HSN is refused with `POLICY_PENDING`. That refusal is in place. The documents those postings would come from are not built.
- Sidebar does not collapse to 64px. Command palette searches pages, not parties or products.
- PDF text uses Times-Roman. Source Serif 4 is not embedded.
- An administrator cannot set another user's password. A user can change their own.
- Login rate limit is in memory in this process only.
- Playwright is not in the repository. One Chrome pass on 11 December 2026 covered login, language, a posted journal, reversal, policies, registration masking, account create, and the trade role's ledger refusal.
- Formal QA has not started.

## Local data

The development database `mesigo` on this machine has dummy rows from the seed plus a local check: posted `JR-0001`, its reversal `JR-0002`, one sale draft that cannot post, and an account named Check account. These rows are not source code.

## Next

Module B, masters: one party with many roles, products including Fresh Onion and Dehydrated Onion as separate items, grades, varieties, units, packs, warehouses (own, third party, port), confirmed payment-term names, Incoterms 2020, countries, and empty destination rules. No tax category inferred from a supplier source. Soft deactivate only.
