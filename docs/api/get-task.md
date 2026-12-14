# Get a task

> Get a task using the ACE Music API.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

```http
GET https://api.acemusic.ai/v1/tasks/{task_id}
Authorization: Bearer $ACE_API_KEY
```

Only your own account's tasks (any key of the account works). Poll about every 5 seconds; queries are free. While `queued` / `running`, `result` and `error` are null and `price_usd` is the amount held; on `succeeded` `result` holds the result and `price_usd` the amount charged; on `failed` `error` says why and `price_usd` is "0.00". A task can be queried for 7 days after it ends and always returns the same result; after that, `404`.

## Parameters

- `task_id` (string, path, required) — `t_` followed by 32 lowercase hexadecimal characters. Anything else: `404`.

## Responses

### 200

The task.

- `error` (value, required) — Only on failed. If `retryable` is true, submit again (a new task; use a new Idempotency-Key).
- `result` (value, required) — Only on succeeded; the shape follows `capability`.
- `status` (string, required) — Allowed values: queued, running, succeeded, failed
- `task_id` (string, required)
- `price_usd` (string, required) — Held amount while queued / running, the amount charged on succeeded, "0.00" on failed.
- `capability` (string, required) — Allowed values: song_generate, score_transcribe, song_describe
- `created_at` (integer, required) — Submission time, Unix seconds.

### 401

`unauthorized`: API key missing, malformed or nonexistent.

### 403

`forbidden`: the key was disabled (`code` = `key_disabled`) or revoked (`code` = `key_revoked`).

### 404

`not_found`: no such task, not yours, or it ended more than 7 days ago.

### 429

`rate_limited`: too many failed API key checks from the same source (over 20 within a minute). Wait `retry_after_sec`, then retry with a valid key.

### 500

Internal error (`internal_error`, retryable). Retry a bit later.

- `error` (object, required)
- `error.code` (string, optional) — Optional finer-grained reason. Known values: `key_disabled` (403, the key was disabled in the console), `key_revoked` (403, the key was revoked or deleted), `model_not_enabled` (403, the feature isn't enabled; the AceMusic console is authoritative). Treat any other value like an absent code.
- `error.type` (string, required) — Machine-readable error category. Allowed values: invalid_request, unauthorized, insufficient_credit, forbidden, not_found, conflict, gone, rate_limited, upstream_error, upstream_timeout, capability_disabled, internal_error.
- `error.message` (string, required) — Human-readable message in English. Don't branch on it.
- `error.price_usd` (string, optional) — With `insufficient_credit`: this task's price.
- `error.retryable` (boolean, required) — Whether retrying can succeed. Decide retries by this alone.
- `error.available_usd` (string, optional) — With `insufficient_credit`: your available balance.
- `error.retry_after_sec` (number, optional) — Suggested wait before retrying, in seconds. Minimum: 0.

### 502

`upstream_error` (retryable): the status couldn't be fetched just now. Query again in a few seconds; the task is unaffected.

- `error` (object, required)
- `error.code` (string, optional) — Optional finer-grained reason. Known values: `key_disabled` (403, the key was disabled in the console), `key_revoked` (403, the key was revoked or deleted), `model_not_enabled` (403, the feature isn't enabled; the AceMusic console is authoritative). Treat any other value like an absent code.
- `error.type` (string, required) — Machine-readable error category. Allowed values: invalid_request, unauthorized, insufficient_credit, forbidden, not_found, conflict, gone, rate_limited, upstream_error, upstream_timeout, capability_disabled, internal_error.
- `error.message` (string, required) — Human-readable message in English. Don't branch on it.
- `error.price_usd` (string, optional) — With `insufficient_credit`: this task's price.
- `error.retryable` (boolean, required) — Whether retrying can succeed. Decide retries by this alone.
- `error.available_usd` (string, optional) — With `insufficient_credit`: your available balance.
- `error.retry_after_sec` (number, optional) — Suggested wait before retrying, in seconds. Minimum: 0.

### 503

Temporarily unavailable (`capability_disabled`, `retryable` true). Nothing was done and nothing is charged; retry later (wait `retry_after_sec` if present).

- `error` (object, required)
- `error.code` (string, optional) — Optional finer-grained reason. Known values: `key_disabled` (403, the key was disabled in the console), `key_revoked` (403, the key was revoked or deleted), `model_not_enabled` (403, the feature isn't enabled; the AceMusic console is authoritative). Treat any other value like an absent code.
- `error.type` (string, required) — Machine-readable error category. Allowed values: invalid_request, unauthorized, insufficient_credit, forbidden, not_found, conflict, gone, rate_limited, upstream_error, upstream_timeout, capability_disabled, internal_error.
- `error.message` (string, required) — Human-readable message in English. Don't branch on it.
- `error.price_usd` (string, optional) — With `insufficient_credit`: this task's price.
- `error.retryable` (boolean, required) — Whether retrying can succeed. Decide retries by this alone.
- `error.available_usd` (string, optional) — With `insufficient_credit`: your available balance.
- `error.retry_after_sec` (number, optional) — Suggested wait before retrying, in seconds. Minimum: 0.

### 504

`upstream_timeout`: timed out fetching the status. Query again later.

- `error` (object, required)
- `error.code` (string, optional) — Optional finer-grained reason. Known values: `key_disabled` (403, the key was disabled in the console), `key_revoked` (403, the key was revoked or deleted), `model_not_enabled` (403, the feature isn't enabled; the AceMusic console is authoritative). Treat any other value like an absent code.
- `error.type` (string, required) — Machine-readable error category. Allowed values: invalid_request, unauthorized, insufficient_credit, forbidden, not_found, conflict, gone, rate_limited, upstream_error, upstream_timeout, capability_disabled, internal_error.
- `error.message` (string, required) — Human-readable message in English. Don't branch on it.
- `error.price_usd` (string, optional) — With `insufficient_credit`: this task's price.
- `error.retryable` (boolean, required) — Whether retrying can succeed. Decide retries by this alone.
- `error.available_usd` (string, optional) — With `insufficient_credit`: your available balance.
- `error.retry_after_sec` (number, optional) — Suggested wait before retrying, in seconds. Minimum: 0.

## Examples

```python
import os, requests

headers = {"Authorization": f"Bearer {os.environ['ACE_API_KEY']}"}
response = requests.get('https://api.acemusic.ai/v1/tasks/<TASK_ID>', headers=headers, timeout=300)
response.raise_for_status()
print(response.json())
```

```javascript
// Node.js 20+; run as an .mjs file.
const headers = { Authorization: `Bearer ${process.env.ACE_API_KEY}` };
const response = await fetch("https://api.acemusic.ai/v1/tasks/<TASK_ID>", {
  method: "GET", headers, signal: AbortSignal.timeout(300000)
});
if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
console.log(await response.json());
```

```bash
curl --fail-with-body --silent --show-error --max-time 300 -X GET "https://api.acemusic.ai/v1/tasks/<TASK_ID>" \
  -H "Authorization: Bearer $ACE_API_KEY"
```

Contact: api@acemusic.ai
