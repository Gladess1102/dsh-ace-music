# Errors and retries

> Handle API errors without duplicate tasks or charges.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

Every error has the same shape:

```json
{ "error": { "type": "invalid_request", "message": "Missing required parameter caption", "retryable": false } }
```

Every error has `type` and `retryable`; some also carry `code` (a finer-grained reason, see the table), `retry_after_sec` (how many seconds to wait before retrying), and — for an insufficient balance — `price_usd` and `available_usd`.

Uploads longer than 480 seconds return `400` and are not charged. Split long audio before uploading.

| HTTP | `type` | Meaning | What to do |
| --- | --- | --- | --- |
| 400 | `invalid_request` | A bad parameter; `message` says which | Fix it and resubmit |
| 401 | `unauthorized` | API key missing, malformed or nonexistent | Check the key |
| 402 | `insufficient_credit` | Balance too low. `error` carries `price_usd` (what this task costs) and `available_usd` (your available balance) | Top up and resubmit |
| 403 | `forbidden` with `code` = `key_disabled` | This key was disabled in the console | Re-enable it in the console |
| 403 | `forbidden` with `code` = `key_revoked` | This key was revoked or deleted | Create a new key in the console and switch to it |
| 403 | `forbidden` with `code` = `model_not_enabled` | This feature isn't enabled (a model, transcription, song description or upload); the console is authoritative | Check and enable it in the ACE Music console |
| 404 | `not_found` | The task / file doesn't exist, isn't yours, or the task ended more than 7 days ago; or the download link was altered or truncated | Check the id and use the link exactly as given in the result; anything older than 7 days can't be retrieved |
| 409 | `conflict` | The first request with this `Idempotency-Key` is still being processed | Wait `retry_after_sec`, then retry with **the same key and the same body** |
| 410 | `gone` | The upload has expired (older than 7 days) or was deleted; or a download link from a result has expired (older than 7 days) (see [Downloads and file retention](https://acemusic.ai/api-docs/downloads/)) | Uploads: upload again. Expired download links can't be recovered — download within 7 days |
| 413 | `invalid_request` | The request body or uploaded file is too large (uploads: 64 MB max) | Convert the audio to mp3 to shrink it, then upload again |
| 422 | `invalid_request` | This `Idempotency-Key` was already used with a different body | Use a different key |
| 429 | `rate_limited` | In-flight cap reached, too many uploads, or the service is busy (see [Rate limits](https://acemusic.ai/api-docs/rate-limits/)) | Wait `retry_after_sec`, then resubmit |
| 500 | `internal_error` | Internal server error | Retry as is a bit later (with the same `Idempotency-Key`) |
| 502 / 504 | `upstream_error` / `upstream_timeout` | Generation service hiccup, or the outcome of this submission couldn't be confirmed | If `retryable` is `true`, resubmit as is (with the same `Idempotency-Key`) |
| 503 | `capability_disabled` | The feature or the billing service is temporarily unavailable; `retryable` is `true`, nothing was submitted and nothing is charged | Retry as is a bit later (with the same `Idempotency-Key`; wait `retry_after_sec` if present) |

Decide whether to retry by `error.retryable` alone, not by the text of `message`. A failed task (`status` is `failed`) carries an `error` of the same shape (`type` is one of the above). `message` is a sentence for humans: problems you can fix yourself (style description plus lyrics too long, a problem on a given line of the score, audio that can't be decoded or is too large…) say how to fix them; everything else gets a fixed wording without the specific cause.

**Retrying**

| What happened | How to retry |
| --- | --- |
| A submission returned an error with `retryable` `true` (`409`, `429`, `5xx`, …) | Wait `retry_after_sec` seconds (if absent, start at 5 seconds and double each time), then resubmit as is with **the same** `Idempotency-Key` and body; if it still fails after a few tries, stop and try again later |
| A submission timed out or the connection dropped, with no response | Same as above: resubmit with the same `Idempotency-Key`. If the first attempt did create the task, you get that task back — no double charge |
| A submission returned an error with `retryable` `false` (`400`, `402`, `403`, `422`, …) | Resubmitting as is won't succeed: fix the parameters per `message`, top up, or enable the feature in the console first |
| A task `failed` with `retryable` `true` | You can submit it again (it's a new task; the failed one wasn't charged). Use a **new** `Idempotency-Key` |
| A task `failed` with `retryable` `false` | Change the parameters or the file, then submit |
| A query or download returned `5xx` | Wait a few seconds and query / download again; the task and files are unaffected |

Here's a submit function with retries you can use as is:

```python
import time, uuid, requests

def submit_task(body, api_key, attempts=5):
    """Submit one task. Retryable errors (including network errors) are resubmitted as is with the same
    Idempotency-Key, so no duplicate task is created and nothing is charged twice."""
    headers = {"Authorization": f"Bearer {api_key}", "Idempotency-Key": str(uuid.uuid4())}
    wait = 5
    for _ in range(attempts):
        try:
            r = requests.post("https://api.acemusic.ai/v1/tasks", headers=headers, json=body, timeout=120)
        except requests.RequestException:
            time.sleep(wait)                      # no response: unknown whether it was created; the same key makes a retry safe
            wait *= 2
            continue
        if r.status_code == 202:
            return r.json()                       # {"task_id": …, "status": "queued", "price_usd": …}
        try:
            err = r.json()["error"]
        except (ValueError, KeyError):
            err = {"retryable": r.status_code >= 500, "message": r.text[:200]}
        if not err.get("retryable"):
            raise RuntimeError(f"HTTP {r.status_code}: {err.get('message')}")   # parameters, balance, permissions: fix first
        time.sleep(err.get("retry_after_sec") or wait)
        wait *= 2
    raise RuntimeError("Still failing after several retries; try again later")
```

## API key rate limiting

More than 20 failed API key checks from the same source within one minute trigger `429` for the rest of that minute, including task queries. Wait `retry_after_sec` and retry with a valid key. A task query does not return `429` because generation concurrency is full or the generation service is busy.

## Response headers

`X-Request-Id` identifies the request. Include it when contacting api@acemusic.ai about a failed call. Where provided, `Retry-After` is the number of seconds to wait before retrying, matching `error.retry_after_sec`. It is optional, so clients must also handle responses without it. Retry only when the response permits retrying; for task submissions, keep the same idempotency key and request body.

For insufficient credit, `error.price_usd` and `error.available_usd` are USD decimal strings, not JSON numbers.

Contact: api@acemusic.ai
