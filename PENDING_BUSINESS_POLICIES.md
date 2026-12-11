# Pending business policies

These are not decided in code. The software stores a name where the plan allows it and does not calculate or post an amount.

| Policy | What the software does |
| --- | --- |
| GST rates and export tax | A tax draft can store LUT without IGST, IGST payable, or TDS. No rate column. Posting returns 409 |
| TDS, where it applies | Same as GST. No TDS amount |
| Foreign exchange formula | A person can type a rate, a source name, and a time. No fetch, no difference journal |
| Stock valuation | Stock and the stock report stay quantity only. Valuation is `POLICY_PENDING`. No rupee amount is calculated |
| Profit formula | Reports and the home screen keep profit as `POLICY_PENDING`. No profit amount is returned |
| Opening balances | Opening journals cannot post. A posting intent of this kind stays disabled |
| Financial year | One UNASSIGNED period. Dates stay empty. A new period cannot be created. The UI does not close the period |
| HSN | The column exists and the database rejects a non-null value. HSN journals cannot post |
| Account codes | Codes stay null. The database rejects a non-null code |
| Legal document numbers | Internal prefixes exist (INQ, QT, PI, SO, PO, GR, SH, JR, PB). They are not a legal series |
| Letterhead and registered address | Address can be stored. The English PDF prints legal name, city, state, and country only. Registration numbers are not printed |
| Sale invoice, purchase bill, payment, logistics cost, GST, TDS, FX, valuation, profit, opening, financial year, HSN | A disabled posting intent can be stored. Posting returns 409. The journal id stays null |
| Margin | A quotation can store a margin. It is visible only with `margin.read`. It is not copied into the profit field |
| Second factor for login | Not built. Not treated as mandatory |
| Staff list and extra roles | Three roles only |

No GST percentage, FX formula, profit formula, HSN code, financial-year dates, or opening balance was invented to fill these gaps.
