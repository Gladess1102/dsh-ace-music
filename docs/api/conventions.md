# API conventions and idempotency

> Use authentication, task states, and idempotency keys correctly.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

| Item | Details |
| --- | --- |
| Address | `https://api.acemusic.ai` |
| Auth | Header `Authorization: Bearer <YOUR_API_KEY>` |
| Request body | `Content-Type: application/json` (except file uploads) |
| Time | Unix timestamps (seconds) |
| Async | Submission returns a `task_id`; fetch the result with `GET /v1/tasks/{task_id}` |
| Downloads | Download links in results are valid for 7 days and **need no API key** (sending one does no harm); see [Downloads and file retention](https://acemusic.ai/api-docs/downloads/) |
| Text | `error.message` and `warnings` are human-readable notes in English; in code, branch on `status`, `error.type`, `error.retryable` and `error.code` |
| Docs | `GET /v1/guide`: this document as Markdown, no auth (`https://api.acemusic.ai/v1/guide?lang=en`; Chinese without `?lang=en`) |

**Task status**

| `status` | Meaning | Next step |
| --- | --- | --- |
| `queued` | Waiting in the queue | Keep polling |
| `running` | Generating | Keep polling |
| `succeeded` | Done | Read `result`; charged |
| `failed` | Failed | See `error`; not charged. If `error.retryable` is `true` you can submit it again (see [Retrying](https://acemusic.ai/api-docs/errors/)) |

**Idempotency (strongly recommended)**: send a header `Idempotency-Key: <your own unique id>` (1–255 printable ASCII characters, such as a UUID) when submitting. Idempotency keys are scoped to your account (all API keys of the account share them); one idempotency key creates at most one task within **24 hours** (uploads ignore this header): after a timeout, a `429`, a `409` or a `5xx`, retry with **the same key and the same body** — there's no duplicate generation and no double charge, and you get the original task back.

| Situation | Response | What to do |
| --- | --- | --- |
| The first request already created the task; you retry | `202` — the original response (same `task_id`) | Poll that `task_id` as usual |
| The first request is still being processed (or its outcome isn't settled yet) | `409` (`conflict`, with `retry_after_sec`) | Wait, then retry with the same key and body. **Don't switch keys** — a new key creates another task |
| The same key with a different body | `422` (`invalid_request`) | Use a different key for each distinct request |
| The first request was rejected and no task was created (`400`, `402`, `403`, `429`, `503` and the like) | The key is not used up | Once resolved (fix the parameters, top up, wait for a free slot, …), you can keep using the key |

⚠️ `Idempotency-Key` is a **request header**. Putting it in the body (`idempotency_key` or similar) is rejected with `400`. One `Idempotency-Key`, one task: to submit again after a task `failed`, use a **new** `Idempotency-Key` — the old one just gives you the failed task back.

```text
// ✘ Wrong: the idempotency key is in the body → 400
{
  "capability": "song_generate",
  "idempotency_key": "order-20261119-0001",
  "params": { "model": "acemusic1.0", "caption": "Warm acoustic pop ballad" }
}
```

## Monetary values

Response fields `price_usd` and `available_usd` are USD decimal strings with 2–6 decimal places, such as `"0.12"`. A failed task returns `"0.00"`. Use decimal arithmetic for calculations; do not concatenate these values as strings.

Contact: api@acemusic.ai
