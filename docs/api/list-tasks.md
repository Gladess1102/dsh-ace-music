# List recent tasks

> Find recent task IDs and paginate through your account’s tasks. Retrieve full results with the task query endpoint.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

```http
GET https://api.acemusic.ai/v1/tasks
Authorization: Bearer $ACE_API_KEY
```

Your account's tasks from newest to oldest, only those that can still be queried (up to 7 days after they end) — use it to recover a lost `task_id`. Each item has only `task_id`, `capability`, `status` and `created_at`; get the result with `GET /v1/tasks/{task_id}`. Free. If `next_cursor` isn't null, pass it unchanged as `cursor` for the next (older) page; a page can hold fewer than `limit` items.

## Parameters

- `limit` (integer, query, optional) — Items per page (default 20).
- `cursor` (string, query, optional) — `next_cursor` from the previous page, unchanged.

## Responses

### 200

One page of tasks.

- `tasks` (array, required)
- `tasks[].status` (string, required) — Allowed values: queued, running, succeeded, failed
- `tasks[].task_id` (string, required)
- `tasks[].capability` (string, required) — Allowed values: song_generate, score_transcribe, song_describe
- `tasks[].created_at` (integer, required) — Submission time, Unix seconds.
- `next_cursor` (string | null, required) — Pass as `cursor` for the next (older) page; null at the end.

### 400

`invalid_request`: `limit` isn't an integer from 1 to 100, or `cursor` isn't a `next_cursor` returned by this endpoint.

### 401

`unauthorized`: API key missing, malformed or nonexistent.

### 403

`forbidden`: the key was disabled (`code` = `key_disabled`) or revoked (`code` = `key_revoked`).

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

## Examples

```python
# Python 3.10+. Install requests. Set ACE_API_KEY before running.
import json, os
import requests
base = os.environ.get('ACE_API_BASE_URL', 'https://api.acemusic.ai').rstrip('/')
headers = {'Authorization': f"Bearer {os.environ['ACE_API_KEY']}"}
cursor = None
seen = set()
while True:
    params = {'limit': 20}
    if cursor is not None:
        params['cursor'] = cursor
    response = requests.get(f'{base}/v1/tasks', headers=headers, params=params, timeout=30)
    response.raise_for_status()  # On 429, wait retry_after_sec and retry with a valid key.
    page = response.json()
    for task in page['tasks']:
        print(json.dumps(task))  # Use GET /v1/tasks/{task_id} to retrieve its result.
    cursor = page['next_cursor']
    if cursor is None:
        break
    if not isinstance(cursor, str) or not cursor or cursor in seen:
        raise RuntimeError('Invalid or repeated pagination cursor')
    seen.add(cursor)
```

```javascript
// Node.js 20+. Set ACE_API_KEY before running.
const base = (process.env.ACE_API_BASE_URL || 'https://api.acemusic.ai').replace(/\/$/, '');
if (!process.env.ACE_API_KEY) throw new Error('Set ACE_API_KEY');
const seen = new Set();
let cursor = null;
while (true) {
  const url = new URL(`${base}/v1/tasks`);
  url.searchParams.set('limit', '20');
  if (cursor !== null) url.searchParams.set('cursor', cursor);
  const response = await fetch(url, {
    headers: {Authorization: `Bearer ${process.env.ACE_API_KEY}`},
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  const page = await response.json();
  for (const task of page.tasks) console.log(JSON.stringify(task));
  cursor = page.next_cursor;
  if (cursor === null) break;
  if (typeof cursor !== 'string' || !cursor || seen.has(cursor)) throw new Error('Invalid or repeated pagination cursor');
  seen.add(cursor);
}
```

```bash
#!/usr/bin/env bash
# Requires bash, curl and jq. Set ACE_API_KEY before running.
set -euo pipefail
: "${ACE_API_KEY:?Set ACE_API_KEY}"
BASE="${ACE_API_BASE_URL:-https://api.acemusic.ai}"
BASE="${BASE%/}"
CURSOR=''
SEEN=()
while true; do
  QUERY=(--data-urlencode 'limit=20')
  if [[ -n "$CURSOR" ]]; then QUERY+=(--data-urlencode "cursor=$CURSOR"); fi
  PAGE=$(curl --fail-with-body --silent --show-error --max-time 30 --get \
    "$BASE/v1/tasks" -H "Authorization: Bearer $ACE_API_KEY" "${QUERY[@]}")
  jq -c '.tasks[]' <<< "$PAGE"
  jq -e 'has("next_cursor")' <<< "$PAGE" >/dev/null
  if [[ $(jq -r '.next_cursor == null' <<< "$PAGE") == true ]]; then break; fi
  CURSOR=$(jq -er '.next_cursor | select(type == "string" and length > 0)' <<< "$PAGE")
  for OLD in "${SEEN[@]+${SEEN[@]}}"; do
    if [[ "$OLD" == "$CURSOR" ]]; then echo 'Repeated pagination cursor' >&2; exit 1; fi
  done
  SEEN+=("$CURSOR")
done
```

Contact: api@acemusic.ai
