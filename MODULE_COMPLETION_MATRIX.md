# Module completion

A module is complete only when the schema, API, rules, and screens for that module are in place and tests cover the rules. A screen by itself is not completion.

| Module | Schema | API | Screens | Tests | State |
| --- | --- | --- | --- | --- | --- |
| A Foundation | yes | yes | yes | API and a Chrome pass | Landed, with the gaps in DEVELOPMENT_PROGRESS.md |
| J kernel | yes | yes | yes | API and a Chrome pass of post, reversal, and policies | Landed for manual journals only |
| B Masters | yes | yes | yes | API | Landed |
| C CRM / sales | yes | yes | yes | API | Landed. Documents stay draft and do not post |
| D Purchase | yes | yes | yes | API | Landed. One product per order. Bills and expenses stay draft |
| E Inventory | yes | yes | yes | API | Landed. Quantity only. No rupee column |
| F Quality | yes | yes | yes | API | Landed. Inward and pre-export stay separate |
| G Export | yes | yes | yes | API | Landed. GST choice is a name. Special exporter does not post |
| H Documents | yes | yes | yes | API | Landed. Checklist freezes. Gujarati font embedded |
| I Logistics | yes | yes | yes | API | Landed. Posting stays blocked and does not double-write |
| J posting map | policies and journal kinds exist | every unapproved post returns 409 | policies page, no approve control | API refuses each policy key | Disabled on purpose. Not a finished posting module |
| K Reports | no | no | no | no | Not started. Trial balance is part of the J kernel |
| L Channels | — | — | — | — | Out of scope |

Empty registration values do not block reading the company. That rule is tested. An inquiry document does not exist yet, so the "inquiry continues while registrations are empty" path is not exercised.
