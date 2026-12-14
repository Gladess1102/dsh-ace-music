# Tasks and results

> Poll tasks and handle success or failure.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

```http
GET /v1/tasks/{task_id}
```

You can only query your own account's tasks. Queries are free; polling about every 5 seconds is recommended.

**Response fields**

| Field | Description |
| --- | --- |
| `task_id` | Task id |
| `capability` | Exactly the `capability` you submitted (`song_generate`, `score_transcribe` or `song_describe`) |
| `status` | `queued` / `running` / `succeeded` / `failed` (see [API conventions and idempotency](https://acemusic.ai/api-docs/conventions/)) |
| `created_at` | Submission time (Unix seconds) |
| `price_usd` | USD decimal string (2–6 decimal places). While queued or running: the amount held for this task; `succeeded`: the amount actually charged; `failed`: `"0.00"` |
| `result` | The result on `succeeded` (shapes in [Generate a song](https://acemusic.ai/api-docs/song-generation/), [Transcribe music to a score](https://acemusic.ai/api-docs/score-transcription/), [Describe a song and extract lyrics](https://acemusic.ai/api-docs/song-description/)); `null` otherwise |
| `error` | The error on `failed` (shape in [Errors](https://acemusic.ai/api-docs/errors/)); `null` otherwise |

While it's still running:

Amounts in the response examples below are illustrative. Use the returned `price_usd` for each task; see [API pricing](https://acemusic.ai/api-docs/pricing/) for current rates.

```json
{
  "task_id": "t_8f2c1a7e9b3d4c5f8a6e2b1d0c9f7e3a",
  "capability": "song_generate",
  "status": "running",
  "created_at": 1795080000,
  "price_usd": "0.12",
  "result": null,
  "error": null
}
```

On failure:

```json
{
  "task_id": "t_8f2c1a7e9b3d4c5f8a6e2b1d0c9f7e3a",
  "capability": "song_generate",
  "status": "failed",
  "created_at": 1795080000,
  "price_usd": "0.00",
  "result": null,
  "error": { "type": "upstream_error", "message": "Processing failed; not charged, you can resubmit as is", "retryable": true }
}
```

## Recover a task ID

Use [GET /v1/tasks](https://acemusic.ai/api-docs/list-tasks/) to list your account’s recent tasks, newest first. Each item contains its ID, capability, status and creation time; use GET /v1/tasks/{task_id} for the result. The list is free and includes tasks that are still queryable, up to seven days after completion. Follow `next_cursor` until it is `null`, even when a page has fewer items than the requested limit.

Contact: api@acemusic.ai
