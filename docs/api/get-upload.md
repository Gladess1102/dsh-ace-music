# Get upload metadata

> Get upload metadata using the ACE Music API.

Part of the ACE Music API documentation. Every page is listed in https://acemusic.ai/api-docs/llms.txt; the core API guide is at https://api.acemusic.ai/v1/guide?lang=en

```http
GET https://api.acemusic.ai/v1/uploads/{upload_id}
Authorization: Bearer $ACE_API_KEY
```

Your own uploads only. Free.

## Parameters

- `upload_id` (string, path, required) — `up_` followed by 32 lowercase hexadecimal characters. Anything else: `404`.

## Responses

### 200

Upload metadata (same fields as the upload response).

- `url` (string, required) — Pass this as `audio_url`. Not a download link (download with /content). Format: uri.
- `format` (string, required) — Detected from the file content. Allowed values: mp3, wav, flac, ogg, m4a, aac.
- `price_usd` (string, required) — Amount charged for this upload.
- `upload_id` (string, required)
- `expires_at` (integer, required) — Unix seconds; unusable afterwards.
- `duration_sec` (number | null, required) — Audio length; null in the rare case it can't be measured.

### 401

`unauthorized`: API key missing, malformed or nonexistent.

### 403

`forbidden`: the key was disabled (`code` = `key_disabled`) or revoked (`code` = `key_revoked`).

### 404

`not_found`: no such upload, or not yours.

### 410

`gone`: the upload expired (7 days) or was deleted.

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
import os, requests

headers = {"Authorization": f"Bearer {os.environ['ACE_API_KEY']}"}
response = requests.get('https://api.acemusic.ai/v1/uploads/<UPLOAD_ID>', headers=headers, timeout=300)
response.raise_for_status()
print(response.json())
```

```javascript
// Node.js 20+; run as an .mjs file.
const headers = { Authorization: `Bearer ${process.env.ACE_API_KEY}` };
const response = await fetch("https://api.acemusic.ai/v1/uploads/<UPLOAD_ID>", {
  method: "GET", headers, signal: AbortSignal.timeout(300000)
});
if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
console.log(await response.json());
```

```bash
curl --fail-with-body --silent --show-error --max-time 300 -X GET "https://api.acemusic.ai/v1/uploads/<UPLOAD_ID>" \
  -H "Authorization: Bearer $ACE_API_KEY"
```

Contact: api@acemusic.ai
