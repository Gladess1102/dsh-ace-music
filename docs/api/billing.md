# Billing and credits

> Understand API balances, charges, and failed-task refunds.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

**One account, two balances.**

|  | ACE Music subscription | ACE Music API |
| --- | --- | --- |
| Account | Your ACE Music account | The same ACE Music account |
| Balance | Subscription credits | **API balance** (USD), topped up separately |
| Unit | Credits | **Per feature**: generation, transcription, song description, upload (see [Features and prices](https://acemusic.ai/api-docs/features/)) |
| Transfer | Subscription credits **cannot** be spent on API calls, and the API balance cannot be turned into subscription credits |  |

Four billable items; unit prices are as shown in the console:

| Billable item | Billed per |
| --- | --- |
| Generation (`song_generate`) | Song; the unit price depends on the model |
| Transcription (`score_transcribe`) | Request (one file) |
| Song description (`song_describe`) | Request (one file) |
| Upload (`upload`) | Request (one file) |

- The `price_usd` returned at submission is **held** from your API balance, and **only charged on success**; `failed` tasks are refunded in full.
- **What a task cost**: check `price_usd` in the task — while queued or running it's the amount held; on `succeeded` it's the amount actually charged; on `failed` it's `"0.00"`.
- Each generation request makes exactly 1 song and is priced per song; submit one request per song you need.
- An upload completes on the spot: it's charged only once stored (the returned `price_usd` is its price); rejected uploads and storage errors are not charged.
- With an insufficient balance the submission is rejected (`402`, with this task's price and your available balance); it is not queued.

Contact: api@acemusic.ai
