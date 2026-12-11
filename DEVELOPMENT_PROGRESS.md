# Development progress

Baseline file `mesigo-master-plan(2).md` was not found under the project store or `/workspace`. Work follows `/cursor/stores/bc-25b65e7e-8863-4416-b547-72a0c1cd7b11/docs/mesigo-master-plan.md`. Option A. Sequence: A, J kernel, then B through I, then the J posting map kept disabled, then K. L is out of scope.

Code lives at `/home/ubuntu/mesigo-erp`. It is not inside the Abson application tree. Nothing here was deployed to the VPS. ABSON source, databases, env, auth, n8n, Traefik, firewall, SSH, and existing containers were not changed.

Last check: 11 December 2026, 10:31 pm IST. `npm test` — 24 passed (22 backend, 2 frontend). `npm run typecheck` passed.

## Landed

- Module A, foundation: company, masked registrations, users, three roles, audit, currencies, internal number series, language and theme, httpOnly session, English company profile PDF. An administrator can set another user's password. The login limit is stored in the database.
- Module J kernel: account groups with empty codes, one unassigned period, manual journals, post, reversal, trial balance from posted lines only, human-entered FX notes, bank statement lines, posting policies locked off.
- Module B, masters: one party with many roles, seven products with Fresh Onion and Dehydrated Onion separate, BR Ajmeri and Selam grades, dynamic units, packs, varieties, three warehouse kinds, confirmed payment-term names, Incoterms 2020 with no default, countries, and destination rules that may be empty. Supplier source does not create a tax category. HSN cannot be stored. Deactivate is soft. The sidebar can narrow to 64px. The command palette searches parties and products.

## Not landed

- Module C, sales: inquiry, supplier price comparison without a converted rate, quotation margin stored apart from profit, proforma, sales order with a chosen Incoterm and supply path STOCK, PURCHASE, or BOTH. A step cannot be skipped. Nothing is posted to the ledger.
- Module D, purchase: a need, a supplier quote compared on the same product and unit without a converted rate, a stock purchase with no sales order, and a back-to-back purchase that requires one. Several products on one order stay refused. A bill and a separate expense stay drafts and do not post.
- The command palette also finds a sales order number.
- Module E, inventory: a lot can be received from a purchase order or on its own, held at an own warehouse, a third-party warehouse, or the port, reserved, and issued. Quantity cannot go below zero. The stock response has no rupee column.
- Module F, quality: an inward inspection is stored on a lot and a pre-export inspection is stored on a shipment. A later retest is a new row. A certificate is not required. One pass does not pass the other.
- Module G, export: a shipment copies the sales-order Incoterm. The exporter starts as MESIGO and can be changed to a party. Both GST names can be stored. The rate and the amount stay empty, and a foreign buyer does not choose the treatment. Posting a special exporter stays blocked.
- Modules H, I, and K are not started.
- J posting for invoices, bills, payments, logistics, tax, FX difference, valuation, profit, opening balances, and HSN is refused with `POLICY_PENDING`. That refusal is in place. The documents those postings would come from are not built.
- Command palette also still lists pages. It does not search orders yet, because those documents are not built.
- PDF text uses Times-Roman. A Gujarati-capable font is not embedded yet.
- Playwright is not in the repository yet. One Chrome pass on 11 December 2026 covered login, language, a posted journal, reversal, policies, registration masking, account create, and the trade role's ledger refusal.
- Formal QA has not started.

## Local data

The development database `mesigo` on this machine has dummy rows from the seed plus a local check: posted `JR-0001`, its reversal `JR-0002`, one sale draft that cannot post, and an account named Check account. These rows are not source code.

## Next

Module H, documents: configurable rules freeze into a shipment checklist. Later master edits do not change an old checklist. An order can add, remove, or mark a line not needed. The English preview embeds a Gujarati-capable font and does not print registration numbers.
