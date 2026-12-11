# Test results

11 December 2026, 10:06 pm IST. Command: `npm test` from `/home/ubuntu/mesigo-erp`.

| Package | Result |
| --- | --- |
| @mesigo/backend | 26 passed |
| @mesigo/frontend | 2 passed |

`npm run typecheck` passed for shared, backend, and frontend.

## Backend cases

- Refuses database names that are not dedicated to MESIGO.
- Sets an httpOnly session cookie and does not return the token.
- Keeps registration values out of responses, audits, and logs.
- Blocks registration values and margin without permission.
- Works while every registration value is empty.
- Stores language and theme, and adds a currency without a rate.
- Prints an English company profile without registration numbers.
- Posts a balanced manual journal, rejects imbalance, and keeps the original on reversal.
- Keeps unapproved posting disabled and does not invent a rate or a tax column.
- Reads the trial balance from posted journals only.
- Links a bank line without creating a second cash balance.
- Rejects a closed period and redacts logger secrets.
- Keeps a login limit in the database and lets an admin reset a password without writing that password to the audit.

## Masters

- One party can be a buyer and a supplier. A farmer source does not create a tax category. There is no hard delete.
- Fresh Onion and Dehydrated Onion are different products. HSN stays null, including in the database. A new grade can be added. BR Ajmeri and Selam are seeded on cumin and turmeric.
- Three warehouse kinds are accepted. Destination rules may be empty. Incoterms 2020 have no default. Payment-term percentages stay pending. Search finds both onion products.

## Sales

- An inquiry with no destination does not evaluate rules. A supplier price is stored and not converted.
- Quotation margin is visible to admin and hidden from trade. Profit stays `POLICY_PENDING` and is not the margin figure.
- A sales order without a proforma is refused. Stock and both supply paths can be saved. No journal is created.

## Purchase

- Stock and back-to-back purchases both save. Back-to-back requires a sales order. One party can be buyer and supplier. The order stores no tax category.
- A second product on the same order is refused until that policy is approved. The bill and the expense stay drafts. The journal count does not change.
- Search by a sales order number returns that order.

## Inventory

- Receipts land in an own warehouse, a third-party warehouse, and a port warehouse. One receipt follows a purchase order and another stands alone.
- An issue larger than the quantity on hand is refused. A reservation cannot exceed the free quantity.
- The stock payload has no amount, price, or rupee field. Valuation stays `POLICY_PENDING`.

## Quality

- An inward fail and a pre-export pass are two records. A later inward retest does not change the first result.
- An inspection saves with `coaRequired` false and without a certificate file.

## Export

- A shipment for a UAE buyer starts with no GST choice. The Incoterm is copied from the sales order and the exporter is MESIGO.
- Both `LUT_WITHOUT_IGST` and `IGST_PAYABLE` save with a null rate and a null amount.
- Naming a special exporter and posting returns `POLICY_PENDING`. The journal count does not change.

## Documents

- A shipment created before any rule keeps an empty checklist after rules are added.
- A Germany shipment copies the Germany rule and not the UAE rule. Renaming the rule leaves the frozen name.
- Adding a line, marking it not needed, and removing another line are stored. The file is saved by its original name.
- The preview PDF embeds Noto Sans and Noto Sans Gujarati, including the Gujarati specimen મ, and does not contain a sample registration number.

## Logistics

- A job can name a forwarder, a CHA, a shipping line, and a container. An other cost without a name is refused.
- A tracking note does not add a checklist line.
- Posting twice with the same key leaves one disabled attempt, a null journal, and an unchanged journal count.

## Posting map

- Each of the twelve commercial kinds returns `POLICY_PENDING`.
- A repeated key does not create a second intent. Every intent stays `DISABLED` with a null journal. The journal line count does not change.

## Reports

- A posted expense of 100.00 and a cash credit of 100.00 appear on the profit and loss, the balance sheet, and the cash flow. Profit stays `POLICY_PENDING`. A draft receivable and payable do not.
- After reversal the expense and the cash movement are 0.00.
- The stock report shows quantity and no amount, price, or rupee field.
- Order profit stays `POLICY_PENDING`. The quotation margin is visible to admin and hidden from trade.

## Browser smoke

`npm run test:e2e` passed once on 11 December 2026, 10:41 pm IST: a Gujarati login reached the shell. This is not the formal QA pass.

## Frontend cases

- Gujarati and English message maps have the same keys.
- Amounts stay numeric, and a timestamp formats in Asia/Kolkata (11 December 2026 and, after 20:00 UTC, 12 December 2026).

## Chrome, same evening

Not a committed Playwright suite. Headless Chrome against `http://127.0.0.1:5173`.

- Gujarati login title, then English after the language control. Cookie session survived navigation.
- Posted journal JR-0001 showed the immutability sentence, debit 100.50 and credit 100.50, and no delete button.
- Reversal created JR-0002, left JR-0001 posted, and hid a second reversal.
- Policies page listed every policy as No and offered no approve button.
- Registration screen states that the value is masked.
- Creating an account from the form stored Check account with an empty code.
- Trade login: Journal, Ledger, and Users were absent from the nav. Opening `/ledger` showed "You do not have permission for this."

## Not run

Playwright in CI. Tests of modules B through K. A full pass of every foundation form (company save, user create, currency create, sequence edit) in the browser. Those APIs are covered by the backend file where the case exists. Currency create and company read are in the backend tests. User create and sequence edit were not given their own browser pass.
