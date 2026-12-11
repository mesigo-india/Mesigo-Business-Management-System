# Development progress

Baseline file `mesigo-master-plan(2).md` was not found under the project store or `/workspace`. Work follows `/cursor/stores/bc-25b65e7e-8863-4416-b547-72a0c1cd7b11/docs/mesigo-master-plan.md`. Option A. Sequence: A, J kernel, then B through I, then the J posting map kept disabled, then K. L is out of scope.

Code lives at `/home/ubuntu/mesigo-erp`. It is not inside the Abson application tree. Nothing here was deployed to the VPS. ABSON source, databases, env, auth, n8n, Traefik, firewall, SSH, and existing containers were not changed.

Last check: 11 December 2026, 11:07 pm IST. `npm test` — 32 passed (30 backend, 2 frontend). `npm run typecheck` passed. `npm run test:e2e` — 3 passed. The formal QA pass is recorded in `FINAL_QA_REPORT.md`.

## Landed

- Module A, foundation: company, masked registrations, users, three roles, audit, currencies, internal number series, language and theme, httpOnly session, English company profile PDF. An administrator can set another user's password. The login limit is stored in the database.
- Module J kernel: account groups with empty codes, one unassigned period, manual journals, post, reversal, trial balance from posted lines only, human-entered FX notes, bank statement lines, posting policies locked off.
- Module B, masters: one party with many roles, seven products with Fresh Onion and Dehydrated Onion separate, BR Ajmeri and Selam grades, dynamic units, packs, varieties, three warehouse kinds, confirmed payment-term names, Incoterms 2020 with no default, countries, and destination rules that may be empty. Supplier source does not create a tax category. HSN cannot be stored. Deactivate is soft. The sidebar can narrow to 64px. The command palette searches parties, products, and sales order numbers.
- Module C, sales: inquiry, supplier price comparison without a converted rate, quotation margin stored apart from profit, proforma, sales order with a chosen Incoterm and supply path STOCK, PURCHASE, or BOTH. A step cannot be skipped. Nothing is posted to the ledger.
- Module D, purchase: a need, a supplier quote compared on the same product and unit without a converted rate, a stock purchase with no sales order, and a back-to-back purchase that requires one. Several products on one order stay refused. A bill and a separate expense stay drafts and do not post.
- Module E, inventory: a lot can be received from a purchase order or on its own, held at an own warehouse, a third-party warehouse, or the port, reserved, and issued. Quantity cannot go below zero. The stock response has no rupee column.
- Module F, quality: an inward inspection is stored on a lot and a pre-export inspection is stored on a shipment. A later retest is a new row. A certificate is not required. One pass does not pass the other.
- Module G, export: a shipment copies the sales-order Incoterm. The exporter starts as MESIGO and can be changed to a party. Both GST names can be stored. The rate and the amount stay empty, and a foreign buyer does not choose the treatment. Posting a special exporter stays blocked.
- Module H, documents: a shipment with no rules keeps an empty checklist. A later rule does not fill that old list. A new shipment copies the matching rule, and renaming the rule leaves the copy as it was. Add, not-needed, and remove are audited. The English preview and the company profile embed Noto Sans and Noto Sans Gujarati. Registration numbers are not printed.
- Module I, logistics: a job names the forwarder, CHA, and shipping line, a container, freight, and an other cost that must have a name. Tracking is a note, not a checklist line. Posting returns `POLICY_PENDING`, stores one disabled attempt, and does not create a journal.
- Module J posting map: a disabled intent can be recorded for a commercial invoice, a purchase bill, a payment, a logistics cost, GST, TDS, FX, valuation, profit, an opening balance, the financial year, and HSN. Repeating the same key does not add a second row. No journal line is created.
- Module K, reports: profit and loss, the balance sheet, and cash flow read posted journal lines. A reversal changes those figures. Receivables and payables ignore drafts. Order profit stays `POLICY_PENDING` while the quotation margin stays separate and hidden from trade. The stock report is quantity only.
- Playwright is set up at `e2e/` and uses the system Chrome. `npm run test:e2e` is separate from `npm test`.

## Not landed

- Module L. Production deploy. Posting of unapproved policies. The open items are in `PENDING_BUSINESS_POLICIES.md` and `FINAL_QA_REPORT.md`.

## Local data

The development database `mesigo` on this machine has dummy rows from the seed plus a local check: posted `JR-0001`, its reversal `JR-0002`, one sale draft that cannot post, and an account named Check account. These rows are not source code.

## Next

Nothing in this repository is deployed. A production go-live still needs the undecided policies, a MESIGO remote, and a host that is not this VM.
