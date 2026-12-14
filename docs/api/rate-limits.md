# Rate limits

> Handle account-wide concurrency and upload limits.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

The API is rate-limited by **concurrency**: the number of tasks an account has **in flight** (queued + generating) cannot exceed a cap. The caps depend on your account tier — **the console is authoritative**:

|  | In-flight cap |
| --- | --- |
| Generation (`song_generate`, both models combined) | Tiered by the account's largest single top-up: see [API pricing](https://acemusic.ai/api-docs/pricing/) for current top-up tiers and concurrency limits |
| Transcription (`score_transcribe`) | Configured for your account in the Developer console |
| Song description (`song_describe`) | Configured for your account in the Developer console |
| Upload (`upload`, files being uploaded at once) | Configured for your account in the Developer console |

- A task frees its slot once it reaches a final state (`succeeded` / `failed`). All keys of an account share these slots.
- Over the cap you get `429` with `retry_after_sec`: wait that long and submit again. That attempt is **not charged**.
- Poll about every 5 seconds; no need to poll more often. More than 20 failed API key checks from the same source within one minute trigger `429` for the rest of that minute. Wait `retry_after_sec`, then retry with a valid key. Uploads have two more limits: at most 30 uploads per account per minute, and at most 200 active uploads (not expired, not deleted) — when full, delete ones you no longer need (`DELETE /v1/uploads/{upload_id}`) or wait for them to expire. Going over also returns `429` + `retry_after_sec`.
- Task submission may also return `429` (service busy); likewise wait `retry_after_sec` and submit again.

Need more concurrency? Contact api@acemusic.ai.

Contact: api@acemusic.ai
