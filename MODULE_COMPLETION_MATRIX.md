# Module completion

A module is complete only when the schema, API, rules, and screens for that module are in place and tests cover the rules. A screen by itself is not completion.

| Module | Schema | API | Screens | Tests | State |
| --- | --- | --- | --- | --- | --- |
| A Foundation | yes | yes | yes | API and a browser pass | Landed |
| J kernel | yes | yes | yes | API and a browser pass of the ledger and policies | Landed for manual journals only |
| B Masters | yes | yes | yes | API | Landed |
| C CRM / sales | yes | yes | yes | API | Landed. Documents stay draft and do not post |
| D Purchase | yes | yes | yes | API | Landed. One product per order. Bills and expenses stay draft |
| E Inventory | yes | yes | yes | API | Landed. Quantity only. No rupee column |
| F Quality | yes | yes | yes | API | Landed. Inward and pre-export stay separate |
| G Export | yes | yes | yes | API | Landed. GST choice is a name. Special exporter does not post |
| H Documents | yes | yes | yes | API | Landed. Checklist freezes. Gujarati font embedded |
| I Logistics | yes | yes | yes | API | Landed. Posting stays blocked and does not double-write |
| J posting map | yes | yes | yes | API | Disabled on purpose. Intents stay unposted |
| K Reports | read-only | yes | yes | API and a browser open of `/reports` | Landed. Profit stays pending. Stock has no rupees |
| L Channels | — | — | — | — | Out of scope |

Empty registration values do not block reading the company. That rule is tested. An inquiry can be saved without a destination, and destination rules are not evaluated in that case.

The 11 December 2026 QA pass ran the API suite, a second-company isolation file, and a browser pass of language, theme, width, and the module pages. Company filters were added where that pass showed another company's row could be read or attached. Posting of unapproved policies was not turned on.
